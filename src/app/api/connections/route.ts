import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";

// GET - List all connections for user
export async function GET() {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connections = db
    .prepare(
      "SELECT id, name, host, port, username, ssl, created_at FROM connections WHERE user_id = ? ORDER BY name"
    )
    .all(auth.sub);

  return NextResponse.json({ connections });
}

// POST - Create new connection
export async function POST(request: Request) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { name, host, port, username, password, ssl } = await request.json();

  if (!name || !host || !username) {
    return NextResponse.json(
      { error: "Missing required fields" },
      { status: 400 }
    );
  }

  try {
    // Encrypt password before storing
    const encryptedPassword = password ? await encrypt(password) : "";

    const result = db
      .prepare(
        "INSERT INTO connections (user_id, name, host, port, username, password, ssl) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .run(
        auth.sub,
        name,
        host,
        port || 5432,
        username,
        encryptedPassword,
        ssl ? 1 : 0
      );

    const connection = db
      .prepare(
        "SELECT id, name, host, port, username, ssl, created_at FROM connections WHERE id = ?"
      )
      .get(result.lastInsertRowid);

    return NextResponse.json({ connection }, { status: 201 });
  } catch (error) {
    console.error("Create connection error:", error);
    return NextResponse.json(
      { error: "Failed to create connection" },
      { status: 500 }
    );
  }
}
