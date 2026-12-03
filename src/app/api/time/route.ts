import { NextResponse } from "next/server";

// Route handler used by the client-rendered page.
export async function GET() {
  return NextResponse.json({
    time: new Date().toISOString(),
    random: Math.round(Math.random() * 1000),
  });
}
