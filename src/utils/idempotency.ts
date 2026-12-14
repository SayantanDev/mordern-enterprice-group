import { NextRequest, NextResponse } from 'next/server';
import IdempotencyKey from '@/models/IdempotencyKey';
import { conflict } from '@/utils/http';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function runWithIdempotency(
  req: NextRequest,
  userId: number | undefined,
  execute: () => Promise<{ status: number; body: unknown }>
): Promise<NextResponse> {
  const rawKey = req.headers.get('x-idempotency-key')?.trim();
  if (!rawKey || !MUTATING_METHODS.has(req.method)) {
    const out = await execute();
    return NextResponse.json(out.body, { status: out.status });
  }

  const scopedKey = `${userId ?? 'anon'}:${req.method}:${req.nextUrl.pathname}:${rawKey}`;

  try {
    await IdempotencyKey.create({
      _id: scopedKey,
      userId,
      method: req.method,
      path: req.nextUrl.pathname,
      status: 'IN_PROGRESS',
    });
  } catch (err) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code !== 11000) throw err;

    const existing = await IdempotencyKey.findById(scopedKey).lean();
    if (existing?.status === 'DONE') {
      return NextResponse.json(existing.responseBody ?? { ok: true }, {
        status: existing.responseStatus || 200,
      });
    }
    throw conflict('This action is already in progress. Please wait.');
  }

  try {
    const out = await execute();
    await IdempotencyKey.updateOne(
      { _id: scopedKey },
      {
        $set: {
          status: 'DONE',
          responseStatus: out.status,
          responseBody: out.body,
        },
      }
    );
    return NextResponse.json(out.body, { status: out.status });
  } catch (err) {
    // Allow retries after validation or conflict failures
    await IdempotencyKey.deleteOne({ _id: scopedKey }).catch(() => {});
    throw err;
  }
}
