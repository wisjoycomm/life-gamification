import { create } from "zustand";
import { languages, type Lang } from "../core-engine/text";

export const LANGUAGE_STORAGE_KEY = "lifeos:language";

/**
 * Runs in <head> before the first paint (app/layout.tsx). It puts the saved language in <html lang>, or else the
 * first language of the browser that the app has. The page is built in English, so in another language it stays
 * hidden (app/globals.css) until React has put the right texts in (ui/shell/app-shell.tsx).
 */
export const languageScript = `{
  let saved;
  try { saved = localStorage.getItem("${LANGUAGE_STORAGE_KEY}"); } catch {}
  const root = document.documentElement;
  root.lang = [saved, ...navigator.languages].map((tag) => String(tag).split("-")[0])
    .find((tag) => ${JSON.stringify(languages)}.includes(tag)) ?? "en";
  if (root.lang !== "en") root.dataset.untranslated = "";
}`;

/** The language on screen: `const lang = useLang()`. It starts as the one the page is built in, so React finds the same texts. */
export const useLang = create<Lang>(() => "en");

const isLang = (value: unknown): value is Lang => languages.some((lang) => lang === value);

export function setLanguage(lang: Lang) {
  useLang.setState(lang, true);
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, lang); } catch { /* Storage can be disabled. */ }
}

if (typeof document !== "undefined") {
  const root = document.documentElement;
  if (isLang(root.lang)) useLang.setState(root.lang, true);
  useLang.subscribe((lang) => { root.lang = lang; });
  // Another tab changed it.
  addEventListener("storage", ({ key, newValue }) => {
    if (key === LANGUAGE_STORAGE_KEY && isLang(newValue)) useLang.setState(newValue, true);
  });
}
