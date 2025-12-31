import { NextResponse } from "next/server";
import { spawn } from "child_process";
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

// GET - Export database schema using pg_dump
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; dbname: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, dbname } = await params;

  const url = new URL(request.url);
  const format = url.searchParams.get("format") || "schema";

  if (format !== "schema") {
    return NextResponse.json(
      { error: "Invalid format. Use 'schema'" },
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
    let password = "";
    if (connection.password) {
      password = await decrypt(connection.password);
    }

    // Build pg_dump arguments
    const args = [
      "--schema-only",
      "--no-owner",
      "--no-privileges",
      "-h",
      connection.host,
      "-p",
      connection.port.toString(),
      "-U",
      connection.username,
      "-d",
      dbname,
    ];

    // Run pg_dump with password via environment variable
    const result = await new Promise<{ stdout: string; stderr: string }>(
      (resolve, reject) => {
        const chunks: Buffer[] = [];
        const errorChunks: Buffer[] = [];

        const proc = spawn("pg_dump", args, {
          env: {
            ...process.env,
            PGPASSWORD: password,
            // Disable SSL verification if not using SSL
            PGSSLMODE: connection.ssl ? "require" : "disable",
          },
        });

        proc.stdout.on("data", (chunk) => {
          chunks.push(chunk);
        });

        proc.stderr.on("data", (chunk) => {
          errorChunks.push(chunk);
        });

        proc.on("close", (code) => {
          const stdout = Buffer.concat(chunks).toString("utf-8");
          const stderr = Buffer.concat(errorChunks).toString("utf-8");

          if (code === 0) {
            resolve({ stdout, stderr });
          } else {
            reject(new Error(stderr || `pg_dump exited with code ${code}`));
          }
        });

        proc.on("error", (err) => {
          reject(
            new Error(
              `Failed to run pg_dump: ${err.message}. Make sure pg_dump is installed.`
            )
          );
        });
      }
    );

    const filename = `${dbname}_schema_${
      new Date().toISOString().split("T")[0]
    }.sql`;

    return new Response(result.stdout, {
      headers: {
        "Content-Type": "application/sql",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to export schema";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
