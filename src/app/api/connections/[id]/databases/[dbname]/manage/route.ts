import { NextResponse } from "next/server";
import { Client } from "pg";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import dummyData from "@/data/dummy-data";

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

// GET - List tables in database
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
    // Connect to the specific database to list its tables
    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    const result = await client.query(`
      SELECT 
        t.table_schema as schema,
        t.table_name as name,
        t.table_type as type,
        pg_catalog.pg_get_userbyid(c.relowner) as owner,
        CASE 
          WHEN c.reltuples >= 0 THEN c.reltuples::bigint
          ELSE NULL
        END as rows,
        pg_catalog.pg_size_pretty(pg_catalog.pg_total_relation_size(c.oid)) as size
      FROM information_schema.tables t
      JOIN pg_catalog.pg_class c ON c.relname = t.table_name
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.table_schema
      WHERE t.table_schema NOT IN ('pg_catalog', 'information_schema')
        AND t.table_type IN ('BASE TABLE', 'VIEW')
      ORDER BY t.table_schema, t.table_name
    `);

    await client.end();

    return NextResponse.json({ tables: result.rows });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list tables";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// POST - Create a dummy table
export async function POST(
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
    const client = await getClientForConnection(connection, dbname);
    await client.connect();

    // Generate a unique table name
    const timestamp = Date.now();
    const tableName = `dummy_table_${timestamp}`;

    // Generate sample data (about 75 records)
    const { departments, roles, statuses, firstNames, lastNames, bios } =
      dummyData;

    // Create enum types
    await client.query(`
      DO $$ BEGIN
        CREATE TYPE department_enum AS ENUM (${departments
          .map((d: string) => `'${d}'`)
          .join(", ")});
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await client.query(`
      DO $$ BEGIN
        CREATE TYPE role_enum AS ENUM (${roles
          .map((r: string) => `'${r}'`)
          .join(", ")});
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await client.query(`
      DO $$ BEGIN
        CREATE TYPE status_enum AS ENUM (${statuses
          .map((s: string) => `'${s}'`)
          .join(", ")});
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // Create a dummy table with various column types including enums
    await client.query(`
      CREATE TABLE ${tableName} (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE,
        age INTEGER,
        department department_enum,
        role role_enum,
        status status_enum DEFAULT 'active',
        bio TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        metadata JSONB,
        is_active BOOLEAN DEFAULT true
      )
    `);

    // Helper function to get random element from array
    const getRandomElement = <T>(arr: T[]): T => {
      return arr[Math.floor(Math.random() * arr.length)];
    };

    // Generate 75 records with random selections
    const records = [];
    for (let i = 0; i < 75; i++) {
      const firstName = firstNames[i % firstNames.length];
      const lastName =
        lastNames[Math.floor(i / firstNames.length) % lastNames.length];
      const name = `${firstName} ${lastName} ${i > 0 ? i : ""}`.trim();
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${
        i > 0 ? i : ""
      }@example.com`.replace(/\s/g, "");
      const age = 20 + Math.floor(Math.random() * 40); // Random age between 20-59
      const status = getRandomElement(statuses);
      const department = getRandomElement(departments);
      const role = getRandomElement(roles);
      const isActive = Math.random() > 0.33; // Random mix of active/inactive
      const bio = Math.random() > 0.3 ? getRandomElement(bios) : null; // 70% have bio

      records.push({
        name,
        email,
        age,
        department,
        role,
        status,
        bio,
        metadata: JSON.stringify({
          employeeId: `EMP${String(i + 1).padStart(4, "0")}`,
          location: Math.random() > 0.5 ? "Remote" : "Office",
        }),
        is_active: isActive,
      });
    }

    // Insert using UPSERT (idempotent)
    const insertQuery = `
      INSERT INTO ${tableName} (name, email, age, department, role, status, bio, metadata, is_active)
      VALUES ($1, $2, $3, $4::department_enum, $5::role_enum, $6::status_enum, $7, $8::jsonb, $9)
      ON CONFLICT (email) DO UPDATE SET
        name = EXCLUDED.name,
        age = EXCLUDED.age,
        department = EXCLUDED.department,
        role = EXCLUDED.role,
        status = EXCLUDED.status,
        bio = EXCLUDED.bio,
        metadata = EXCLUDED.metadata,
        is_active = EXCLUDED.is_active,
        updated_at = CURRENT_TIMESTAMP
    `;

    // Insert records in batches for better performance
    for (const record of records) {
      await client.query(insertQuery, [
        record.name,
        record.email,
        record.age,
        record.department,
        record.role,
        record.status,
        record.bio,
        record.metadata,
        record.is_active,
      ]);
    }

    await client.end();

    return NextResponse.json({
      success: true,
      tableName,
      message: `Dummy table "${tableName}" created successfully with sample data`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create dummy table";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
