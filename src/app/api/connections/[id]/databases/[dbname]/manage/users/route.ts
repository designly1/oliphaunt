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

// GET - List database users/roles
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
    // Connect to postgres database to query database-level privileges
    const client = await getClientForConnection(connection, "postgres");
    await client.connect();

    // Connect to the specific database to check schema ownership
    const dbClient = await getClientForConnection(connection, dbname);
    await dbClient.connect();

    // Get database owner and users who own schemas in this database
    const schemaOwnersResult = await dbClient.query(`
      SELECT DISTINCT
        pg_catalog.pg_get_userbyid(n.nspowner) as owner
      FROM pg_catalog.pg_namespace n
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
    `);

    await dbClient.end();

    // Get database owner from postgres database
    const dbOwnerResult = await client.query(
      "SELECT pg_catalog.pg_get_userbyid(datdba) as owner FROM pg_database WHERE datname = $1",
      [dbname]
    );

    const dbOwner = dbOwnerResult.rows[0]?.owner;
    const schemaOwners = schemaOwnersResult.rows.map(
      (r: { owner: string }) => r.owner
    );
    const allOwners = new Set([dbOwner, ...schemaOwners].filter(Boolean));

    // Get full role information for these users
    const result = await client.query(
      `
      SELECT 
        rolname as name,
        rolsuper as superuser,
        rolcanlogin as canlogin,
        rolcreatedb as createdb,
        rolcreaterole as createrole,
        rolreplication as replication
      FROM pg_roles
      WHERE rolcanlogin = true
        AND rolname = ANY($1::text[])
      ORDER BY rolname
    `,
      [Array.from(allOwners)]
    );

    await client.end();

    return NextResponse.json({ users: result.rows });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list users";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
