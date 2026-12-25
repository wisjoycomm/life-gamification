"use client";

import { setLanguage, useLang } from "../../config/language";
import { languages, type Lang } from "../../core-engine/text";
import "./settings.css";

/** Each name is in its own language, so a player who cannot read the current one still finds theirs. */
const names: Record<Lang, string> = { en: "English", vi: "Tiếng Việt" };

export function LanguageSwitch() {
  const lang = useLang();
  return (
    <div className="language-switch" role="group" aria-label="Language · Ngôn ngữ">
      {languages.map((id) => (
        <button key={id} type="button" className="octagon-pill-btn" lang={id} aria-pressed={lang === id} onClick={() => setLanguage(id)}>
          {names[id]}
        </button>
      ))}
    </div>
  );
}
