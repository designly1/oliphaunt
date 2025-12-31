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

export async function POST(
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
    database: "postgres", // Connect to default postgres database for testing
    user: connection.username,
    password: password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 5000,
  });

  try {
    await client.connect();
    const result = await client.query("SELECT version()");
    await client.end();

    return NextResponse.json({
      success: true,
      version: result.rows[0].version,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Connection failed";
    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
