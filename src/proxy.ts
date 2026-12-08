import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const LOGIN_PATH = "/section/login";
const DASHBOARD_PATH = "/section/dashboard";

/**
 * Next.js 16 Proxy guard:
 * Only protects /section and /section/* routes.
 * Public website routes (like "/") remain accessible without login.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthenticated = request.cookies.get("meg_demo_auth")?.value === "1";

  // Handle /section root
  if (pathname === "/section") {
    return NextResponse.redirect(
      new URL(isAuthenticated ? DASHBOARD_PATH : LOGIN_PATH, request.url)
    );
  }

  // Handle /section/login
  if (pathname === LOGIN_PATH) {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
    }
    return NextResponse.next();
  }

  // Any other /section/* route requires authentication
  if (!isAuthenticated) {
    return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/section", "/section/:path*"],
};
