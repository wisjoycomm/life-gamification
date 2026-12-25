import { getRewrittenUrl } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCsp } from "./csp";
import { proxy } from "./proxy";

describe("buildCsp", () => {
  const csp = buildCsp();

  it("locks default, frames and objects", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("never allows external origins", () => {
    expect(csp).not.toMatch(/https?:\/\//);
  });
});

describe("proxy", () => {
  const visit = (path: string) => proxy(new NextRequest(`https://life.example${path}`));
  afterEach(() => vi.unstubAllEnvs());

  it("passes the API and the party connection on to the Go server, and nothing else", () => {
    vi.stubEnv("LIFEOS_API_URL", "http://api:8080");
    expect(["/api/v1/state?a=b", "/ws/v1/party", "/", "/ws/other", "/apis/v1/x"].map((path) => getRewrittenUrl(visit(path))))
      .toEqual(["http://api:8080/api/v1/state?a=b", "http://api:8080/ws/v1/party", null, null, null]);
    expect(visit("/").headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  it("has neither without a Go server", () => {
    vi.stubEnv("LIFEOS_API_URL", "");
    expect(["/api/v1/state", "/ws/v1/party"].map((path) => visit(path).status)).toEqual([404, 404]);
  });
});
