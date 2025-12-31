import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  // Simulate 2 second delay
  await new Promise((resolve) => setTimeout(resolve, 2000));

  return NextResponse.json({ status: "done" });
}
