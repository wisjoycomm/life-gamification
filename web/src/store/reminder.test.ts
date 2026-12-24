import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialState, newProfile, STAT_KEYS, type EngineState, type StatKey } from "../core-engine";
import { applyIntent } from "../core-engine/intents";
import { toRow } from "./db";
import { calendarFile, canRemind, keepReminder, removeReminder, setReminder, useReminder } from "./reminder";
import { readReminder, reminderText } from "./reminder-text";
import { db } from "./store";

/** The time zone of the tests can be any, so days are counted at noon there. */
const noon = (day: number) => new Date(2027, 1, day, 12);
const iso = (day: number) => noon(day).toISOString();
const quest = (day: number) => ({ clientEventId: crypto.randomUUID(), occurredAt: iso(day), kind: "focus_complete", statKey: "INT", durationMinutes: 25 }) as const;

/** A Lv.4 character that was last active on day 1, except for the stats named here. */
function idle(active: Partial<Record<StatKey, number>> = {}): EngineState {
  const state = initialState(newProfile(iso(1)));
  for (const key of STAT_KEYS) Object.assign(state.profile.stats[key], { value: 4.5, rankCeiling: 5, lastActiveAt: iso(active[key] ?? 1) });
  Object.assign(state.profile, { level: 4, peakLevel: 4 });
  return { ...state, maintenanceDay: iso(1).slice(0, 10) };
}

it("says what the player can lose or win now, in both languages", () => {
  const say = (state: EngineState | undefined, day: number) => [reminderText(state, "en", noon(day)), reminderText(state, "vi", noon(day))];
  const plain = ["It is your time. How about one small quest?", "Đến giờ rồi. Làm một nhiệm vụ nhỏ nhé?"];
  expect(say(undefined, 3)).toEqual(plain);
  expect(say(initialState(newProfile(iso(3))), 3)).toEqual(plain); // Born today, but nothing done.
  expect(say(idle(), 3)).toEqual(plain);

  const fresh = { INT: 8, WIS: 8, PROF: 8, END: 8, DEX: 8, STR: 1 };
  const words = Array.from({ length: 7 }, (_, n) => say(idle(fresh), 5 + n)[0]);
  const soon = words.indexOf("Rusting soon: STR. One quest for each keeps it.");
  expect(soon).toBeGreaterThan(0);
  expect(words.slice(0, soon).every((text) => text === plain[0])).toBe(true);
  expect(words[soon + 1]).toBe("Rusting: STR. One quest for each stops it.");
  expect(say(idle(fresh), 5 + soon)[1]).toBe("Sắp gỉ: STR. Mỗi chỉ số chỉ cần một nhiệm vụ để giữ lại.");

  // Down at Lv.2 nothing rusts any more, whatever is still written there.
  const low = idle();
  low.profile.level = 2;
  low.profile.stats.STR.rustState = "warning";
  expect(say(low, 3)).toEqual(plain);

  const pact = idle();
  pact.profile.comebackPact = { active: true, targetLevel: 5, multiplier: 1.5, expiresAt: iso(5) };
  expect(say(pact, 3)[1]).toMatch(/^Giao ước trở lại đang chờ/);
});

it("does not ask for more when the day is done", () => {
  const done = "Nothing more to do today. Enjoy your rest!";
  const active = applyIntent(idle(), quest(3));
  expect(reminderText(active, "en", noon(3))).toBe(done);
  expect(reminderText(active, "en", noon(4))).not.toBe(done);
  const rest = applyIntent(idle(), { clientEventId: crypto.randomUUID(), occurredAt: iso(3), kind: "rest_day_activate", day: "2027-02-03" });
  expect(reminderText(rest, "en", noon(3))).toBe(done);
  expect(reminderText(rest, "en", noon(4))).not.toBe(done);
});

const key = "BKey", endpoint = "https://fcm.googleapis.com/fcm/send/abc";
let calls: [path: string, body: unknown][], status: number, permission: NotificationPermission;
/** The browser's push subscription: for which server key, or none. */
let subscribed: string | null;
const subscription = { endpoint, unsubscribe: async () => { subscribed = null; return true; } };
const pushManager = {
  getSubscription: async () => subscribed === null ? null : subscription,
  subscribe: async ({ applicationServerKey, userVisibleOnly }: { applicationServerKey: string; userVisibleOnly: boolean }) => {
    if (!userVisibleOnly || (subscribed !== null && subscribed !== applicationServerKey)) throw new DOMException("other key", "InvalidStateError");
    subscribed = applicationServerKey;
    return subscription;
  },
};
const browser = (more: object = {}) => {
  vi.stubGlobal("window", { Notification: {}, PushManager: {} });
  vi.stubGlobal("Notification", { get permission() { return permission; }, requestPermission: async () => permission });
  vi.stubGlobal("navigator", { language: "vi-VN", serviceWorker: { getRegistration: async () => ({ pushManager }), ready: Promise.resolve({ pushManager }) }, ...more });
};
const row = () => db.reminder.get("main");

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  useReminder.setState({ time: undefined });
  [calls, status, permission, subscribed] = [[], 200, "granted", null];
  browser();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push([url.replace("/api/v1/", ""), init?.body ? JSON.parse(init.body as string) : null]);
    return url.endsWith("/push") ? new Response(JSON.stringify({ key }), { status }) : new Response(null, { status: status === 200 ? 204 : status });
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

