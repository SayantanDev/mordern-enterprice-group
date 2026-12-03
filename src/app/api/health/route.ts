import { connection, NextResponse } from 'next/server';
import { connectDB, mongoose } from '@/config/db';

export async function GET() {
  await connection();
  try {
    await connectDB();
    return NextResponse.json({ ok: true, db: mongoose.connection.readyState === 1 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, db: false, message }, { status: 500 });
  }
}
