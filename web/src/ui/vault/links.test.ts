import { expect, test } from "vitest";
import { httpsLink, inactiveDays } from "./links";

test("only canonical absolute HTTPS links are clickable", () => {
  expect(httpsLink(" https://example.com/a?b=c ")?.href).toBe("https://example.com/a?b=c");
  for (const link of ["javascript:alert(1)", "data:text/html,hi", "vbscript:foo", "http://example.com", "//example.com",
    "https:///example.com", "https://a@b.example", "https://bad host", "https://example.com\\x", "https://exam\nple.com"]) {
    expect(httpsLink(link), link).toBeNull();
  }
});

test("inactivity uses complete elapsed days", () => {
  expect(inactiveDays("2026-12-01T12:00:00Z", Date.parse("2026-12-03T11:59:59Z"))).toBe(1);
});
