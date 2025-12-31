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

// GET - Get dashboard statistics
export async function GET() {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get connection count from SQLite
  const connectionCount = db
    .prepare("SELECT COUNT(*) as count FROM connections WHERE user_id = ?")
    .get(auth.sub) as { count: number };

  // Get all connections for this user
  const connections = db
    .prepare("SELECT * FROM connections WHERE user_id = ?")
    .all(auth.sub) as Connection[];

  // Count total databases across all connections
  let totalDatabases = 0;

  for (const connection of connections) {
    try {
      // Decrypt password
      let password = "";
      if (connection.password) {
        try {
          password = await decrypt(connection.password);
        } catch {
          continue; // Skip this connection if decryption fails
        }
      }

      const client = new Client({
        host: connection.host,
        port: connection.port,
        database: "postgres",
        user: connection.username,
        password: password,
        ssl: connection.ssl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 3000,
      });

      try {
        await client.connect();
        const result = await client.query(`
          SELECT COUNT(*) as count
          FROM pg_catalog.pg_database
          WHERE datistemplate = false
        `);

        totalDatabases += parseInt(result.rows[0].count);

        await client.end();
      } catch {
        // Connection failed, skip
        try {
          await client.end();
        } catch {
          // Ignore
        }
      }
    } catch {
      // Skip this connection
    }
  }

  return NextResponse.json({
    connections: connectionCount.count,
    databases: totalDatabases,
  });
}
