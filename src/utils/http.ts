import { NextRequest, NextResponse } from 'next/server';

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const notFound = (what = 'Record'): HttpError => new HttpError(404, `${what} not found`);
export const bad = (msg: string, details?: unknown): HttpError => new HttpError(400, msg, details);
export const conflict = (msg: string, details?: unknown): HttpError => new HttpError(409, msg, details);

export const escapeRx = (s: unknown): string => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Start / end of day in IST for "YYYY-MM-DD" or "DD-MM-YYYY" query params.
export function dayBound(v?: string, end = false): Date | undefined {
  if (!v) return undefined;
  let m: RegExpMatchArray | (string | null)[] | null = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    const x = String(v).match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (x) m = [null, x[3], x[2], x[1]];
  }
  if (!m) {
    const d = new Date(v);
    if (isNaN(d.getTime())) throw bad(`Invalid date "${v}"`);
    return d;
  }
  return new Date(`${m[1]}-${m[2]}-${m[3]}T${end ? '23:59:59.999' : '00:00:00'}+05:30`);
}

export function dateRange(from?: string, to?: string): { $gte?: Date; $lte?: Date } | undefined {
  const r: { $gte?: Date; $lte?: Date } = {};
  if (from) r.$gte = dayBound(from);
  if (to) r.$lte = dayBound(to, true);
  return Object.keys(r).length ? r : undefined;
}

export const round2 = (x: unknown): number => Math.round((Number(x) || 0) * 100) / 100;

export function parseQuery(req: NextRequest): Record<string, string> {
  const query: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    query[key] = value;
  });
  return query;
}

export async function parseBody(req: NextRequest): Promise<Record<string, unknown>> {
  if (req.method === 'GET' || req.method === 'HEAD') return {};
  try {
    const text = await req.text();
    if (!text.trim()) return {};
    return JSON.parse(text);
  } catch {
    throw bad('Invalid JSON body');
  }
}

export function errorResponse(err: unknown): NextResponse {
  const e = err as { status?: number; message?: string; name?: string; errors?: Record<string, { message: string }>; path?: string; value?: unknown; code?: number; keyValue?: unknown; details?: unknown };
  let status = typeof e?.status === 'number' ? e.status : 500;
  let message = e?.message || 'Internal server error';

  if (e?.name === 'ValidationError' && e?.errors) {
    status = 400;
    message = Object.values(e.errors as Record<string, { message: string }>)
      .map((item) => item.message)
      .join(', ');
  } else if (e?.name === 'CastError') {
    status = 400;
    message = `Invalid ${e.path}: ${e.value}`;
  } else if (e?.code === 11000) {
    status = 409;
    message = `Duplicate value: ${JSON.stringify(e.keyValue)}`;
  }

  if (status >= 500) console.error(err);
  return NextResponse.json({ error: message, message, details: e?.details }, { status });
}
