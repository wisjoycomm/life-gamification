import { NextResponse, type NextRequest } from "next/server";
import { buildCsp } from "./middleware";

// Next 16 proxy entry (replaces middleware.ts). Adds the CSP header to every page response.
export function proxy(_request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", buildCsp());
  return response;
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image|favicon.ico).*)" }],
};
