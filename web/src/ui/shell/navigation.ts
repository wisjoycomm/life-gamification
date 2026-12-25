import { isInvite } from "../../store/party";

export const primaryViews = [
  ["status", { en: "Status", vi: "Trạng thái" }], ["plan", { en: "Plan", vi: "Kế hoạch" }],
  ["focus", { en: "Focus", vi: "Tập trung" }], ["soul", { en: "SOUL", vi: "SOUL" }],
] as const;

export const secondaryViews = [
  ["hub", { en: "Hub", vi: "Hub" }], ["friends", { en: "Friends", vi: "Bạn bè" }], ["prof", { en: "PROF", vi: "PROF" }],
  ["reports", { en: "Reports", vi: "Báo cáo" }], ["settings", { en: "Settings", vi: "Cài đặt" }],
] as const;
const [status, plan, focus, soul] = primaryViews;
const [hub, friends, prof, reports, settings] = secondaryViews;
export const sidebarViews = [status, plan, focus, hub, friends, soul, prof, reports, settings] as const;
/** Screens without a tab of their own. */
const innerViews = ["vault", "rankup", "trees"] as const;
export type View = (typeof sidebarViews)[number][0] | (typeof innerViews)[number];

export function viewHref(view: View) {
  return `/#${view}`;
}

/** These open Settings on the tab of that name. */
export const settingsTab = (hash: string) => hash === "account" || hash === "reminder" || hash === "ai" ? hash : undefined;

export function resolveView(hash: string) {
  if (settingsTab(hash)) return "settings";
  if (isInvite(hash)) return "friends";
  return innerViews.find((key) => key === hash) ?? sidebarViews.find(([key]) => key === hash)?.[0] ?? "status";
}
