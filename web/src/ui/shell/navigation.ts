export const primaryViews = [
  ["status", "Status"], ["plan", "Plan"], ["focus", "Focus"], ["soul", "SOUL"],
] as const;

export const secondaryViews = [
  ["hub", "Hub"], ["friends", "Friends"], ["prof", "PROF"], ["reports", "Reports"], ["settings", "Settings"],
] as const;
const [status, plan, focus, soul] = primaryViews;
const [hub, friends, prof, reports, settings] = secondaryViews;
export const sidebarViews = [status, plan, focus, hub, friends, soul, prof, reports, settings] as const;
export type View = (typeof sidebarViews)[number][0] | "vault" | "rankup";

export function viewHref(view: View) {
  return `/#${view}`;
}

/** `#account` opens Settings on its Account tab. */
export function resolveView(hash: string) {
  if (hash === "account") return "settings";
  return hash === "vault" || hash === "rankup" ? hash : sidebarViews.find(([key]) => key === hash)?.[0] ?? "status";
}
