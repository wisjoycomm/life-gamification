import { useId, type ReactNode } from "react";
import { useLang } from "../../config/language";
import "./settings.css";

const text = { en: { back: "Settings" }, vi: { back: "Cài đặt" } };

const PATHS = {
  language: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5S9.4 5.9 12 3.5z" /></>,
  reminder: <><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0M12 3.5v2" /></>,
  ai: <><path d="M11 4.5l1.7 4.8 4.8 1.7-4.8 1.7L11 17.5l-1.7-4.8L4.5 11l4.8-1.7z" /><path d="M18 15.5v5M15.5 18h5" /></>,
  privacy: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" /></>,
  backup: <><path d="M12 14V4M8 7.5L12 3.5l4 4" /><path d="M4.5 13.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4.5" /></>,
  plan: <><rect x="4" y="5.5" width="16" height="15" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8.5 15l2.3 2.3 4.7-4.3" /></>,
  friends: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19c.5-3.4 2.9-5.2 6-5.2s5.5 1.8 6 5.2M16 5.7a3 3 0 0 1 0 5.7M18 14.3c1.7.7 2.8 2.3 3 4.7" /></>,
  premium: <path d="M4 8l4.3 3.5L12 5.5l3.7 6L20 8l-1.5 10h-13z" />,
  dev: <path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13" />,
  next: <path d="M9.5 6l6 6-6 6" />,
  back: <path d="M14.5 6l-6 6 6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
} satisfies Record<string, ReactNode>;

export type SettingsIconName = keyof typeof PATHS;

export function SettingsIcon({ name }: { name: SettingsIconName }) {
  return (
    <svg className="settings-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/** On top of every screen that opens from the list. */
export function SettingsBack() {
  return <a className="settings-back" href="#settings"><SettingsIcon name="back" />{text[useLang()].back}</a>;
}

/** Rows that belong together, in one card under a small title. */
export function SettingsGroup({ title, tone, children }: { title?: string; tone?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="settings-group" aria-labelledby={title && id}>
      {title && <h2 id={id}>{title}</h2>}
      <div className={`ui-card ${tone ?? ""}`}>{children}</div>
    </section>
  );
}

/** One line of the list: what it is, how it is set now, and the way to its page. */
export function SettingsRow({ page, icon, label, value, current }: { page: string; icon: SettingsIconName; label: string; value?: string; current?: boolean }) {
  return (
    <a className="settings-row" href={`#${page}`} data-page={page} aria-current={current ? "page" : undefined}>
      <span className="settings-tile"><SettingsIcon name={icon} /></span>
      <span className="settings-label">{label}</span>
      {value && <span className="settings-value">{value}</span>}
      <SettingsIcon name="next" />
    </a>
  );
}

export function Switch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <button type="button" role="switch" className="settings-switch" aria-checked={checked} aria-labelledby={id} aria-describedby={hint && `${id}-hint`} disabled={disabled} onClick={() => onChange(!checked)}>
      <span>
        <span id={id} className="settings-label">{label}</span>
        {hint && <span id={`${id}-hint`} className="paper-meta">{hint}</span>}
      </span>
      <span className="settings-knob" aria-hidden="true" />
    </button>
  );
}
