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

interface DatabaseInfo {
  name: string;
  owner: string;
  encoding: string;
  size: string;
}

// GET - List all databases on a connection
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  // Decrypt password
  let password = "";
  if (connection.password) {
    try {
      password = await decrypt(connection.password);
    } catch {
      return NextResponse.json(
        { error: "Failed to decrypt password" },
        { status: 500 }
      );
    }
  }

  const client = new Client({
    host: connection.host,
    port: connection.port,
    database: "postgres",
    user: connection.username,
    password: password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 5000,
  });

  try {
    await client.connect();

    const result = await client.query(`
      SELECT 
        d.datname as name,
        pg_catalog.pg_get_userbyid(d.datdba) as owner,
        pg_catalog.pg_encoding_to_char(d.encoding) as encoding,
        pg_catalog.pg_size_pretty(pg_catalog.pg_database_size(d.datname)) as size
      FROM pg_catalog.pg_database d
      WHERE d.datistemplate = false
      ORDER BY d.datname
    `);

    await client.end();

    const databases: DatabaseInfo[] = result.rows;

    return NextResponse.json({
      databases,
      connection: { id: connection.id, name: connection.name },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list databases";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// POST - Create a new database
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const { name, owner, encoding, template, newUser, newUserPassword } =
    await request.json();

  if (!name) {
    return NextResponse.json(
      { error: "Database name is required" },
      { status: 400 }
    );
  }

  // Validate database name (alphanumeric and underscores only)
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    return NextResponse.json(
      {
        error:
          "Invalid database name. Use only letters, numbers, and underscores.",
      },
      { status: 400 }
    );
  }

  // Validate username if provided
  if (newUser && !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(newUser)) {
    return NextResponse.json(
      {
        error: "Invalid username. Use only letters, numbers, and underscores.",
      },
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

  // Decrypt password
  let password = "";
  if (connection.password) {
    try {
      password = await decrypt(connection.password);
    } catch {
      return NextResponse.json(
        { error: "Failed to decrypt password" },
        { status: 500 }
      );
    }
  }

  const client = new Client({
    host: connection.host,
    port: connection.port,
    database: "postgres",
    user: connection.username,
    password: password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 5000,
  });

  try {
    await client.connect();

    // If creating a new user, create them first
    if (newUser && newUserPassword) {
      // Check if user already exists
      const userCheck = await client.query(
        "SELECT 1 FROM pg_roles WHERE rolname = $1",
        [newUser]
      );

      if (userCheck.rows.length === 0) {
        // Create the user with LOGIN privilege
        await client.query(
          `CREATE ROLE "${newUser}" WITH LOGIN PASSWORD '${newUserPassword.replace(
            /'/g,
            "''"
          )}'`
        );
      }
    }

    // Build CREATE DATABASE query
    // If creating a new user, make them the owner
    const dbOwner = newUser || owner;
    let query = `CREATE DATABASE "${name}"`;
    if (dbOwner) query += ` OWNER "${dbOwner}"`;
    if (encoding) query += ` ENCODING '${encoding}'`;
    if (template) query += ` TEMPLATE "${template}"`;

    await client.query(query);

    // If we created a new user but they're not the owner, grant privileges
    if (newUser && !dbOwner) {
      await client.query(
        `GRANT ALL PRIVILEGES ON DATABASE "${name}" TO "${newUser}"`
      );
    }

    await client.end();

    // If new user was created, also grant schema privileges
    if (newUser) {
      const dbClient = new Client({
        host: connection.host,
        port: connection.port,
        database: name,
        user: connection.username,
        password: password,
        ssl: connection.ssl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 5000,
      });

      try {
        await dbClient.connect();
        // Grant all privileges on the public schema
        await dbClient.query(`GRANT ALL ON SCHEMA public TO "${newUser}"`);
        await dbClient.query(
          `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO "${newUser}"`
        );
        await dbClient.query(
          `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO "${newUser}"`
        );
        await dbClient.end();
      } catch {
        // Non-fatal: database was created but schema privileges failed
      }
    }

    return NextResponse.json(
      { success: true, name, user: newUser || undefined },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create database";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
