import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/config/db';
import { authenticate, requireAdmin, requirePermission } from '@/middleware/auth';
import type { UserDocument } from '@/models/parties';
import { errorResponse, parseBody, parseQuery } from '@/utils/http';
import { runWithIdempotency } from '@/utils/idempotency';

export interface ApiContext<P extends Record<string, string> = Record<string, string>> {
  req: NextRequest;
  user?: UserDocument;
  params: P;
  query: Record<string, string>;
  body: Record<string, unknown>;
}

export interface RouteOptions {
  auth?: boolean;
  permit?: string[];
  permits?: string[][];
  admin?: boolean;
  status?: number;
}

export type RouteHandlerFn<P extends Record<string, string> = Record<string, string>> = (
  ctx: ApiContext<P>
) => Promise<unknown> | unknown;

export type NextRouteContext<P extends Record<string, string> = Record<string, string>> = {
  params: Promise<P>;
};

export function withApi<P extends Record<string, string> = Record<string, string>>(
  handler: RouteHandlerFn<P>,
  opts: RouteOptions = {}
) {
  const { auth = true, permit, permits, admin = false, status = 200 } = opts;

  return async (req: NextRequest, context?: NextRouteContext<P>): Promise<NextResponse> => {
    try {
      await connectDB();

      let user: UserDocument | undefined;
      if (auth) {
        user = await authenticate(req);
        if (admin) requireAdmin(user);
        if (permit?.length) requirePermission(user, ...permit);
        if (permits?.length) {
          for (const group of permits) {
            if (group.length) requirePermission(user, ...group);
          }
        }
      }

      const params = (context?.params ? await context.params : {}) as P;
      const query = parseQuery(req);
      const body = await parseBody(req);

      if (!req.headers.get('x-idempotency-key')?.trim()) {
        const result = await handler({ req, user, params, query, body });
        if (result instanceof NextResponse) return result;
        return NextResponse.json(result, { status });
      }

      return await runWithIdempotency(req, user?._id, async () => {
        const result = await handler({ req, user, params, query, body });
        if (result instanceof NextResponse) {
          let parsedBody: unknown = null;
          try {
            parsedBody = await result.clone().json();
          } catch {
            parsedBody = null;
          }
          return { status: result.status, body: parsedBody };
        }
        return { status, body: result };
      });
    } catch (err) {
      return errorResponse(err);
    }
  };
}
