import { expect, test } from "vitest";
import { STAT_KEYS } from "../../core-engine";
import { resolveCheck, rooms } from "./rules";

test("the eight rooms use all SDK stats and resolve d20 checks at the boundary", () => {
  expect(rooms.map(([stat]) => stat)).toEqual([...STAT_KEYS]);
  expect(resolveCheck(2.9, 12, () => 0.45)).toEqual({ roll: 10, modifier: 2, passed: true });
  expect(resolveCheck(1.9, 12, () => 0.45).passed).toBe(false);
  expect(resolveCheck(10, 10, () => 0).passed).toBe(false);
  expect(resolveCheck(0, 30, () => 0.99).passed).toBe(true);
});
