import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { isProtectedRoute, normalizeNextPath, SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (pathname === "/signin") {
    return NextResponse.next();
  }

  if (!isProtectedRoute(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    const nextPath = normalizeNextPath(`${pathname}${search}`);
    const signInUrl = new URL("/signin", request.url);

    if (nextPath) {
      signInUrl.searchParams.set("next", nextPath);
    }

    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/signin", "/patient/:path*", "/doctor/:path*", "/research/:path*"],
};