/** The languages of the app. English comes first: the page is built in it (config/language.ts). */
export const languages = ["en", "vi"] as const;
export type Lang = (typeof languages)[number];

/** One text in every language, so the compiler refuses a text that misses one. The screen picks `text[lang]`. */
export type LangText = Readonly<Record<Lang, string>>;
