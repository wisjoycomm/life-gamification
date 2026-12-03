export const themes = ["warm-paper", "minimal-white", "tarot-arcana", "solo-dark"] as const;
export type Theme = (typeof themes)[number];
export const defaultTheme: Theme = "warm-paper";

export function setTheme(theme: string): boolean {
  if (typeof document === "undefined" || !themes.some((value) => value === theme)) return false;
  document.documentElement.dataset.theme = theme;
  return true;
}
