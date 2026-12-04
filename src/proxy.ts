import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const LOGIN_PATH = "/section/login";
const DASHBOARD_PATH = "/section/dashboard";

/**
 * Next.js 16 Proxy guard:
 * Redirects any unauthenticated page request to /section/login.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthenticated = request.cookies.get("meg_demo_auth")?.value === "1";

  // Allow /section/login for unauthenticated users; redirect authenticated users to dashboard
  if (pathname === LOGIN_PATH) {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
    }
    return NextResponse.next();
  }

  // Redirect any unauthenticated request on any other URL back to /section/login
  if (!isAuthenticated) {
    return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  }

  // Redirect root "/" to /section/dashboard when authenticated
  if (pathname === "/") {
    return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - /api/* (backend API routes handle their own JWT auth)
     * - /_next/static/* and /_next/image/*
     * - favicon.ico and static files with extensions
     */
    "/((?!api|_next/static|_next/image|favicon\\.ico|.*\\..*).*)",
  ],
};
