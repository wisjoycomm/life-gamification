import { isInvite } from "../../store/party";
import { isCardLink } from "../trees/cards";

/** The three tabs, the same on every screen size. The app opens on the first one, the Garden. */
export const tabs = [
  ["focus", { en: "Garden", vi: "Vườn" }], ["soul", { en: "SOUL", vi: "SOUL" }], ["settings", { en: "Settings", vi: "Cài đặt" }],
] as const;

/** Screens without a tab. Settings leads to Plan, Friends and Premium. Status, Hub, PROF and Rank-Up are frozen: only their address opens them. */
const innerViews = ["plan", "friends", "premium", "vault", "trees", "reports", "status", "hub", "prof", "rankup"] as const;
export type View = (typeof tabs)[number][0] | (typeof innerViews)[number];

/** The tab that a screen without a tab belongs to. */
export const tabOf: Partial<Record<View, View>> = { trees: "focus", reports: "soul", plan: "settings", friends: "settings", premium: "settings", vault: "settings" };

export function viewHref(view: View) {
  return `/#${view}`;
}

/** The pages of Settings. Each has an address of its own. */
const settingsPages = ["account", "language", "reminder", "ai", "privacy", "backup", "dev"] as const;
export type SettingsPage = (typeof settingsPages)[number];
export const settingsPage = (hash: string) => settingsPages.find((page) => page === hash);

export function resolveView(hash: string) {
  if (settingsPage(hash)) return "settings";
  if (isInvite(hash)) return "friends";
  if (isCardLink(hash)) return "trees";
  return innerViews.find((key) => key === hash) ?? tabs.find(([key]) => key === hash)?.[0] ?? "focus";
}
