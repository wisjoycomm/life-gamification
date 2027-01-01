"use client";

import { setLanguage, useLang } from "../../config/language";
import { languages, type Lang } from "../../core-engine/text";
import { SettingsIcon } from "./parts";

/** Each name is in its own language, so a player who cannot read the current one still finds theirs. */
export const languageNames: Record<Lang, string> = { en: "English", vi: "Tiếng Việt" };

/** For the first screen: one small field, however many languages there are. */
export function LanguageSwitch() {
  const lang = useLang();
  return (
    <div className="language-switch">
      <SettingsIcon name="language" />
      <select aria-label="Language · Ngôn ngữ" value={lang} onChange={(event) => setLanguage(event.target.value as Lang)}>
        {languages.map((id) => <option key={id} value={id} lang={id}>{languageNames[id]}</option>)}
      </select>
      <SettingsIcon name="next" />
    </div>
  );
}

/** For Settings: a list with room for every language. Below each name stands what it is called in the current one. */
export function LanguageList({ title }: { title: string }) {
  const lang = useLang();
  const inCurrent = new Intl.DisplayNames([lang], { type: "language" });
  return (
    <fieldset className="ui-card settings-choices">
      <legend className="sr-only">{title}</legend>
      {languages.map((id) => {
        const translated = inCurrent.of(id);
        return (
          <label key={id} className="settings-choice">
            <input type="radio" name="language" className="sr-only" value={id} checked={lang === id} onChange={() => setLanguage(id)} />
            <span>
              <span className="settings-label" lang={id}>{languageNames[id]}</span>
              {translated && translated.toLowerCase() !== languageNames[id].toLowerCase() && <span className="paper-meta">{translated}</span>}
            </span>
            <SettingsIcon name="check" />
          </label>
        );
      })}
    </fieldset>
  );
}
