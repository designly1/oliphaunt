import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";

// GET - Get single connection
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const connection = db
    .prepare(
      "SELECT id, name, host, port, username, ssl, created_at FROM connections WHERE id = ? AND user_id = ?"
    )
    .get(id, auth.sub);

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ connection });
}

// PUT - Update connection
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const { name, host, port, username, password, ssl } = await request.json();

  // Check ownership
  const existing = db
    .prepare("SELECT id FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub);

  if (!existing) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    if (password) {
      // Encrypt new password
      const encryptedPassword = await encrypt(password);
      db.prepare(
        "UPDATE connections SET name = ?, host = ?, port = ?, username = ?, password = ?, ssl = ? WHERE id = ?"
      ).run(
        name,
        host,
        port || 5432,
        username,
        encryptedPassword,
        ssl ? 1 : 0,
        id
      );
    } else {
      db.prepare(
        "UPDATE connections SET name = ?, host = ?, port = ?, username = ?, ssl = ? WHERE id = ?"
      ).run(name, host, port || 5432, username, ssl ? 1 : 0, id);
    }

    const connection = db
      .prepare(
        "SELECT id, name, host, port, username, ssl, created_at FROM connections WHERE id = ?"
      )
      .get(id);

    return NextResponse.json({ connection });
  } catch (error) {
    console.error("Update connection error:", error);
    return NextResponse.json(
      { error: "Failed to update connection" },
      { status: 500 }
    );
  }
}

// DELETE - Delete connection
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  // Check ownership
  const existing = db
    .prepare("SELECT id FROM connections WHERE id = ? AND user_id = ?")
    .get(id, auth.sub);

  if (!existing) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  db.prepare("DELETE FROM connections WHERE id = ?").run(id);

  return NextResponse.json({ success: true });
}
