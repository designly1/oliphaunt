import { NextResponse } from "next/server";
import { Client } from "pg";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";

interface Connection {
  id: number;
  user_id: number;
  name: string;
  host: string;
  port: number;
  username: string;
  password: string;
  ssl: number;
}

async function getClientForConnection(
  connection: Connection,
  database: string
) {
  let password = "";
  if (connection.password) {
    password = await decrypt(connection.password);
  }

  return new Client({
    host: connection.host,
    port: connection.port,
    database,
    user: connection.username,
    password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 5000,
  });
}

// Parse table name which may include schema (e.g., "public.users" or just "users")
function parseTableName(table: string): { schema: string; name: string } {
  const decoded = decodeURIComponent(table);
  if (decoded.includes(".")) {
    const [schema, name] = decoded.split(".", 2);
    return { schema, name };
  }
  return { schema: "public", name: decoded };
}

// GET - Fetch table rows with pagination, sorting, filtering
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string; table: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname, table } = await params;
  const { schema, name } = parseTableName(table);

  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get("page") || "1");
  const limit = parseInt(url.searchParams.get("limit") || "50");
  const sortBy = url.searchParams.get("sortBy") || null;
  const sortDir = url.searchParams.get("sortDir") || "asc";
  const filter = url.searchParams.get("filter") || "";

  const offset = (page - 1) * limit;

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    // Get column info including enum types
    const columnsResult = await client.query(
      `
      SELECT 
        c.column_name as name,
        c.data_type as type,
        c.udt_name as udt_name,
        c.is_nullable as nullable,
        c.column_default as default_value,
        CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END as is_primary_key
      FROM information_schema.columns c
      LEFT JOIN (
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu 
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
        WHERE tc.constraint_type = 'PRIMARY KEY'
          AND tc.table_schema = $1
          AND tc.table_name = $2
      ) pk ON c.column_name = pk.column_name
      WHERE c.table_schema = $1 AND c.table_name = $2
      ORDER BY c.ordinal_position
    `,
      [schema, name]
    );

    // Fetch enum values for enum columns
    const columns = await Promise.all(
      columnsResult.rows.map(async (col) => {
        // Check if it's an enum type (USER-DEFINED with udt_name matching enum pattern)
        if (col.type === "USER-DEFINED" && col.udt_name) {
          try {
            const enumResult = await client.query(
              `
              SELECT enumlabel as value
              FROM pg_enum
              JOIN pg_type ON pg_enum.enumtypid = pg_type.oid
              WHERE pg_type.typname = $1
              ORDER BY enumsortorder
            `,
              [col.udt_name]
            );
            return {
              ...col,
              enum_values: enumResult.rows.map((r) => r.value),
            };
          } catch {
            // If enum query fails, return column without enum values
            return col;
          }
        }
        return col;
      })
    );

    // Build WHERE clause for filtering
    let whereClause = "";
    const queryParams: (string | number)[] = [];
    let paramIndex = 1;

    if (filter) {
      const textColumns = columns.filter((c) =>
        ["character varying", "text", "varchar", "char"].includes(
          c.type.toLowerCase()
        )
      );
      if (textColumns.length > 0) {
        const filterConditions = textColumns.map((col) => {
          queryParams.push(`%${filter}%`);
          return `"${col.name}"::text ILIKE $${paramIndex++}`;
        });
        whereClause = `WHERE ${filterConditions.join(" OR ")}`;
      }
    }

    // Build ORDER BY clause
    let orderClause = "";
    if (sortBy) {
      const validColumn = columns.find((c) => c.name === sortBy);
      if (validColumn) {
        const direction = sortDir.toLowerCase() === "desc" ? "DESC" : "ASC";
        orderClause = `ORDER BY "${sortBy}" ${direction}`;
      }
    }

    // Get total count
    const countResult = await client.query(
      `SELECT COUNT(*) as total FROM "${schema}"."${name}" ${whereClause}`,
      queryParams
    );
    const total = parseInt(countResult.rows[0].total);

    // Get rows
    queryParams.push(limit, offset);
    const rowsResult = await client.query(
      `SELECT * FROM "${schema}"."${name}" ${whereClause} ${orderClause} LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      queryParams
    );

    await client.end();

    return NextResponse.json({
      rows: rowsResult.rows,
      columns,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch table data";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// POST - Insert a new row
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string; table: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname, table } = await params;
  const { schema, name } = parseTableName(table);
  const { values } = await request.json();

  if (!values || typeof values !== "object") {
    return NextResponse.json(
      { error: "Missing or invalid values object" },
      { status: 400 }
    );
  }

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    // Filter out empty values and build INSERT query
    const entries = Object.entries(values).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined
    );

    if (entries.length === 0) {
      // Insert with defaults only
      const result = await client.query(
        `INSERT INTO "${schema}"."${name}" DEFAULT VALUES RETURNING *`
      );
      await client.end();
      return NextResponse.json({ row: result.rows[0] }, { status: 201 });
    }

    const columns = entries.map(([col]) => `"${col}"`);
    const placeholders = entries.map((_, i) => `$${i + 1}`);
    const vals = entries.map(([, v]) => v);

    const query = `INSERT INTO "${schema}"."${name}" (${columns.join(
      ", "
    )}) VALUES (${placeholders.join(", ")}) RETURNING *`;
    const result = await client.query(query, vals);

    await client.end();

    return NextResponse.json({ row: result.rows[0] }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to insert row";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// PUT - Update a row
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string; table: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname, table } = await params;
  const { schema, name } = parseTableName(table);
  const { primaryKey, primaryKeyValue, updates } = await request.json();

  if (!primaryKey || primaryKeyValue === undefined || !updates) {
    return NextResponse.json(
      { error: "Missing primaryKey, primaryKeyValue, or updates" },
      { status: 400 }
    );
  }

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    // Build SET clause
    const setClauses: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    for (const [column, value] of Object.entries(updates)) {
      setClauses.push(`"${column}" = $${paramIndex++}`);
      values.push(value);
    }

    values.push(primaryKeyValue);

    const query = `UPDATE "${schema}"."${name}" SET ${setClauses.join(
      ", "
    )} WHERE "${primaryKey}" = $${paramIndex} RETURNING *`;
    const result = await client.query(query, values);

    await client.end();

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Row not found" }, { status: 404 });
    }

    return NextResponse.json({ row: result.rows[0] });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update row";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// DELETE - Delete a row or drop the entire table
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string; table: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname, table } = await params;
  const { schema, name } = parseTableName(table);
  const body = await request.json();

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    // Check if this is a DROP TABLE request
    if (body.dropTable === true) {
      await client.query(`DROP TABLE "${schema}"."${name}"`);
      await client.end();
      return NextResponse.json({ dropped: true, table: `${schema}.${name}` });
    }

    // Otherwise, delete a specific row
    const { primaryKey, primaryKeyValue } = body;

    if (!primaryKey || primaryKeyValue === undefined) {
      await client.end();
      return NextResponse.json(
        { error: "Missing primaryKey or primaryKeyValue" },
        { status: 400 }
      );
    }

    const result = await client.query(
      `DELETE FROM "${schema}"."${name}" WHERE "${primaryKey}" = $1 RETURNING *`,
      [primaryKeyValue]
    );

    await client.end();

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Row not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, row: result.rows[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
