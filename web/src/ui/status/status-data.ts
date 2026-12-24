import { MAX_STAT, newProfile, STAT_KEYS, type Profile, type StatKey } from "../../core-engine";

export const RADAR_MIN = -1;
export const RADAR_RING_MAX = 5;
export const RADAR_MAX = MAX_STAT;
export const RADAR_RINGS = [5, 4, 3, 2, 1, 0] as const;
export const RADAR_ORDER = ["SOUL", "WIS", "INT", "PROF", "END", "STR", "DEX", "CHA"] as const;

/** Maps a stat value onto octagon radius: -1.0 at center, 0..5 on integer rings, 5..6 breaking out past the outer ring. */
export function radarRadius(value: number, ringRadius = 60): number {
  const clamped = Math.max(RADAR_MIN, Math.min(RADAR_MAX, value));
  return (ringRadius * (clamped - RADAR_MIN)) / (RADAR_RING_MAX - RADAR_MIN);
}

/** Returns the two adjacent (synergy) axes and opposite (balance) axis on the octagon. */
export function axisNeighbors(key: StatKey): { adjacent: [StatKey, StatKey]; opposite: StatKey } {
  const idx = RADAR_ORDER.indexOf(key);
  const len = RADAR_ORDER.length;
  return {
    adjacent: [RADAR_ORDER[(idx + len - 1) % len], RADAR_ORDER[(idx + 1) % len]],
    opposite: RADAR_ORDER[(idx + 4) % len],
  };
}

const values = [2.5, 2.8, 2.2, 3, 2.4, 2.9, 1.7, 2.5];

/** Shown while local data loads or when it cannot be read. Never saved. */
export const blankProfile = newProfile("1970-01-01T00:00:00Z");

/** Mixed Lv.2 stats for tests and the dev panel. Never shown to players. */
export const sampleProfile: Profile = {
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
  const ready = axes.filter((axis) => axis.rankLocked && axis.rankCeiling < MAX_STAT);
  const nextLevel = profile.level + 1;
  return { axes, lowest, sum, ready, nextLevel, targetSum: 18 + (nextLevel - 2) * 8 };
}

export const decimal = (value: number) => value.toFixed(1);
export const levelNumber = (level: number) => String(level).padStart(2, "0");

/** Matches core-engine Stat-XP threshold per +0.1 step. */
export function statXpThreshold(value: number): number {
  const t = Math.round(value * 10);
  return t < 20 ? 100 : t < 30 ? 125 : t < 50 ? 150 : 200;
}

export const STAT_DETAILS: Record<StatKey, {
  name: string;
  pillar: string;
  summary: string;
  combatLabel: (value: number) => string;
  links: readonly { label: string; href: string }[];
}> = {
  END: {
    name: "Endurance",
    pillar: "Physical",
    summary: "Cardio stamina, sleep recovery, hydration & clean nutrition.",
    combatLabel: (v) => `Max HP ${Math.round(v * 10)}`,
    links: [{ label: "Weekly Plan", href: "#plan" }],
  },
  STR: {
    name: "Strength",
    pillar: "Physical",
    summary: "Resistance training, calisthenics, core & explosive power.",
    combatLabel: (v) => `Phys ATK ${decimal(v)}`,
    links: [{ label: "Weekly Plan", href: "#plan" }],
  },
  DEX: {
    name: "Dexterity",
    pillar: "Physical",
    summary: "Mobility, stretching, yoga, agility & reflex coordination.",
    combatLabel: (v) => `Evasion ${decimal(v)}%`,
    links: [{ label: "Weekly Plan", href: "#plan" }],
  },
  INT: {
    name: "Intelligence",
    pillar: "Mental",
    summary: "Deep work, reading, learning, logic & problem solving.",
    combatLabel: (v) => `Magic ATK ${decimal(v)}`,
    links: [{ label: "Focus Garden", href: "#focus" }, { label: "Game Hub", href: "#hub" }],
  },
  WIS: {
    name: "Wisdom",
    pillar: "Mental",
    summary: "Self-control, strict focus completion, vows & reflection.",
    combatLabel: (v) => `Resist ${decimal(v)}`,
    links: [{ label: "Focus Garden", href: "#focus" }, { label: "Weekly Plan", href: "#plan" }],
  },
  PROF: {
    name: "Profession",
    pillar: "Craft",
    summary: "Deliberate practice across your Skill Portfolio & shipped artifacts.",
    combatLabel: (v) => `Crit ${decimal(v)}%`,
    links: [{ label: "PROF Portfolio", href: "#prof" }, { label: "Focus Garden", href: "#focus" }],
  },
  CHA: {
    name: "Charisma",
    pillar: "Social",
    summary: "Real-world relationships, co-op focus & party presence.",
    combatLabel: (v) => `Party Aura ${decimal(v)}%`,
    links: [{ label: "Friends", href: "#friends" }],
  },
  SOUL: {
    name: "Soul",
    pillar: "Identity",
    summary: "Way of Life principles, Life Goals & Bucket List dreams.",
    combatLabel: () => "Ultimate Gauge",
    links: [{ label: "SOUL Chronicle", href: "#soul" }],
  },
};
