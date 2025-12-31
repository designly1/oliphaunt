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

interface DatabaseWithConnection {
  name: string;
  owner: string;
  encoding: string;
  size: string;
  connectionId: number;
  connectionName: string;
}

// GET - Get all databases across all connections
export async function GET() {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get all connections for this user
  const connections = db
    .prepare("SELECT * FROM connections WHERE user_id = ? ORDER BY name")
    .all(auth.sub) as Connection[];

  const allDatabases: DatabaseWithConnection[] = [];
  const errors: { connectionName: string; error: string }[] = [];

  for (const connection of connections) {
    try {
      // Decrypt password
      let password = "";
      if (connection.password) {
        try {
          password = await decrypt(connection.password);
        } catch {
          errors.push({
            connectionName: connection.name,
            error: "Failed to decrypt password",
          });
          continue;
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

        for (const row of result.rows) {
          allDatabases.push({
            ...row,
            connectionId: connection.id,
            connectionName: connection.name,
          });
        }
      } catch (error) {
        errors.push({
          connectionName: connection.name,
          error: error instanceof Error ? error.message : "Connection failed",
        });
        try {
          await client.end();
        } catch {
          // Ignore
        }
      }
    } catch (error) {
      errors.push({
        connectionName: connection.name,
        error: error instanceof Error ? error.message : "Failed to connect",
      });
    }
  }

  return NextResponse.json({ databases: allDatabases, errors });
}
