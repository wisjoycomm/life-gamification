import { STAT_KEYS, type Profile } from "../../core-engine";

const values = [2.5, 2.8, 2.2, 3, 2.4, 2.9, 1.7, 2.5];

// ponytail: first-run sample until onboarding supplies the initial profile.
export const starterProfile: Profile = {
  stats: Object.fromEntries(STAT_KEYS.map((key, index) => [key, {
    value: values[index], xp: 0, rankCeiling: 3, rankLocked: values[index] === 3,
    lastActiveAt: "1970-01-01T00:00:00Z", rustState: "active",
  }])) as Profile["stats"],
  level: 2, peakLevel: 3, mana: 0, comebackPact: null,
};

export function summarizeStats(profile: Profile) {
  const axes = STAT_KEYS.map((key) => ({ key, ...profile.stats[key] }));
  const lowest = axes.reduce((a, b) => a.value <= b.value ? a : b);
  const sum = axes.reduce((total, axis) => total + Math.round(axis.value * 10), 0) / 10;
  const ready = axes.filter((axis) => axis.rankLocked && axis.rankCeiling < 10);
  const nextLevel = profile.level + 1;
  return { axes, lowest, sum, ready, nextLevel, targetSum: 18 + (nextLevel - 2) * 8 };
}

export const decimal = (value: number) => value.toFixed(1);
export const levelNumber = (level: number) => String(level).padStart(2, "0");
