import { deriveCombatStats, initialState, MAX_STAT, newProfile, STAT_KEYS, type CombatStats, type Profile, type StatKey } from "../../core-engine";
import type { LangText } from "../../core-engine/text";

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
export const blankState = initialState(blankProfile);

/** Mixed Lv.2 stats for tests and the dev panel. Never shown to players. */
export const sampleProfile: Profile = {
  stats: Object.fromEntries(STAT_KEYS.map((key, index) => [key, {
    value: values[index], xp: 0, rankCeiling: 3, rankLocked: values[index] === 3,
    lastActiveAt: "1970-01-01T00:00:00Z", rustState: "active",
  }])) as Profile["stats"],
  level: 2, peakLevel: 3, mana: 0, mysterySeeds: 0, hubTickets: 0, tempoMode: "normal", comebackPact: null,
};

export function summarizeStats(profile: Profile) {
  const axes = STAT_KEYS.map((key) => ({ key, ...profile.stats[key] }));
  const lowest = axes.reduce((a, b) => a.value <= b.value ? a : b);
  const sum = axes.reduce((total, axis) => total + Math.round(axis.value * 10), 0) / 10;
  const ready = axes.filter((axis) => axis.rankLocked && axis.rankCeiling < MAX_STAT);
  const nextLevel = profile.level + 1;
  return { axes, lowest, sum, ready, nextLevel, targetSum: 18 + (nextLevel - 2) * 8, combat: deriveCombatStats(profile.stats) };
}

export const decimal = (value: number) => value.toFixed(1);
export const levelNumber = (level: number) => String(level).padStart(2, "0");

/** Matches core-engine Stat-XP threshold per +0.1 step. */
export function statXpThreshold(value: number): number {
  const t = Math.round(value * 10);
  return t < 20 ? 100 : t < 30 ? 125 : t < 50 ? 150 : 200;
}

const physical = { en: "Physical", vi: "Thể chất" };
const mental = { en: "Mental", vi: "Trí óc" };
const planLink = { label: { en: "Weekly Plan", vi: "Kế hoạch tuần" }, href: "#plan" };
const focusLink = { label: { en: "Focus Garden", vi: "Focus Garden" }, href: "#focus" };

export const STAT_DETAILS: Record<StatKey, {
  name: LangText;
  pillar: LangText;
  summary: LangText;
  combatLabel: (combat: CombatStats) => LangText;
  links: readonly { label: LangText; href: string }[];
}> = {
  END: {
    name: { en: "Endurance", vi: "Sức bền" },
    pillar: physical,
    summary: {
      en: "Cardio stamina, sleep recovery, hydration & clean nutrition.",
      vi: "Sức bền tim mạch, giấc ngủ hồi phục, uống đủ nước và ăn uống lành mạnh.",
    },
    combatLabel: ({ hp }) => ({ en: `Max HP ${hp}`, vi: `HP tối đa ${hp}` }),
    links: [planLink],
  },
  STR: {
    name: { en: "Strength", vi: "Sức mạnh" },
    pillar: physical,
    summary: {
      en: "Resistance training, calisthenics, core & explosive power.",
      vi: "Tập kháng lực, tập với trọng lượng cơ thể, cơ lõi và sức bật.",
    },
    combatLabel: ({ physAtk }) => ({ en: `Phys ATK ${physAtk}`, vi: `Công vật lý ${physAtk}` }),
    links: [planLink],
  },
  DEX: {
    name: { en: "Dexterity", vi: "Khéo léo" },
    pillar: physical,
    summary: {
      en: "Mobility, stretching, yoga, agility & reflex coordination.",
      vi: "Độ linh hoạt, giãn cơ, yoga, sự nhanh nhẹn và phản xạ.",
    },
    combatLabel: ({ evasionPct }) => ({ en: `Evasion ${evasionPct}%`, vi: `Né tránh ${evasionPct}%` }),
    links: [planLink],
  },
  INT: {
    name: { en: "Intelligence", vi: "Trí tuệ" },
    pillar: mental,
    summary: {
      en: "Deep work, reading, learning, logic & problem solving.",
      vi: "Làm việc sâu, đọc, học, tư duy logic và giải quyết vấn đề.",
    },
    combatLabel: ({ magicAtk }) => ({ en: `Magic ATK ${magicAtk}`, vi: `Công phép ${magicAtk}` }),
    links: [focusLink, { label: { en: "Game Hub", vi: "Game Hub" }, href: "#hub" }],
  },
  WIS: {
    name: { en: "Wisdom", vi: "Thông thái" },
    pillar: mental,
    summary: {
      en: "Self-control, strict focus completion, vows & reflection.",
      vi: "Tự chủ, hoàn thành phiên tập trung nghiêm ngặt, giữ lời hứa và phản tư.",
    },
    combatLabel: ({ resist }) => ({ en: `Resist ${resist}%`, vi: `Kháng phép ${resist}%` }),
    links: [focusLink, planLink],
  },
  PROF: {
    name: { en: "Profession", vi: "Chuyên môn" },
    pillar: { en: "Craft", vi: "Tay nghề" },
    summary: {
      en: "Deliberate practice across your Skill Portfolio & shipped artifacts.",
      vi: "Luyện tập có chủ đích theo Hồ sơ kỹ năng và những sản phẩm đã hoàn thành.",
    },
    combatLabel: ({ critPct }) => ({ en: `Crit ${critPct}%`, vi: `Chí mạng ${critPct}%` }),
    links: [{ label: { en: "PROF Portfolio", vi: "Hồ sơ PROF" }, href: "#prof" }, focusLink],
  },
  CHA: {
    name: { en: "Charisma", vi: "Sức hút" },
    pillar: { en: "Social", vi: "Quan hệ" },
    summary: {
      en: "Real-world relationships, co-op focus & party presence.",
      vi: "Quan hệ ngoài đời, tập trung cùng bạn bè và sự có mặt trong nhóm.",
    },
    combatLabel: ({ auraPct }) => ({ en: `Party Aura ${decimal(auraPct)}%`, vi: `Hào quang nhóm ${decimal(auraPct)}%` }),
    links: [{ label: { en: "Friends", vi: "Bạn bè" }, href: "#friends" }],
  },
  SOUL: {
    name: { en: "Soul", vi: "Tâm hồn" },
    pillar: { en: "Identity", vi: "Bản sắc" },
    summary: {
      en: "Way of Life principles, Life Goals & Bucket List dreams.",
      vi: "Nguyên tắc sống, mục tiêu cuộc đời và ước mơ trong Bucket List.",
    },
    combatLabel: ({ ultimatePct }) => ({ en: `Ultimate Gauge +${ultimatePct}%`, vi: `Thanh tuyệt kỹ +${ultimatePct}%` }),
    links: [{ label: { en: "SOUL Chronicle", vi: "Nhật ký SOUL" }, href: "#soul" }],
  },
};