it("turns a reminder on, changes and removes it", async () => {
  expect(canRemind()).toBe(true);
  expect(await setReminder("20:00", "vi")).toBeUndefined();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  expect(calls).toEqual([["push", null], ["push/save", { endpoint, time: "20:00", zone }]]);
  expect(await row()).toEqual({ id: "main", time: "20:00", lang: "vi" });
  expect([subscribed, useReminder.getState().time]).toEqual([key, "20:00"]);

  expect(await setReminder("07:30", "vi")).toBeUndefined();
  expect(calls.at(-1)).toEqual(["push/save", { endpoint, time: "07:30", zone }]);
  await removeReminder();
  expect(calls.at(-1)).toEqual(["push/remove", { endpoint }]);
  expect([subscribed, useReminder.getState().time, await row()]).toEqual([null, null, undefined]);
  calls = [];
  await removeReminder();
  expect(calls).toEqual([]);
});

it("takes over a subscription that belongs to another server", async () => {
  subscribed = "old key";
  expect(await setReminder("20:00", "en")).toBeUndefined();
  expect(subscribed).toBe(key);
});

it("says why it could not", async () => {
  permission = "denied";
  expect(await setReminder("20:00", "en")).toBe("denied");
  expect(calls).toEqual([]);
  permission = "granted";
  status = 503;
  expect(await setReminder("20:00", "en")).toBe("offline");
  status = 400; // A browser whose push service the server does not know.
  expect(await setReminder("20:00", "en")).toBe("blocked");
  status = 401;
  expect(await setReminder("20:00", "en")).toBeUndefined();
  browser({ serviceWorker: { getRegistration: async () => undefined } }); // As in development.
  expect(await setReminder("20:00", "en")).toBe("blocked");
  expect([useReminder.getState().time, await row()]).toEqual([undefined, undefined]);
  vi.stubGlobal("window", {});
  expect(canRemind()).toBe(false);
});

it("saves the reminder again when the app opens", async () => {
  await keepReminder("vi", true);
  expect([calls, useReminder.getState().time]).toEqual([[], null]);
  await db.reminder.put({ id: "main", time: "20:00", lang: "vi" });

  await keepReminder("en", false); // Signed out, so the server is not asked.
  expect([calls, useReminder.getState().time, (await row())?.lang]).toEqual([[], "20:00", "en"]);
  await keepReminder("en", true);
  expect(calls.map(([path]) => path)).toEqual(["push", "push/save"]);
  status = 0;
  vi.stubGlobal("fetch", async () => { throw new TypeError("network"); });
  await keepReminder("en", true);
  expect((await row())?.time).toBe("20:00");

  permission = "denied"; // Taken back in the settings of the browser.
  await keepReminder("en", true);
  expect([useReminder.getState().time, await row()]).toEqual([null, undefined]);
});

it("stays off when it is switched off while the app still saves it", async () => {
  await db.reminder.put({ id: "main", time: "20:00", lang: "vi" });
  const kept = keepReminder("vi", true), removed = removeReminder();
  await Promise.all([kept, removed]);
  expect(calls.map(([path]) => path)).toEqual(["push", "push/save", "push/remove"]);
  expect([subscribed, useReminder.getState().time, await row()]).toEqual([null, null, undefined]);
});

it("gives the service worker its text without the app", async () => {
  expect((await readReminder(noon(3))).lang).toBe("vi"); // No choice yet: the language of the browser.
  await db.reminder.put({ id: "main", time: "20:00", lang: "en" });
  await db.snapshot.put(toRow(idle()));
  expect(await readReminder(noon(3))).toEqual({ lang: "en", body: "It is your time. How about one small quest?" });
  const intent = quest(3); // Not sent yet: the snapshot of another tab can miss it.
  await db.syncOutbox.add({ clientEventId: intent.clientEventId, intent });
  expect((await readReminder(noon(3))).body).toBe("Nothing more to do today. Enjoy your rest!");
  await db.snapshot.put({ id: "main" } as never); // Damaged.
  expect((await readReminder(noon(3))).body).toBe("It is your time. How about one small quest?");
});

it("writes a calendar file with a daily alarm", () => {
  vi.stubGlobal("location", { origin: "https://life.example" });
  const lines = calendarFile("07:05", "Một nhiệm vụ", noon(3)).split("\r\n");
  expect(lines).toEqual(expect.arrayContaining([
    "DTSTART:20270203T070500", "RRULE:FREQ=DAILY", "SUMMARY:Một nhiệm vụ", "DESCRIPTION:https://life.example/#plan", "ACTION:DISPLAY",
  ]));
  expect(lines.find((line) => line.startsWith("DTSTAMP:"))).toMatch(/^DTSTAMP:\d{8}T\d{6}Z$/);
  expect([lines[0], ...lines.slice(-2)]).toEqual(["BEGIN:VCALENDAR", "END:VCALENDAR", ""]);
});
