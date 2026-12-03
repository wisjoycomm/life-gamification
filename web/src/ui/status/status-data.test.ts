import { expect, it } from "vitest";
import { starterProfile, summarizeStats } from "./status-data";

it("keeps engine axis order, tenths, bottleneck and the next anti-imbalance gate", () => {
  const { axes, lowest, sum, ready, nextLevel, targetSum } = summarizeStats(starterProfile);
  expect(axes.map(({ key }) => key)).toEqual(["STR", "END", "DEX", "INT", "WIS", "PROF", "CHA", "SOUL"]);
  expect(lowest.key).toBe("CHA");
  expect(sum).toBe(20);
  expect(ready.map(({ key }) => key)).toEqual(["INT"]);
  expect([nextLevel, targetSum]).toEqual([3, 26]);
});
