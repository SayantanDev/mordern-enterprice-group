import { connection, NextResponse } from 'next/server';
import { connectDB, mongoose } from '@/config/db';

export async function GET() {
  await connection();
  try {
    await connectDB();
    return NextResponse.json({ ok: true, db: mongoose.connection.readyState === 1 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, db: false, message: err?.message }, { status: 500 });
  }
}
