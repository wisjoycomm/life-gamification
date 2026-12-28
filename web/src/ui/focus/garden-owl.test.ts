import { expect, test } from "vitest";
import { owlVisit } from "./garden-owl";

test("the owl comes now and then, more often in the night, and does not stay", () => {
  const seen = (night: boolean) => Array.from({ length: 600 }, (_, s) => owlVisit(s, night)).filter(Boolean).length;
  expect(owlVisit(0, true)).toBeNull();
  expect(owlVisit(6, true)?.cycle).toBe(0);
  expect(owlVisit(6 + 48, true)?.cycle).toBe(1);
  expect(seen(false)).toBeGreaterThan(0);
  expect(seen(true)).toBeGreaterThan(seen(false));
  expect(seen(true)).toBeLessThan(400);
});
