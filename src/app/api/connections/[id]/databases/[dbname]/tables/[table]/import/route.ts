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

function parseTableName(table: string): { schema: string; name: string } {
  const decoded = decodeURIComponent(table);
  if (decoded.includes(".")) {
    const [schema, name] = decoded.split(".", 2);
    return { schema, name };
  }
  return { schema: "public", name: decoded };
}

// Parse a CSV line handling quoted fields
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const char = line[i];

    if (inQuotes) {
      if (char === '"') {
        // Check for escaped quote (double quote)
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        } else {
          // End of quoted field
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        current += char;
        i++;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
        i++;
      } else if (char === ",") {
        result.push(current);
        current = "";
        i++;
      } else {
        current += char;
        i++;
      }
    }
  }

  // Push last field
  result.push(current);

  return result;
}

// Parse CSV content into rows
function parseCSV(content: string): { headers: string[]; rows: string[][] } {
  // Normalize line endings and split
  const lines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  // Filter empty lines
  const nonEmptyLines = lines.filter((line) => line.trim().length > 0);

  if (nonEmptyLines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCSVLine(nonEmptyLines[0]);
  const rows = nonEmptyLines.slice(1).map((line) => parseCSVLine(line));

  return { headers, rows };
}

// POST - Import CSV data into table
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

  let csvContent: string;

  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const body = await request.json();
    csvContent = body.content;
  } else if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (file instanceof File) {
      csvContent = await file.text();
    } else {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
  } else {
    // Plain text
    csvContent = await request.text();
  }

  if (!csvContent || csvContent.trim().length === 0) {
    return NextResponse.json(
      { error: "No CSV content provided" },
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
    const { headers, rows } = parseCSV(csvContent);

    if (headers.length === 0) {
      return NextResponse.json(
        { error: "CSV has no headers" },
        { status: 400 }
      );
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "CSV has no data rows" },
        { status: 400 }
      );
    }

    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    // Validate that columns exist in the table
    const columnsResult = await client.query(
      `
      SELECT column_name as name
      FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2
    `,
      [schema, name]
    );

    const validColumns = new Set(columnsResult.rows.map((c) => c.name));
    const csvColumns = headers.filter((h) => validColumns.has(h));

    if (csvColumns.length === 0) {
      await client.end();
      return NextResponse.json(
        {
          error: `No matching columns found. Table columns: ${Array.from(
            validColumns
          ).join(", ")}`,
        },
        { status: 400 }
      );
    }

    // Get indices of valid columns in the CSV headers
    const columnIndices = csvColumns.map((col) => headers.indexOf(col));

    // Build and execute INSERT statements in a transaction
    await client.query("BEGIN");

    let insertedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const values = columnIndices.map((idx) => {
        const val = row[idx];
        // Convert empty strings to null
        if (val === "" || val === undefined) return null;
        return val;
      });

      const placeholders = values.map((_, idx) => `$${idx + 1}`);
      const query = `INSERT INTO "${schema}"."${name}" (${csvColumns
        .map((c) => `"${c}"`)
        .join(", ")}) VALUES (${placeholders.join(", ")})`;

      try {
        await client.query(query, values);
        insertedCount++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        errors.push(`Row ${i + 1}: ${msg}`);
        // Continue with other rows instead of failing entirely
      }
    }

    await client.query("COMMIT");
    await client.end();

    return NextResponse.json({
      success: true,
      inserted: insertedCount,
      total: rows.length,
      errors: errors.length > 0 ? errors.slice(0, 10) : undefined, // Limit errors shown
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to import CSV";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
