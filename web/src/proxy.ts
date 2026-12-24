import { NextResponse, type NextRequest } from "next/server";
import { buildCsp } from "./csp";

/** Go API address, read when a request arrives so one build works in every deployment. Unset in production: no accounts. */
const apiUrl = () => process.env.LIFEOS_API_URL || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8080" : "");

// Next 16 proxy entry (replaces middleware.ts). Passes /api/v1 and the party WebSocket (/ws/v1) to the Go server and adds the
// CSP header to every page response.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (/^\/(api|ws)\/v1\//.test(pathname)) {
    const api = apiUrl();
    return api ? NextResponse.rewrite(new URL(pathname + search, api)) : new NextResponse(null, { status: 404 });
  }
  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", buildCsp());
  return response;
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image|favicon.ico).*)" }],
};
