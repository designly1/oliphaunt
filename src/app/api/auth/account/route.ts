import { NextResponse } from "next/server";
import { hash } from "@node-rs/argon2";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface User {
  id: number;
  name: string;
  email: string;
}

export async function GET() {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = db
    .prepare("SELECT id, name, email FROM users WHERE id = ?")
    .get(auth.sub) as User | undefined;

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ user });
}

export async function PUT(request: Request) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { name, email, password } = await request.json();

  // Normalize empty strings to undefined
  const newName = name?.trim() || undefined;
  const newEmail = email?.trim() || undefined;
  const newPassword = password?.trim() || undefined;

  // Get current user data
  const currentUser = db
    .prepare("SELECT id, name, email FROM users WHERE id = ?")
    .get(auth.sub) as User | undefined;

  if (!currentUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Detect changes
  const nameChanged = newName && newName !== currentUser.name;
  const emailChanged = newEmail && newEmail !== currentUser.email;
  const passwordChanged = !!newPassword;

  if (!nameChanged && !emailChanged && !passwordChanged) {
    return NextResponse.json({ error: "No changes found" }, { status: 400 });
  }

  try {
    if (passwordChanged) {
      const hashedPassword = await hash(newPassword);
      db.prepare(
        "UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), password = ? WHERE id = ?"
      ).run(
        nameChanged ? newName : null,
        emailChanged ? newEmail : null,
        hashedPassword,
        auth.sub
      );
    } else {
      db.prepare(
        "UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email) WHERE id = ?"
      ).run(
        nameChanged ? newName : null,
        emailChanged ? newEmail : null,
        auth.sub
      );
    }

    const user = db
      .prepare("SELECT id, name, email FROM users WHERE id = ?")
      .get(auth.sub) as User;

    return NextResponse.json({ user });
  } catch (error) {
    console.error("Account update error:", error);
    return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  }
}
