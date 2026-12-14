import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const LOGIN_PATH = '/section/login';
const DASHBOARD_PATH = '/section/dashboard';

function hasUnexpiredToken(token?: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64)) as { exp?: number };
    if (typeof json.exp === 'number' && json.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Next.js 16 Proxy guard:
 * Protects /section and /section/* routes using the meg_token cookie.
 * Full JWT signature + live DB user/role verification runs in /api/auth/me and API routes.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('meg_token')?.value;
  const isAuthenticated = hasUnexpiredToken(token);

  // Handle /section root
  if (pathname === '/section') {
    return NextResponse.redirect(
      new URL(isAuthenticated ? DASHBOARD_PATH : LOGIN_PATH, request.url)
    );
  }

  // Handle /section/login
  if (pathname === LOGIN_PATH) {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
    }
    const res = NextResponse.next();
    if (token) {
      res.cookies.set('meg_token', '', { path: '/', maxAge: 0 });
    }
    return res;
  }

  // Any other /section/* route requires authentication
  if (!isAuthenticated) {
    const res = NextResponse.redirect(new URL(LOGIN_PATH, request.url));
    if (token) {
      res.cookies.set('meg_token', '', { path: '/', maxAge: 0 });
    }
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/section', '/section/:path*'],
};
