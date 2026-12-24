import type { EngineState } from "../../core-engine";
import type { Lang } from "../../core-engine/text";

export const periods = ["Weekly", "Monthly", "Yearly"] as const;
export type ChroniclePeriod = (typeof periods)[number];

/** Only pass public activity, never Vault records. Dates are UTC; omit feeds that are not connected. */
export interface PublicHighlights {
  trees?: readonly { day: string }[];
  cardio?: readonly { day: string; distanceMeters: number }[];
  skills?: readonly { day: string; name: string; mastery: number }[];
}

const publicStats = ["STR", "END", "DEX", "INT", "WIS", "PROF"] as const;
const month = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const text = {
  en: {
    week: (start: Date) => `Week of ${shortDate.format(start)}`,
    month: (start: Date) => `${month.format(start)} ${start.getUTCFullYear()}`,
    trees: "Focus Garden grown", cardio: "Health Sync cardio", skill: "Top PROF skill", active: "Public active days",
    tree: (count: number) => `${count} ${count === 1 ? "tree" : "trees"}`, noFeed: "No feed", noPractice: "No practice",
  },
  vi: {
    week: (start: Date) => `Tuần từ ${start.getUTCDate()}/${start.getUTCMonth() + 1}/${start.getUTCFullYear()}`,
    month: (start: Date) => `Tháng ${start.getUTCMonth() + 1}/${start.getUTCFullYear()}`,
    trees: "Cây đã trồng", cardio: "Cardio (Health Sync)", skill: "Top kỹ năng PROF", active: "Số ngày hoạt động",
    tree: (count: number) => `${count} cây`, noFeed: "Chưa có", noPractice: "Chưa luyện",
  },
};
const dayKey = (date: Date) => date.toISOString().slice(0, 10);

export function buildChronicle(
  engine: Pick<EngineState, "days" | "profile">,
  period: ChroniclePeriod,
  now: Date,
  lang: Lang,
  highlights: PublicHighlights = {},
) {
  const t = text[lang];
  const year = now.getUTCFullYear();
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  if (period === "Weekly") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  else if (period === "Monthly") start.setUTCDate(1);
  else start.setUTCMonth(0, 1);

  const from = dayKey(start), through = dayKey(now);
  const inPeriod = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < from || day > through) return false;
    const date = new Date(day);
    return Number.isFinite(date.getTime()) && dayKey(date) === day;
  };
  let activeDays = 0;
  for (const [day, activity] of engine.days) {
    if (inPeriod(day) && publicStats.some((stat) => (activity.raw[stat] ?? 0) > 0)) activeDays++;
  }
  const trees = highlights.trees?.filter(({ day }) => inPeriod(day)).length;
  const meters = highlights.cardio?.reduce((total, { day, distanceMeters }) =>
    inPeriod(day) && Number.isFinite(distanceMeters) && distanceMeters > 0 ? total + distanceMeters : total, 0);
  let top: NonNullable<PublicHighlights["skills"]>[number] | undefined;
  for (const skill of highlights.skills ?? []) {
    if (inPeriod(skill.day) && skill.name.trim() && Number.isFinite(skill.mastery) &&
      skill.mastery >= 0 && skill.mastery <= 10 && (!top || skill.mastery > top.mastery)) top = skill;
  }

  // Level and peak level are derived from all eight stats. Neither belongs on this public card.
  return {
    period,
    from,
    label: period === "Weekly" ? t.week(start) : period === "Monthly" ? t.month(start) : String(year),
    activeDays,
    // ponytail: use current stats until public historical snapshots exist.
    stats: publicStats.map((stat) => [stat, engine.profile.stats[stat].value.toFixed(1)] as const),
    highlights: [
      { label: t.trees, value: trees === undefined ? t.noFeed : t.tree(trees) },
      { label: t.cardio, value: meters === undefined ? t.noFeed : `${(meters / 1000).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km` },
      { label: t.skill, value: top ? top.mastery.toFixed(1) : highlights.skills ? t.noPractice : t.noFeed, skill: top?.name.trim() },
      { label: t.active, value: String(activeDays) },
    ],
  };
}

export function partyInvite(value: string | undefined) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}
