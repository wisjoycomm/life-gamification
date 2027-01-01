"use client";

import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import { SettingsBack } from "../settings/parts";
import { Button, ButtonLink, Card, TextField } from "../primitives";
import { useVault, useVaultDocument, VaultGate } from "../vault";
import { httpsLink, inactiveDays } from "../vault/links";
import { PartyPanel } from "./party-panel";
import { newId } from "../../store/new-id";

type Contact = { id: string; name: string; href: string; closeness: number; sentiment: string; addedAt: string;
  interactions: { at: string; note: string }[] };
const noContacts: Contact[] = [];

/** Saved in the diary, so these stay as they are. The screen shows `sentiments` below. */
const SENTIMENTS = ["Warmth", "Respect", "Friction"] as const;

const text = {
  en: {
    title: "Friends", addLink: "+ Add Link", social: "Co-op \u00b7 outside the vault",
    focusing: "Focusing now", nobody: "No friends focusing", streak: (days: number) => `Co-op Streak: ${days}d`, join: "Join", or: "or",
    vaultOff: "VAULT OFF \u00b7 Local Storage", vaultOpen: "VAULT OPEN \u00b7 CHA Diary (Session)", vaultSettings: "Vault Settings", lock: "Lock Now",
    plainDiary: "Relationship diary (local \u00b7 no password)", privateDiary: "Relationship diary (private \u00b7 AES-256)",
    plainFoot: "Personal Vault is off. Data is stored locally on this device without a password. Enable anytime in Settings.",
    privateFoot: "Names, links and notes are encrypted before storage. Auto-locks on exit.",
    errors: { contact: "Enter a name and a valid HTTPS profile link.", note: "Enter an interaction note." },
    name: "Name", link: "HTTPS profile link", closeness: "Closeness", saveLink: "Save Link",
    sentiment: "Sentiment", sentiments: { Warmth: "Warmth", Respect: "Respect", Friction: "Friction" },
    opening: "Opening diary...", noContacts: "No contacts yet. Add a profile link to start.",
    cooling: "Cooling", last: "Last", noInteractions: "No interactions logged yet.",
    inactive: (days: number) => `${days} days without an interaction. Time to reach out?`,
    openProfile: "Open Profile", resolve: "+ Resolve / Log", log: "+ Log Interaction",
    note: "Interaction note", saveInteraction: "Save Interaction", history: (count: number) => `Interaction history (${count})`,
  },
  vi: {
    title: "Bạn bè", addLink: "+ Thêm liên kết", social: "Co-op \u00b7 không nằm trong kho",
    focusing: "Đang tập trung", nobody: "Chưa có bạn bè nào", streak: (days: number) => `Chuỗi Co-op: ${days} ngày`, join: "Vào", or: "hoặc",
    vaultOff: "KHO ĐANG TẮT \u00b7 Lưu trên máy", vaultOpen: "KHO ĐANG MỞ \u00b7 Nhật ký CHA (phiên này)", vaultSettings: "Cài đặt kho", lock: "Khóa ngay",
    plainDiary: "Nhật ký quan hệ (trên máy \u00b7 không mật khẩu)", privateDiary: "Nhật ký quan hệ (riêng tư \u00b7 AES-256)",
    plainFoot: "Kho cá nhân đang tắt. Dữ liệu lưu trên máy này và không có mật khẩu. Bật lại bất cứ lúc nào trong Cài đặt.",
    privateFoot: "Tên, liên kết và ghi chú được mã hóa trước khi lưu. Kho tự khóa khi thoát.",
    errors: { contact: "Hãy nhập tên và một liên kết hồ sơ HTTPS hợp lệ.", note: "Hãy nhập ghi chú tương tác." },
    name: "Tên", link: "Liên kết hồ sơ HTTPS", closeness: "Độ thân thiết", saveLink: "Lưu liên kết",
    sentiment: "Cảm nhận", sentiments: { Warmth: "Ấm áp", Respect: "Tôn trọng", Friction: "Căng thẳng" },
    opening: "Đang mở nhật ký...", noContacts: "Chưa có liên hệ nào. Hãy thêm một liên kết hồ sơ để bắt đầu.",
    cooling: "Đang nguội dần", last: "Gần nhất", noInteractions: "Chưa ghi lần tương tác nào.",
    inactive: (days: number) => `${days} ngày chưa tương tác. Đã đến lúc hỏi thăm?`,
    openProfile: "Mở hồ sơ", resolve: "+ Hàn gắn / Ghi lại", log: "+ Ghi tương tác",
    note: "Ghi chú tương tác", saveInteraction: "Lưu tương tác", history: (count: number) => `Lịch sử tương tác (${count})`,
  },
};

