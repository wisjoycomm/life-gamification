import { localDay, pactWaits, settle, STAT_KEYS, type EngineState } from "../core-engine";
import type { Lang } from "../core-engine/text";
import { LifeDB, readCharacter } from "./db";

const text = {
  en: {
    done: "Nothing more to do today. Enjoy your rest!",
    pact: "Your Comeback Pact is waiting: 1.5 times the XP for 3 days, from your first activity on.",
    soon: (stats: string) => `Rusting soon: ${stats}. One quest for each keeps it.`,
    rusty: (stats: string) => `Rusting: ${stats}. One quest for each stops it.`,
    plain: "It is your time. How about one small quest?",
  },
  vi: {
    done: "Hôm nay bạn không cần làm gì thêm. Nghỉ ngơi nhé!",
    pact: "Giao ước trở lại đang chờ: XP nhân 1,5 trong 3 ngày, tính từ hoạt động đầu tiên của bạn.",
    soon: (stats: string) => `Sắp gỉ: ${stats}. Mỗi chỉ số chỉ cần một nhiệm vụ để giữ lại.`,
    rusty: (stats: string) => `Đang gỉ: ${stats}. Mỗi chỉ số chỉ cần một nhiệm vụ để dừng lại.`,
    plain: "Đến giờ rồi. Làm một nhiệm vụ nhỏ nhé?",
  },
};

/** What a reminder says at that moment. The server may not know yet what the player did today, so this looks again. */
export function reminderText(character: EngineState | undefined, lang: Lang, now: Date): string {
  const t = text[lang];
  if (!character) return t.plain;
  const { profile, days } = settle(character, now.toISOString());
  const today = localDay(now), stats = STAT_KEYS.map((key) => ({ key, ...profile.stats[key] }));
  // A new character carries the time of its birth, so without a day in the books nothing was done.
  if (days.get(today)?.rest || days.size > 0 && stats.some(({ lastActiveAt }) => localDay(new Date(lastActiveAt)) === today)) return t.done;
  if (pactWaits(profile)) return t.pact;
  const inState = (state: string) => profile.level > 2 ? stats.filter(({ rustState }) => rustState === state).map(({ key }) => key).join(", ") : "";
  const soon = inState("warning"), rusty = inState("rusty");
  return soon ? t.soon(soon) : rusty ? t.rusty(rusty) : t.plain;
}

/** For the service worker, which runs without the app. */
export async function readReminder(now = new Date()) {
  const db = new LifeDB();
  let lang: Lang = navigator.language.startsWith("vi") ? "vi" : "en";
  try {
    lang = (await db.reminder.get("main"))?.lang ?? lang;
    return { lang, body: reminderText((await readCharacter(db)).saved, lang, now) };
  } catch {
    return { lang, body: text[lang].plain }; // A browser wants to see a notification for every message.
  } finally {
    db.close();
  }
}
