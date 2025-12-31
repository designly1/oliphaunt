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

// GET - Get database info
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname } = await params;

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
    const client = await getClientForConnection(connection, "postgres");
    await client.connect();

    const result = await client.query(
      `
      SELECT 
        d.datname as name,
        pg_catalog.pg_get_userbyid(d.datdba) as owner,
        pg_catalog.pg_encoding_to_char(d.encoding) as encoding,
        pg_catalog.pg_size_pretty(pg_catalog.pg_database_size(d.datname)) as size,
        d.datcollate as collation,
        d.datctype as ctype,
        d.datconnlimit as connection_limit
      FROM pg_catalog.pg_database d
      WHERE d.datname = $1
    `,
      [dbname]
    );

    await client.end();

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "Database not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ database: result.rows[0] });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to get database info";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// PUT - Rename database
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname } = await params;
  const { newName, newOwner } = await request.json();

  if (!newName && !newOwner) {
    return NextResponse.json({ error: "No changes provided" }, { status: 400 });
  }

  // Validate new database name
  if (newName && !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(newName)) {
    return NextResponse.json(
      { error: "Invalid database name" },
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
    const client = await getClientForConnection(connection, "postgres");
    await client.connect();

    if (newOwner) {
      await client.query(`ALTER DATABASE "${dbname}" OWNER TO "${newOwner}"`);
    }

    if (newName && newName !== dbname) {
      await client.query(`ALTER DATABASE "${dbname}" RENAME TO "${newName}"`);
    }

    await client.end();

    return NextResponse.json({ success: true, name: newName || dbname });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update database";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// DELETE - Drop database
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname } = await params;
  const { deleteUser } = await request.json().catch(() => ({}));

  // Prevent dropping critical databases
  if (["postgres", "template0", "template1"].includes(dbname)) {
    return NextResponse.json(
      { error: "Cannot drop system database" },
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
    const client = await getClientForConnection(connection, "postgres");
    await client.connect();

    // Terminate existing connections to the database
    await client.query(
      `
      SELECT pg_terminate_backend(pid) 
      FROM pg_stat_activity 
      WHERE datname = $1 AND pid <> pg_backend_pid()
    `,
      [dbname]
    );

    // Drop the database
    await client.query(`DROP DATABASE "${dbname}"`);

    // If requested, delete the user with the same name
    if (deleteUser) {
      try {
        // Check if user exists and is not a superuser
        const userCheck = await client.query(
          "SELECT rolsuper FROM pg_roles WHERE rolname = $1",
          [dbname]
        );

        if (userCheck.rows.length > 0 && !userCheck.rows[0].rolsuper) {
          // Revoke privileges
          await client.query(
            `REVOKE ALL PRIVILEGES ON DATABASE "${dbname}" FROM "${dbname}"`
          );

          // Reassign owned objects
          await client.query(
            `REASSIGN OWNED BY "${dbname}" TO "${connection.username}"`
          );
          await client.query(`DROP OWNED BY "${dbname}"`);

          // Drop the role
          await client.query(`DROP ROLE "${dbname}"`);
        }
      } catch {
        // Ignore errors when deleting user (non-critical)
      }
    }

    await client.end();

    return NextResponse.json({ success: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete database";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
