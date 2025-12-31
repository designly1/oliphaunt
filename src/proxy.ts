import { NextResponse, NextRequest } from "next/server";
import { isValidToken } from "@/lib/auth";
import { authConfig } from "@/lib/auth-config";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(authConfig.jwt.cookieName)?.value;
  const response = NextResponse.next();

  // Check token validity on all routes (clear invalid tokens)
  if (token) {
    const isValid = await isValidToken(token);
    if (!isValid) {
      // Clear invalid token cookie
      response.cookies.delete(authConfig.jwt.cookieName);
    }
  }

  // Protect all routes under /app
  if (pathname.startsWith("/app")) {
    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const isValid = await isValidToken(token);
    if (!isValid) {
      const redirectResponse = NextResponse.redirect(
        new URL("/login", request.url)
      );
      redirectResponse.cookies.delete(authConfig.jwt.cookieName);
      return redirectResponse;
    }
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
};
