import { afterEach, expect, test, vi } from "vitest";
import { LANGUAGE_STORAGE_KEY, languageScript } from "./language";

afterEach(() => vi.unstubAllGlobals());

/** Runs the script of <head> and returns what it left on <html>. */
function open(saved: string | null, browser: string[]) {
  const root = { lang: "en", dataset: {} };
  const storage = { getItem: (key: string) => key === LANGUAGE_STORAGE_KEY ? saved : null };
  new Function("localStorage", "navigator", "document", languageScript)(storage, { languages: browser }, { documentElement: root });
  return root;
}

test("the page opens in the saved language, else in the first one of the browser that the app has", () => {
  expect(open("vi", ["en-US"])).toEqual({ lang: "vi", dataset: { untranslated: "" } });
  expect(open("en", ["vi-VN"])).toEqual({ lang: "en", dataset: {} });
  expect(open(null, ["fr-FR", "vi-VN", "en"]).lang).toBe("vi");
  expect(open(null, ["fr-FR"]).lang).toBe("en");
  expect(open("fr", ["vi"]).lang).toBe("vi");
});

test("a switch changes the texts, <html lang> and the saved choice, and other tabs follow", async () => {
  const root = { lang: "vi" };
  const saved = new Map<string, string>();
  let changeInOtherTab: (event: { key: string; newValue: string | null }) => void = () => {};
  vi.stubGlobal("document", { documentElement: root });
  vi.stubGlobal("localStorage", { setItem: (key: string, value: string) => saved.set(key, value) });
  vi.stubGlobal("addEventListener", (_type: string, listener: typeof changeInOtherTab) => { changeInOtherTab = listener; });
  vi.resetModules();
  const { setLanguage, useLang } = await import("./language");

  expect(useLang.getState()).toBe("vi");
  expect(useLang.getInitialState()).toBe("en"); // React starts from the texts the page was built with.

  setLanguage("en");
  expect([useLang.getState(), root.lang, saved.get(LANGUAGE_STORAGE_KEY)]).toEqual(["en", "en", "en"]);

  changeInOtherTab({ key: LANGUAGE_STORAGE_KEY, newValue: "vi" });
  changeInOtherTab({ key: LANGUAGE_STORAGE_KEY, newValue: null });
  changeInOtherTab({ key: "something-else", newValue: "en" });
  expect([useLang.getState(), root.lang]).toEqual(["vi", "vi"]);
});
