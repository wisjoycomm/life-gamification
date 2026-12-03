import { describe, expect, it } from "vitest";
import { buildCsp } from "./middleware";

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
