import { NextResponse } from "next/server";
import { Client } from "pg";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 minutes max for SQL execution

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

/**
 * Process pg_dump output to make it compatible with the pg library.
 * - Filters out psql meta-commands (\connect, \encoding, \set, \restrict, etc.)
 * - Converts COPY ... FROM stdin blocks into INSERT statements
 */
function processPgDump(content: string): string {
  const lines = content.split("\n");
  const result: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip psql meta-commands (except \. which ends COPY data)
    if (
      trimmed.startsWith("\\") &&
      !trimmed.startsWith("\\\\") &&
      !trimmed.startsWith("\\.")
    ) {
      i++;
      continue;
    }

    // Handle COPY ... FROM stdin; blocks
    const copyMatch = trimmed.match(
      /^COPY\s+([^\s(]+)\s*\(([^)]+)\)\s+FROM\s+stdin\s*;?\s*$/i
    );

    if (copyMatch) {
      const tableName = copyMatch[1];
      const columns = copyMatch[2]
        .split(",")
        .map((c) => c.trim());

      i++; // Move past the COPY line

      // Read data rows until we hit \. or end of file
      while (i < lines.length) {
        const dataLine = lines[i];
        const dataTrimmed = dataLine.trim();

        // End of COPY data
        if (dataTrimmed === "\\.") {
          i++;
          break;
        }

        // Skip empty lines and SQL comments within COPY blocks
        if (dataTrimmed === "" || dataTrimmed.startsWith("--")) {
          i++;
          continue;
        }

        // Parse tab-separated values
        const rawValues = dataLine.split("\t");
        
        // Pad with NULL if there are fewer values than columns
        while (rawValues.length < columns.length) {
          rawValues.push("\\N");
        }
        
        // Only use as many values as there are columns
        const values = rawValues.slice(0, columns.length).map((val) => {
          if (val === "\\N") return "NULL";
          // Escape single quotes and wrap in quotes
          // Handle PostgreSQL escape sequences in COPY data
          const escaped = val
            .replace(/\\\\/g, "\x00BACKSLASH\x00") // Temporarily preserve escaped backslashes
            .replace(/\\n/g, "\n")
            .replace(/\\r/g, "\r")
            .replace(/\\t/g, "\t")
            .replace(/\x00BACKSLASH\x00/g, "\\") // Restore backslashes
            .replace(/'/g, "''"); // Escape single quotes for SQL
          return `'${escaped}'`;
        });

        // Generate INSERT statement
        const insertSql = `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${values.join(", ")});`;
        result.push(insertSql);
        i++;
      }
      continue;
    }

    // Regular SQL line - keep it
    result.push(line);
    i++;
  }

  return result.join("\n");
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
    connectionTimeoutMillis: 10000,
    query_timeout: 300000, // 5 minute query timeout
    statement_timeout: 300000, // 5 minute statement timeout
  });
}

// POST - Execute SQL statements against the database
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string }> }
) {
  console.log(`[import] POST request received`);
  
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname } = await params;
  console.log(`[import] Processing import for connection ${id}, database ${dbname}`);

  let sqlContent: string;

  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const body = await request.json();
    sqlContent = body.sql;
  } else if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (file instanceof File) {
      sqlContent = await file.text();
    } else {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
  } else {
    // Plain text
    sqlContent = await request.text();
  }

  if (!sqlContent || sqlContent.trim().length === 0) {
    return NextResponse.json(
      { error: "No SQL content provided" },
      { status: 400 }
    );
  }

  // Process the SQL content to handle psql-specific syntax
  console.log(`[import] Processing SQL content (${sqlContent.length} chars)...`);
  const cleanedSql = processPgDump(sqlContent);
  console.log(`[import] Processed SQL (${cleanedSql.length} chars)`);

  if (!cleanedSql.trim()) {
    return NextResponse.json(
      { error: "No SQL content after processing" },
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

  let client: Client | null = null;
  
  try {
    console.log(`[import] Connecting to database ${dbname}...`);
    client = await getClientForConnection(connection, dbname);
    await client.connect();
    console.log(`[import] Connected, executing SQL (${cleanedSql.length} chars)...`);

    // Execute the SQL - pg handles multiple statements
    const result = await client.query(cleanedSql);
    console.log(`[import] Query completed`);

    await client.end();
    client = null;

    // Result can be an array if multiple statements were executed
    const results = Array.isArray(result) ? result : [result];

    const summary = results.map((r, i) => ({
      statement: i + 1,
      command: r.command || "UNKNOWN",
      rowCount: r.rowCount ?? 0,
    }));

    const totalRows = summary.reduce((acc, r) => acc + r.rowCount, 0);

    return NextResponse.json({
      success: true,
      statements: summary.length,
      totalRowsAffected: totalRows,
      results: summary,
    });
  } catch (error) {
    console.error(`[import] Error:`, error);
    const message =
      error instanceof Error ? error.message : "Failed to execute SQL";
    return NextResponse.json({ error: message }, { status: 400 });
  } finally {
    // Ensure connection is closed even on error
    if (client) {
      try {
        await client.end();
      } catch {
        // Ignore close errors
      }
    }
  }
}
