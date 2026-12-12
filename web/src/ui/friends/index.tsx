"use client";

import { useState, type FormEvent } from "react";
import { Button, ButtonLink, Card, TextField } from "../primitives";
import { useVault, useVaultDocument, VaultGate } from "../vault";
import { httpsLink, inactiveDays } from "../vault/links";

type Contact = { id: string; name: string; href: string; closeness: number; sentiment: string; addedAt: string;
  interactions: { at: string; note: string }[] };
const noContacts: Contact[] = [];

type FriendsProps = {
  focusingFriends?: readonly string[]; coopStreak?: number; onJoinFocus?: () => void; onJoinRaid?: () => void;
};

export function FriendsScreen({ focusingFriends = [], coopStreak = 0, onJoinFocus, onJoinRaid }: FriendsProps) {
  const vault = useVault();
  const [addingAt, setAddingAt] = useState<number | null>(null);
  const disabled = vault?.disabled === true;
  const open = Boolean(vault && !vault.recoveryPhrase && (disabled || vault.unlocked));
  const epoch = vault?.epoch ?? 0;
  return <section className="paper-screen paper-friends" aria-label="Friends">
    <header className="paper-header"><h1>Friends</h1>
      {open && <Button aria-expanded={addingAt === epoch} onClick={() => setAddingAt(addingAt === epoch ? null : epoch)}>+ Add Link</Button>}
    </header>
    <Card className="paper-callout sage">
      <h2 className="paper-kicker">Open social (no password)</h2>
      <p><strong>Focusing now:</strong> {focusingFriends.join(", ") || "No friends focusing"} <span className="paper-meta">&middot; Co-op Streak: {coopStreak}d</span></p>
      <p className="paper-meta">Join {onJoinFocus ? <button onClick={onJoinFocus}>Focus Garden</button> : <a href="#focus">Focus Garden</a>} or {onJoinRaid ? <button onClick={onJoinRaid}>Boss Raid</button> : <a href="#hub">Boss Raid</a>} &rarr;</p>
    </Card>
    <VaultGate embedded>
      <div className="paper-callout indigo paper-row">
        <p>{disabled ? "VAULT OFF \u00b7 Local Storage" : "VAULT OPEN \u00b7 CHA Diary (Session)"}</p>
        {disabled ? <ButtonLink className="paper-secondary" href="#settings">Vault Settings</ButtonLink>
          : <Button className="paper-secondary" onClick={vault?.lock}>Lock Now</Button>}
      </div>
      <h2 className="paper-kicker">Relationship diary ({disabled ? "local \u00b7 no password" : "private \u00b7 AES-256"})</h2>
      <Diary key={epoch} adding={addingAt === epoch} close={() => setAddingAt(null)} />
      <p className="paper-foot">
        {disabled
          ? "Personal Vault is off. Data is stored locally on this device without a password. Enable anytime in Settings."
          : "Names, links and notes are encrypted before storage. Auto-locks on exit."}
      </p>
    </VaultGate>
  </section>;
}

function Diary({ adding, close }: { adding: boolean; close: () => void }) {
  const { data, error, saving, save } = useVaultDocument("cha_contacts", noContacts);
  const [inputError, setInputError] = useState("");
  const [logging, setLogging] = useState<string | null>(null);
  const [closeness, setCloseness] = useState(3);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name")).trim();
    const link = httpsLink(String(fields.get("link")));
    if (!name || !link) return setInputError("Enter a name and a valid HTTPS profile link.");
    setInputError("");
    if (await save([...data, { id: crypto.randomUUID(), name, href: link.href, closeness,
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
    if (!note) return setInputError("Enter an interaction note.");
    setInputError("");
    if (data && await save(data.map(contact => contact.id === id ? {
      ...contact,
      sentiment: sentiment || contact.sentiment,
      interactions: [...contact.interactions, { at: new Date().toISOString(), note }],
    } : contact))) setLogging(null);
  }
  return <>
    {error && <p role="alert">{error}</p>}
    {adding && data && <Card><form className="paper-form" onSubmit={event => void add(event)}>
      <TextField label="Name" name="name" maxLength={120} required />
      <TextField label="HTTPS profile link" name="link" type="url" maxLength={2048} placeholder="https://" required />
      <label>Closeness: {closeness}/5<input className="ui-input" type="range" min={1} max={5} value={closeness}
        onChange={event => setCloseness(event.target.valueAsNumber)} /></label>
      <label>Sentiment<select className="ui-input" name="sentiment"><option>Warmth</option><option>Respect</option><option>Friction</option></select></label>
      {inputError && <p role="alert">{inputError}</p>}
      <Button type="submit" disabled={saving}>Save Link</Button>
    </form></Card>}
    {!data ? !error && <p role="status">Opening diary...</p> : <Card className="paper-list">
      {data.length === 0 && <p>No contacts yet. Add a profile link to start.</p>}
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
            <p className={`paper-badge ${tone}`}>{contact.sentiment} &middot; {cooling ? "Cooling" : `${contact.closeness}/5`}</p>
          </header>
          <p>{last ? `Last: ${last.note}` : "No interactions logged yet."}</p>
          {cooling && <p className="paper-meta">{days} days without an interaction. Time to reach out?</p>}
          <div className="paper-actions">
            {link && <ButtonLink className="paper-secondary" href={link.href} target="_blank" rel="noopener noreferrer">Open Profile</ButtonLink>}
            <Button className={cooling ? "paper-ochre-solid" : undefined} aria-expanded={logging === contact.id} onClick={() => { setInputError(""); setLogging(logging === contact.id ? null : contact.id); }}>{cooling ? "+ Resolve / Log" : "+ Log Interaction"}</Button>
          </div>
          {logging === contact.id && <form className="paper-form" onSubmit={event => void log(event, contact.id)}>
            <TextField name="note" label="Interaction note" maxLength={1000} required />
            <label>Sentiment<select className="ui-input" name="sentiment" defaultValue={contact.sentiment}><option>Warmth</option><option>Respect</option><option>Friction</option></select></label>
            {inputError && <p role="alert">{inputError}</p>}
            <Button type="submit" disabled={saving}>Save Interaction</Button>
          </form>}
          {contact.interactions.length > 0 && <details><summary>Interaction history ({contact.interactions.length})</summary>
            <ul>{[...contact.interactions].reverse().map((item, i) => <li key={i}><time dateTime={item.at}>{item.at.slice(0, 10)}</time>: {item.note}</li>)}</ul>
          </details>}
        </article>;
      })}
    </Card>}
  </>;
}
