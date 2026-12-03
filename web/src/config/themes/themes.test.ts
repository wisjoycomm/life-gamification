import { expect, test, vi } from "vitest";
import { defaultTheme, setTheme, themes } from "./index";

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
