import type { Profile, StatKey } from "./index";
import type { LangText } from "./text";

/** What the player picks before a Focus session. Each one feeds one to three stats, which the Garden never names. */
export const ACTIVITIES = [
  { id: "body", label: { en: "Train the body", vi: "Rèn thân" }, stats: ["STR", "END", "DEX"] },
  { id: "deep", label: { en: "Deep work", vi: "Làm việc sâu" }, stats: ["INT", "PROF"] },
  { id: "create", label: { en: "Create", vi: "Sáng tạo" }, stats: ["PROF"] },
  { id: "calm", label: { en: "Calm", vi: "Tĩnh tâm" }, stats: ["WIS", "SOUL"] },
  { id: "connect", label: { en: "Connect", vi: "Kết nối" }, stats: ["CHA"] },
] as const satisfies readonly { id: string; label: LangText; stats: readonly StatKey[] }[];

export type ActivityId = (typeof ACTIVITIES)[number]["id"];

export const isActivity = (id: unknown): id is ActivityId => ACTIVITIES.some((item) => item.id === id);

/** The one stat that a session of this activity feeds: the weakest, then the first. */
export function activityStat(id: ActivityId, stats?: Profile["stats"]): StatKey {
  const [first, ...rest] = (ACTIVITIES.find((item) => item.id === id) ?? ACTIVITIES[1]).stats;
  if (!stats) return first;
  return rest.reduce<StatKey>((best, key) => stats[key].value < stats[best].value ? key : best, first);
}
