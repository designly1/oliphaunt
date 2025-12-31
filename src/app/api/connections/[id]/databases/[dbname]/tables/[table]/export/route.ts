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

// Escape a value for CSV (handle quotes and commas)
function escapeCSVValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  let str: string;
  if (typeof value === "object") {
    str = JSON.stringify(value);
  } else {
    str = String(value);
  }

  // If the value contains quotes, commas, or newlines, wrap in quotes and escape existing quotes
  if (
    str.includes('"') ||
    str.includes(",") ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

// Escape a value for SQL INSERT statement
function escapeSQLValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "NULL";
  }

  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (typeof value === "object") {
    // JSON objects
    const jsonStr = JSON.stringify(value);
    return `'${jsonStr.replace(/'/g, "''")}'`;
  }

  // String - escape single quotes
  return `'${String(value).replace(/'/g, "''")}'`;
}

// GET - Export table data as CSV, JSON, or SQL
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

  const url = new URL(request.url);
  const format = url.searchParams.get("format") || "csv";

  if (!["csv", "json", "sql"].includes(format)) {
    return NextResponse.json(
      { error: "Invalid format. Use 'csv', 'json', or 'sql'" },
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

    // Get column names
    const columnsResult = await client.query(
      `
      SELECT column_name as name
      FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2
      ORDER BY ordinal_position
    `,
      [schema, name]
    );

    const columnNames = columnsResult.rows.map((c) => c.name);

    // Fetch all rows
    const rowsResult = await client.query(
      `SELECT * FROM "${schema}"."${name}"`
    );

    await client.end();

    const rows = rowsResult.rows;
    const filename = `${name}_${new Date().toISOString().split("T")[0]}`;

    if (format === "json") {
      // Export as JSON
      const jsonContent = JSON.stringify(rows, null, 2);

      return new Response(jsonContent, {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="${filename}.json"`,
        },
      });
    } else if (format === "sql") {
      // Export as SQL INSERT statements
      const sqlLines: string[] = [];
      const tableName =
        schema === "public" ? `"${name}"` : `"${schema}"."${name}"`;
      const columnList = columnNames.map((c) => `"${c}"`).join(", ");

      // Add a header comment
      sqlLines.push(`-- Export of ${tableName}`);
      sqlLines.push(`-- Generated: ${new Date().toISOString()}`);
      sqlLines.push(`-- Rows: ${rows.length}`);
      sqlLines.push("");

      // Generate INSERT statements
      for (const row of rows) {
        const values = columnNames.map((col) => escapeSQLValue(row[col]));
        sqlLines.push(
          `INSERT INTO ${tableName} (${columnList}) VALUES (${values.join(
            ", "
          )});`
        );
      }

      const sqlContent = sqlLines.join("\n");

      return new Response(sqlContent, {
        headers: {
          "Content-Type": "application/sql",
          "Content-Disposition": `attachment; filename="${filename}.sql"`,
        },
      });
    } else {
      // Export as CSV
      const csvLines: string[] = [];

      // Header row
      csvLines.push(columnNames.map(escapeCSVValue).join(","));

      // Data rows
      for (const row of rows) {
        const values = columnNames.map((col) => escapeCSVValue(row[col]));
        csvLines.push(values.join(","));
      }

      const csvContent = csvLines.join("\n");

      return new Response(csvContent, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${filename}.csv"`,
        },
      });
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to export table data";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
