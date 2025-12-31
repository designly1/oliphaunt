import { NextResponse } from "next/server";
import db from "@/lib/db";
import { signJwtToken } from "@/lib/auth";
import { authConfig } from "@/lib/auth-config";

export const dynamic = "force-dynamic";

interface User {
  id: number;
  name: string;
  email: string;
}

// DEV ONLY - Auto-login for browser testing (bypasses password check)
export async function GET() {
  // Only allow in development
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }

  // Get first user
  const user = db.prepare("SELECT id, name, email FROM users LIMIT 1").get() as
    | User
    | undefined;

  if (!user) {
    return NextResponse.json({ error: "No users found" }, { status: 404 });
  }

  const token = await signJwtToken(user.id);

  const response = NextResponse.json({ success: true, user });
  response.cookies.set({
    ...authConfig.jwt.cookieParams,
    value: token,
  });

  return response;
}
