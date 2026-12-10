import { expect, test, vi } from "vitest";
import { applyTheme, defaultTheme, readSavedTheme, setTheme, THEME_STORAGE_KEY, themeCatalog, themes } from "./index";

test("switches only to supported skins on the root element", () => {
  const dataset = { theme: defaultTheme };
  vi.stubGlobal("document", { documentElement: { dataset } });
  try {
    expect(dataset.theme).toBe("warm-paper");
    for (const theme of themes) {
      expect(setTheme(theme)).toBe(true);
      expect(dataset.theme).toBe(theme);
    }
    expect(setTheme("unsupported")).toBe(false);
    expect(dataset.theme).toBe("solo-dark");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("persists applied skin and reads saved theme safely", () => {
  const dataset = { theme: defaultTheme };
  const store = new Map<string, string>();
  const dispatchEvent = vi.fn();
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  });
  vi.stubGlobal("window", { dispatchEvent });
  try {
    expect(themeCatalog).toHaveLength(themes.length);
    expect(readSavedTheme()).toBe("warm-paper");
    expect(applyTheme("sakura-parchment")).toBe(true);
    expect(store.get(THEME_STORAGE_KEY)).toBe("sakura-parchment");
    expect(readSavedTheme()).toBe("sakura-parchment");
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    store.set(THEME_STORAGE_KEY, "invalid-skin");
    expect(readSavedTheme()).toBe("warm-paper");
  } finally {
    vi.unstubAllGlobals();
  }
});