function SentimentField({ defaultValue }: { defaultValue?: string }) {
  const t = text[useLang()];
  return <label>{t.sentiment}<select className="ui-input" name="sentiment" defaultValue={defaultValue}>
    {SENTIMENTS.map(id => <option key={id} value={id}>{t.sentiments[id]}</option>)}
  </select></label>;
}

type FriendsProps = {
  focusingFriends?: readonly string[]; coopStreak?: number; onJoinFocus?: () => void; onJoinRaid?: () => void;
};

export function FriendsScreen({ focusingFriends = [], coopStreak = 0, onJoinFocus, onJoinRaid }: FriendsProps) {
  const t = text[useLang()];
  const vault = useVault();
  const [addingAt, setAddingAt] = useState<number | null>(null);
  const disabled = vault?.disabled === true;
  const open = Boolean(vault && !vault.recoveryPhrase && (disabled || vault.unlocked));
  const epoch = vault?.epoch ?? 0;
  return <section className="paper-screen paper-friends" aria-label={t.title}>
    <SettingsBack />
    <header className="paper-header"><h1>{t.title}</h1>
      {open && <Button aria-expanded={addingAt === epoch} onClick={() => setAddingAt(addingAt === epoch ? null : epoch)}>{t.addLink}</Button>}
    </header>
    {!isApp && <><Card className="paper-callout sage">
      <h2 className="paper-kicker">{t.social}</h2>
      <p><strong>{t.focusing}:</strong> {focusingFriends.join(", ") || t.nobody} <span className="paper-meta">&middot; {t.streak(coopStreak)}</span></p>
      <p className="paper-meta">{t.join} {onJoinFocus ? <button onClick={onJoinFocus}>Focus Garden</button> : <a href="#focus">Focus Garden</a>}{onJoinRaid && <> {t.or} <button onClick={onJoinRaid}>Boss Raid</button></>} &rarr;</p>
    </Card>
    <PartyPanel /></>}
    <VaultGate embedded>
      <div className="paper-callout indigo paper-row">
        <p>{disabled ? t.vaultOff : t.vaultOpen}</p>
        {disabled ? <ButtonLink className="paper-secondary" href="#privacy">{t.vaultSettings}</ButtonLink>
          : <Button className="paper-secondary" onClick={vault?.lock}>{t.lock}</Button>}
      </div>
      <h2 className="paper-kicker">{disabled ? t.plainDiary : t.privateDiary}</h2>
      <Diary key={epoch} adding={addingAt === epoch} close={() => setAddingAt(null)} />
      <p className="paper-foot">{disabled ? t.plainFoot : t.privateFoot}</p>
    </VaultGate>
  </section>;
}

