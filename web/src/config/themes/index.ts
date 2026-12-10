export const themes = [
  "warm-paper",
  "minimal-white",
  "sakura-parchment",
  "forest-moss",
  "tarot-arcana",
  "solo-dark",
] as const;

export type Theme = (typeof themes)[number];
export const defaultTheme: Theme = "warm-paper";
export const THEME_STORAGE_KEY = "lifeos:theme";

export type ThemeInfo = {
  id: Theme;
  name: string;
  subtitle: string;
  mode: "light" | "dark";
  swatches: readonly [string, string, string, string];
};

export const themeCatalog: readonly ThemeInfo[] = [
  {
    id: "warm-paper",
    name: "Warm Paper",
    subtitle: "Default journal ink & parchment",
    mode: "light",
    swatches: ["#faf8f4", "#ffffff", "#1c1917", "#2d6a4f"],
  },
  {
    id: "minimal-white",
    name: "Minimal White",
    subtitle: "Crisp daylight & ocean blue",
    mode: "light",
    swatches: ["#ffffff", "#f1f5f9", "#0f172a", "#0284c7"],
  },
  {
    id: "sakura-parchment",
    name: "Sakura Parchment",
    subtitle: "Soft blossom cream & rose ink",
    mode: "light",
    swatches: ["#fdf7f5", "#f7ebe7", "#2c1d1f", "#c45b6e"],
  },
  {
    id: "forest-moss",
    name: "Forest Moss",
    subtitle: "Deep botanical dusk & emerald",
    mode: "dark",
    swatches: ["#0f1a16", "#172721", "#edf5ef", "#6ee7b7"],
  },
  {
    id: "tarot-arcana",
    name: "Tarot Arcana",
    subtitle: "Plum parchment & antique gold",
    mode: "dark",
    swatches: ["#130e1c", "#21172f", "#f9efdf", "#d4af37"],
  },
  {
    id: "solo-dark",
    name: "Solo Dark",
    subtitle: "Slate HUD & neon cyan",
    mode: "dark",
    swatches: ["#0b101b", "#121c2d", "#eef5ff", "#22d3ee"],
  },
];

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && themes.some((theme) => theme === value);
}

export function setTheme(theme: string): boolean {
  if (typeof document === "undefined" || !isTheme(theme)) return false;
  document.documentElement.dataset.theme = theme;
  return true;
}

export function getActiveTheme(): Theme {
  if (typeof document === "undefined") return defaultTheme;
  const current = document.documentElement.dataset.theme;
  return isTheme(current) ? current : defaultTheme;
}

export function readSavedTheme(): Theme {
  try {
    if (typeof localStorage === "undefined") return defaultTheme;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(saved) ? saved : defaultTheme;
  } catch {
    return defaultTheme;
  }
}

export function applyTheme(theme: Theme): boolean {
  if (!setTheme(theme)) return false;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch { /* Storage can be disabled. */ }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:theme-change"));
  }
  return true;
}
