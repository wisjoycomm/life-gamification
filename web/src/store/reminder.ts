import { create } from "zustand";
import type { Lang } from "../core-engine/text";
import { db } from "./store";
import { api, ApiError, sync } from "./syncWorker";
import { newId } from "./new-id";

export type ReminderProblem = "denied" | "offline" | "blocked";

/** The time of the daily reminder on this device ("20:00"). Null: none. Undefined: not read yet. */
export const useReminder = create<{ time: string | null | undefined }>(() => ({ time: undefined }));

/** Whether this browser can take messages while the app is closed. On an iPhone only an app on the Home Screen can. */
export const canRemind = () => "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;

let last: Promise<unknown> = Promise.resolve();
/** One after the other: switching the reminder off must win over what the app is still saving since it opened. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = last.then(work);
  last = result.catch(() => {});
  return result;
}

async function subscribe(pushManager: PushManager, applicationServerKey: string) {
  const options = { userVisibleOnly: true, applicationServerKey };
  const old = await pushManager.getSubscription();
  try {
    return await pushManager.subscribe(options);
  } catch (error) {
    if (!old) throw error;
    await old.unsubscribe(); // It belongs to the key of another server, for example before a new installation.
    return pushManager.subscribe(options);
  }
}

async function save(time: string, lang: Lang) {
  // Only production builds have a service worker. Without one, `ready` never answers.
  if (!await navigator.serviceWorker.getRegistration()) throw new Error("No service worker");
  const { pushManager } = await navigator.serviceWorker.ready;
  const { key } = await api("push") as { key: string };
  const { endpoint } = await subscribe(pushManager, key);
  await api("push/save", { endpoint, time, zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  await db.reminder.put({ id: "main", time, lang });
  useReminder.setState({ time });
}

/** Call it from a click: browsers ask for permission only then. */
export async function setReminder(time: string, lang: Lang): Promise<ReminderProblem | undefined> {
  if (await Notification.requestPermission() !== "granted") return "denied";
  try {
    await inTurn(() => save(time, lang));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status === 400) return "blocked"; // 400: the server does not know this browser's push service.
    if (error.status !== 401) return "offline";
    await sync(true); // It notices that the session has ended, and then the panel asks to sign in.
  }
}

export const removeReminder = () => inTurn(remove);

async function remove() {
  await db.reminder.clear();
  useReminder.setState({ time: null });
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await api("push/remove", { endpoint: subscription.endpoint }).catch(() => {}); // Otherwise its next message fails, and then it forgets this device.
  await subscription.unsubscribe().catch(() => {});
}

/**
 * Call when the app opens and when the language changes. While signed in it saves the reminder again, so the server
 * learns that the player is back and in which time zone, and a browser that dropped its subscription gets a new one.
 */
export const keepReminder = (lang: Lang, signedIn: boolean) => inTurn(async () => {
  const row = await db.reminder.get("main");
  useReminder.setState({ time: row?.time ?? null });
  if (!row) return;
  if (!canRemind() || Notification.permission !== "granted") return remove(); // Taken back in the browser's settings.
  if (row.lang !== lang) await db.reminder.update("main", { lang });
  if (signedIn) await save(row.time, lang).catch(() => {}); // The server still has the last one. The next visit tries again.
});

const pad = (value: number) => String(value).padStart(2, "0");
/** The way without an account: a file with a daily event that rings, for the calendar of any device. */
export function calendarFile(time: string, title: string, now = new Date()) {
  const today = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LifeOS RPG//Reminder//EN",
    "BEGIN:VEVENT", `UID:${newId()}`, `DTSTAMP:${now.toISOString().replace(/\.\d+|[-:]/g, "")}`,
    // No time zone: the event stays at this time of day wherever the player is.
    `DTSTART:${today}T${time.replace(":", "")}00`, "DURATION:PT15M", "RRULE:FREQ=DAILY", "TRANSP:TRANSPARENT",
    `SUMMARY:${title}`, `DESCRIPTION:${location.origin}/#plan`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "TRIGGER:PT0S", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