function Diary({ adding, close }: { adding: boolean; close: () => void }) {
  const lang = useLang();
  const t = text[lang];
  const sentiments: Record<string, string> = t.sentiments;
  const { data, error, saving, save } = useVaultDocument("cha_contacts", noContacts);
  const [inputError, setInputError] = useState<"contact" | "note">();
  const [logging, setLogging] = useState<string | null>(null);
  const [closeness, setCloseness] = useState(3);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name")).trim();
    const link = httpsLink(String(fields.get("link")));
    if (!name || !link) return setInputError("contact");
    setInputError(undefined);
    if (await save([...data, { id: newId(), name, href: link.href, closeness,
      sentiment: String(fields.get("sentiment")), addedAt: new Date().toISOString(), interactions: [] }])) {
      setCloseness(3);
      close();
    }
  }
  async function log(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const note = String(fields.get("note")).trim();
    const sentiment = String(fields.get("sentiment") || "");
    if (!note) return setInputError("note");
    setInputError(undefined);
    if (data && await save(data.map(contact => contact.id === id ? {
      ...contact,
      sentiment: sentiment || contact.sentiment,
      interactions: [...contact.interactions, { at: new Date().toISOString(), note }],
    } : contact))) setLogging(null);
  }
  return <>
    {error && <p role="alert">{error[lang]}</p>}
    {adding && data && <Card><form className="paper-form" onSubmit={event => void add(event)}>
      <TextField label={t.name} name="name" maxLength={120} required />
      <TextField label={t.link} name="link" type="url" maxLength={2048} placeholder="https://" required />
      <label>{t.closeness}: {closeness}/5<input className="ui-input" type="range" min={1} max={5} value={closeness}
        onChange={event => setCloseness(event.target.valueAsNumber)} /></label>
      <SentimentField />
      {inputError && <p role="alert">{t.errors[inputError]}</p>}
      <Button type="submit" disabled={saving}>{t.saveLink}</Button>
    </form></Card>}
    {!data ? !error && <p role="status">{t.opening}</p> : <Card className="paper-list">
      {data.length === 0 && <p>{t.noContacts}</p>}
      {data.map(contact => {
        const last = contact.interactions.at(-1);
        const days = inactiveDays(last?.at ?? contact.addedAt);
        const cooling = days >= 14;
        const tone = cooling || contact.sentiment === "Friction" ? "ochre" : contact.sentiment === "Respect" ? "indigo" : "sage";
        const link = httpsLink(contact.href);
        return <article className={cooling ? "paper-item paper-cooling" : "paper-item"} key={contact.id}>
          <header className="paper-identity">
            <span className={`paper-avatar ${tone}`} aria-hidden="true">{contact.name.slice(0, 1).toUpperCase()}</span>
            <div><h3>{contact.name}</h3><p className="paper-meta">{link?.hostname}</p></div>
            <p className={`paper-badge ${tone}`}>{sentiments[contact.sentiment] ?? contact.sentiment} &middot; {cooling ? t.cooling : `${contact.closeness}/5`}</p>
          </header>
          <p>{last ? `${t.last}: ${last.note}` : t.noInteractions}</p>
          {cooling && <p className="paper-meta">{t.inactive(days)}</p>}
          <div className="paper-actions">
            {link && <ButtonLink className="paper-secondary" href={link.href} target="_blank" rel="noopener noreferrer">{t.openProfile}</ButtonLink>}
            <Button className={cooling ? "paper-ochre-solid" : undefined} aria-expanded={logging === contact.id} onClick={() => { setInputError(undefined); setLogging(logging === contact.id ? null : contact.id); }}>{cooling ? t.resolve : t.log}</Button>
          </div>
          {logging === contact.id && <form className="paper-form" onSubmit={event => void log(event, contact.id)}>
            <TextField name="note" label={t.note} maxLength={1000} required />
            <SentimentField defaultValue={contact.sentiment} />
            {inputError && <p role="alert">{t.errors[inputError]}</p>}
            <Button type="submit" disabled={saving}>{t.saveInteraction}</Button>
          </form>}
          {contact.interactions.length > 0 && <details><summary>{t.history(contact.interactions.length)}</summary>
            <ul>{[...contact.interactions].reverse().map((item, i) => <li key={i}><time dateTime={item.at}>{item.at.slice(0, 10)}</time>: {item.note}</li>)}</ul>
          </details>}
        </article>;
      })}
    </Card>}
  </>;
}
