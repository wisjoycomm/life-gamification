import { isInvite } from "../../store/party";

/** The two tabs. The app opens on the first one, the Garden. */
export const primaryViews = [
  ["focus", { en: "Garden", vi: "Vườn" }], ["soul", { en: "SOUL", vi: "SOUL" }],
] as const;

/** What the menu leads to. Plan stays here until the Garden shows the day's tasks itself. */
export const menuViews = [
  ["plan", { en: "Plan", vi: "Kế hoạch" }], ["friends", { en: "Friends", vi: "Bạn bè" }], ["settings", { en: "Settings", vi: "Cài đặt" }],
] as const;

/** Screens without a tab or a menu entry. Status, Hub, PROF and Rank-Up are frozen: only their address opens them. */
const innerViews = ["vault", "trees", "reports", "status", "hub", "prof", "rankup"] as const;
const listedViews = [...primaryViews, ...menuViews] as const;
export type View = (typeof listedViews)[number][0] | (typeof innerViews)[number];

export function viewHref(view: View) {
  return `/#${view}`;
}

/** These open Settings on the tab of that name. */
export const settingsTab = (hash: string) => hash === "account" || hash === "reminder" || hash === "ai" ? hash : undefined;

export function resolveView(hash: string) {
  if (settingsTab(hash)) return "settings";
  if (isInvite(hash)) return "friends";
  return innerViews.find((key) => key === hash) ?? listedViews.find(([key]) => key === hash)?.[0] ?? "focus";
}
