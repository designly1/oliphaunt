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

// Parse table name which may include schema
function parseTableName(table: string): { schema: string; name: string } {
  const decoded = decodeURIComponent(table);
  if (decoded.includes(".")) {
    const [schema, name] = decoded.split(".", 2);
    return { schema, name };
  }
  return { schema: "public", name: decoded };
}

// GET - Fetch table schema information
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

    // Get columns with detailed info
    const columnsResult = await client.query(
      `
      SELECT 
        c.column_name as name,
        c.data_type as type,
        c.udt_name as udt_type,
        c.character_maximum_length as max_length,
        c.numeric_precision,
        c.numeric_scale,
        c.is_nullable as nullable,
        c.column_default as default_value,
        c.ordinal_position as position
      FROM information_schema.columns c
      WHERE c.table_schema = $1 AND c.table_name = $2
      ORDER BY c.ordinal_position
    `,
      [schema, name]
    );

    // Get primary key columns
    const primaryKeyResult = await client.query(
      `
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu 
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      WHERE tc.constraint_type = 'PRIMARY KEY'
        AND tc.table_schema = $1
        AND tc.table_name = $2
      ORDER BY kcu.ordinal_position
    `,
      [schema, name]
    );

    // Get indexes
    const indexesResult = await client.query(
      `
      SELECT
        i.relname as index_name,
        ix.indisunique as is_unique,
        ix.indisprimary as is_primary,
        array_agg(a.attname ORDER BY array_position(ix.indkey, a.attnum)) as columns
      FROM pg_index ix
      JOIN pg_class i ON i.oid = ix.indexrelid
      JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
      WHERE n.nspname = $1 AND t.relname = $2
      GROUP BY i.relname, ix.indisunique, ix.indisprimary
      ORDER BY i.relname
    `,
      [schema, name]
    );

    // Get foreign keys
    const foreignKeysResult = await client.query(
      `
      SELECT
        tc.constraint_name,
        kcu.column_name,
        ccu.table_schema as foreign_schema,
        ccu.table_name as foreign_table,
        ccu.column_name as foreign_column
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu 
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage ccu 
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = $1
        AND tc.table_name = $2
      ORDER BY tc.constraint_name
    `,
      [schema, name]
    );

    // Get check constraints
    const checkConstraintsResult = await client.query(
      `
      SELECT
        tc.constraint_name,
        cc.check_clause
      FROM information_schema.table_constraints tc
      JOIN information_schema.check_constraints cc 
        ON tc.constraint_name = cc.constraint_name
        AND tc.constraint_schema = cc.constraint_schema
      WHERE tc.constraint_type = 'CHECK'
        AND tc.table_schema = $1
        AND tc.table_name = $2
        AND tc.constraint_name NOT LIKE '%_not_null'
      ORDER BY tc.constraint_name
    `,
      [schema, name]
    );

    // Get table stats
    const statsResult = await client.query(
      `
      SELECT
        pg_catalog.pg_size_pretty(pg_catalog.pg_total_relation_size(c.oid)) as total_size,
        pg_catalog.pg_size_pretty(pg_catalog.pg_relation_size(c.oid)) as table_size,
        pg_catalog.pg_size_pretty(pg_catalog.pg_indexes_size(c.oid)) as indexes_size,
        c.reltuples::bigint as estimated_rows
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND c.relname = $2
    `,
      [schema, name]
    );

    await client.end();

    return NextResponse.json({
      table: { schema, name },
      columns: columnsResult.rows,
      primaryKey: primaryKeyResult.rows.map((r) => r.column_name),
      indexes: indexesResult.rows,
      foreignKeys: foreignKeysResult.rows,
      checkConstraints: checkConstraintsResult.rows,
      stats: statsResult.rows[0] || null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch table schema";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// DELETE - Drop indexes
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string; table: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname } = await params;
  const { indexNames } = await request.json();

  if (!indexNames || !Array.isArray(indexNames) || indexNames.length === 0) {
    return NextResponse.json(
      { error: "Missing or invalid indexNames array" },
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

    const dropped: string[] = [];
    const errors: { name: string; error: string }[] = [];

    for (const indexName of indexNames) {
      try {
        // Use IF EXISTS to avoid errors if index doesn't exist
        await client.query(`DROP INDEX IF EXISTS "${indexName}"`);
        dropped.push(indexName);
      } catch (err) {
        errors.push({
          name: indexName,
          error: err instanceof Error ? err.message : "Failed to drop index",
        });
      }
    }

    await client.end();

    return NextResponse.json({ dropped, errors });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to drop indexes";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
