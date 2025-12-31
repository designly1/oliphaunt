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

// DELETE - Delete a database user/role
export async function DELETE(
  request: Request,
  {
    params,
  }: { params: Promise<{ id: string; dbname: string; username: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname, username } = await params;

  // Prevent deleting critical roles
  if (["postgres", "pg_database_owner"].includes(username)) {
    return NextResponse.json(
      { error: "Cannot delete system user" },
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

    // Check if user is a superuser (prevent deletion)
    const checkResult = await client.query(
      "SELECT rolsuper FROM pg_roles WHERE rolname = $1",
      [username]
    );

    if (checkResult.rows.length === 0) {
      await client.end();
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (checkResult.rows[0].rolsuper) {
      await client.end();
      return NextResponse.json(
        { error: "Cannot delete superuser" },
        { status: 400 }
      );
    }

    // Revoke all privileges first
    await client.query(
      `REVOKE ALL PRIVILEGES ON DATABASE "${dbname}" FROM "${username}"`
    );

    // Drop owned objects and reassign to current user
    await client.query(
      `REASSIGN OWNED BY "${username}" TO "${connection.username}"`
    );
    await client.query(`DROP OWNED BY "${username}"`);

    // Drop the role
    await client.query(`DROP ROLE "${username}"`);

    await client.end();

    return NextResponse.json({ success: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete user";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
