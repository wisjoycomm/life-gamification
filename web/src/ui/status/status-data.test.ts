import { expect, it } from "vitest";
import { MAX_STAT, STAT_KEYS, type Profile } from "../../core-engine";
import { axisNeighbors, RADAR_ORDER, radarRadius, starterProfile, STAT_DETAILS, statXpThreshold, summarizeStats } from "./status-data";

it("keeps engine axis order, tenths, bottleneck and the next anti-imbalance gate", () => {
  const { axes, lowest, sum, ready, nextLevel, targetSum } = summarizeStats(starterProfile);
  expect(axes.map(({ key }) => key)).toEqual(["STR", "END", "DEX", "INT", "WIS", "PROF", "CHA", "SOUL"]);
  expect(lowest.key).toBe("CHA");
  expect(sum).toBe(20);
  expect(ready.map(({ key }) => key)).toEqual(["INT"]);
  expect([nextLevel, targetSum]).toEqual([3, 26]);
});

it("maps radar radius from -1.0 center to 5.0 outer ring with breakout up to 6.0", () => {
  expect(radarRadius(-1, 60)).toBe(0);
  expect(radarRadius(0, 60)).toBe(10);
  expect(radarRadius(0.5, 60)).toBe(15);
  expect(radarRadius(1, 60)).toBe(20);
  expect(radarRadius(5, 60)).toBe(60);
  expect(radarRadius(5.5, 60)).toBe(65);
  expect(radarRadius(6, 60)).toBe(70);
  expect(radarRadius(8, 60)).toBe(70);
  expect(radarRadius(-3, 60)).toBe(0);
});

it("does not mark stats at max ceiling 6 as rank-up ready", () => {
  const maxed: Profile = {
    ...starterProfile,
    stats: Object.fromEntries(
      STAT_KEYS.map((key) => [key, { ...starterProfile.stats[key], value: 6, rankCeiling: MAX_STAT, rankLocked: true }]),
    ) as Profile["stats"],
  };
  expect(summarizeStats(maxed).ready).toEqual([]);
});

it("places SOUL at 12 o'clock and follows SOUL-WIS-INT-PROF-END-STR-DEX-CHA clockwise", () => {
  expect(RADAR_ORDER).toEqual(["SOUL", "WIS", "INT", "PROF", "END", "STR", "DEX", "CHA"]);
  expect([...RADAR_ORDER].sort()).toEqual([...STAT_KEYS].sort());
});

it("computes adjacent and opposite octagon neighbors with wrap-around", () => {
  expect(axisNeighbors("SOUL")).toEqual({ adjacent: ["CHA", "WIS"], opposite: "END" });
  expect(axisNeighbors("END")).toEqual({ adjacent: ["PROF", "STR"], opposite: "SOUL" });
});

it("computes XP thresholds per band and provides details for all 8 stats", () => {
  expect(statXpThreshold(1.5)).toBe(100);
  expect(statXpThreshold(2.4)).toBe(125);
  expect(statXpThreshold(3.5)).toBe(150);
  expect(statXpThreshold(5.2)).toBe(200);
  for (const key of STAT_KEYS) {
    expect(STAT_DETAILS[key].name.length).toBeGreaterThan(0);
    expect(STAT_DETAILS[key].links.length).toBeGreaterThan(0);
  }
});
