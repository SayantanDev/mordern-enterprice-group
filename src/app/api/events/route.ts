import { connection, NextRequest } from 'next/server';
import { connectDB } from '@/config/db';
import { authenticate } from '@/middleware/auth';
import { errorResponse } from '@/utils/http';
import {
  ensureMongoChangeStream,
  subscribeRealtime,
  type RealtimeEvent,
} from '@/utils/realtime';

export async function GET(req: NextRequest) {
  try {
    await connection();
    await connectDB();
    await authenticate(req);
    ensureMongoChangeStream();
  } catch (err) {
    return errorResponse(err);
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          cleanup();
        }
      };

      const onChange = (ev: RealtimeEvent) => {
        send('change', ev);
      };

      const unsubscribe = subscribeRealtime(onChange);

      const pingTimer = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          cleanup();
        }
      }, 25000);

      function cleanup() {
        if (closed) return;
        closed = true;
        clearInterval(pingTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      }

      req.signal.addEventListener('abort', cleanup);
      send('connected', { ok: true, at: new Date().toISOString() });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
