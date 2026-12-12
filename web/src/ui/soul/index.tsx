"use client";

import { useState, type FormEvent } from "react";
import { useStore } from "../../store/store";
import { Button, ButtonLink, Card, StatValue, TextField } from "../primitives";
import { VaultGate, useVault, useVaultDocument } from "../vault";

type Completion = { clientEventId: string; occurredAt: string };
type Dream = { id: string; title: string; steps: string[]; memory?: Completion & { text: string; rankPassed?: boolean } };
type Chronicle = { identity: string; avatar: string; principles: string[]; goals: { id: string; title: string; progress: number }[]; dreams: Dream[] };
const blank: Chronicle = { identity: "", avatar: "", principles: [], goals: [], dreams: [] };
type Props = { onBucketCrossed?: (completion: Completion) => Promise<{ rankPassed: boolean }> };

export function SoulScreen(props: Props) {
  const vault = useVault();
  const disabled = vault?.disabled === true;
  const open = Boolean(vault && !vault.recoveryPhrase && (disabled || vault.unlocked));
  return <section className="paper-screen paper-soul" aria-label="SOUL Chronicle">
    <header className="paper-header"><h1>SOUL</h1>{disabled
      ? <ButtonLink href="#settings" className="paper-secondary">Vault Off</ButtonLink>
      : open ? <Button className="indigo" onClick={vault?.lock}>Lock Vault</Button>
        : <span className="paper-badge indigo">Vault Locked</span>}</header>
    <VaultGate embedded><ChronicleScreen {...props} /></VaultGate>
  </section>;
}

function ChronicleScreen({ onBucketCrossed }: Props) {
  const soul = useStore(state => state.engine?.profile.stats.SOUL);
  const { data, error, save, saving } = useVaultDocument("soul_chronicle", blank);
  const [panel, setPanel] = useState("");
  const [message, setMessage] = useState("");
  const [proving, setProving] = useState(false);
  const toggle = (panelId: string) => { setMessage(""); setPanel(panel === panelId ? "" : panelId); };
  const disabled = saving || proving;
  const action = (label: string, panelId: string) => <Button className="paper-secondary" disabled={disabled} aria-expanded={panel === panelId}
    onClick={() => toggle(panelId)}>{label}</Button>;

  function edit(update: (fields: FormData) => Chronicle | null, afterSave?: (next: Chronicle) => Promise<void>) {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setMessage("");
      if (disabled) return;
      const next = update(new FormData(event.currentTarget));
      if (next && await save(next)) { setPanel(""); await afterSave?.(next); }
    };
  }
  const text = (fields: FormData, name: string) => String(fields.get(name) ?? "").trim();

  // ponytail: the host submits opaque, idempotent proof once the server can verify it; never send the memory.
  async function confirmRank(next: Chronicle, memory: NonNullable<Dream["memory"]>) {
    if (!onBucketCrossed) return;
    setProving(true);
    try {
      const { clientEventId, occurredAt } = memory;
      const result = await onBucketCrossed({ clientEventId, occurredAt });
      await save({ ...next, dreams: next.dreams.map(item => item.memory?.clientEventId === clientEventId
        ? { ...item, memory: { ...memory, rankPassed: result.rankPassed } } : item) });
    } catch { setMessage("Memory saved. Rank-up confirmation failed; try again."); }
    finally { setProving(false); }
  }

  return <>
    {(error || message) && <p role="alert">{error || message}</p>}
    {!data ? !error && <p role="status">Opening chronicle...</p> : <>
      <Card className="paper-identity">
        <span className="paper-avatar" aria-hidden="true">{data.avatar || data.identity.slice(0, 1).toUpperCase() || "?"}</span>
        <div><h2 className="paper-name">{data.identity || "Your identity"}</h2>
          {soul && <StatValue data-drifting={soul.rustState !== "active" || undefined}>SOUL {soul.value.toFixed(1)} &middot; {soul.rustState === "active" ? "Active" : "Drifting"}</StatValue>}
        </div>
        {action("Avatar →", "identity")}
        {panel === "identity" && <form className="paper-form" onSubmit={edit(fields => ({ ...data, identity: text(fields,"identity"), avatar: text(fields,"avatar") }))}>
          <TextField label="Display name and title" name="identity" defaultValue={data.identity} maxLength={120} required />
          <TextField label="Avatar initials" name="avatar" defaultValue={data.avatar} maxLength={3} />
          <Button type="submit" disabled={disabled}>Save Identity</Button>
        </form>}
      </Card>
      <Card className="paper-flow">
        <div className="paper-row"><h2 className="paper-kicker">Way of Life (my principles)</h2>{action("Edit", "principles")}</div>
        {data.principles.length > 0 ? <ol className="paper-principles">{data.principles.map((principle, i) => <li key={i}>{principle}</li>)}</ol> : <p>Write 3 to 5 principles to live by.</p>}
        {panel === "principles" && <form className="paper-form" onSubmit={edit(fields => {
          const principles = fields.getAll("principle").map(value => String(value).trim()).filter(Boolean);
          if (principles.length < 3) { setMessage("Enter at least three principles."); return null; }
          return { ...data, principles };
        })}>
          {Array.from({ length: 5 }, (_, i) => <TextField key={i} label={`Principle ${i + 1}`} name="principle" maxLength={250}
            defaultValue={data.principles[i]} required={i < 3} />)}
          <Button type="submit" disabled={disabled}>Save Principles</Button>
        </form>}
      </Card>
      <Card className="paper-flow">
        <div className="paper-row"><h2 className="paper-kicker">Life Goals</h2>{action("+ Add Goal", "goal")}</div>
        {data.goals.length === 0 && <p>No life goals yet.</p>}
        {data.goals.map(goal => <div className="paper-flow" key={goal.id}>
          <div className="paper-row"><strong>{goal.title}</strong><StatValue>{goal.progress}%</StatValue></div>
          <progress aria-label={`${goal.title} progress`} value={goal.progress} max={100} />
          {action("Update Progress", goal.id)}
          {panel === goal.id && <form className="paper-form" onSubmit={edit(fields => ({ ...data, goals: data.goals.map(item => item.id === goal.id
            ? { ...item, progress: Number(fields.get("progress")) } : item) }))}>
            <TextField label="Progress (%)" name="progress" type="number" min={0} max={100} defaultValue={goal.progress} required />
            <Button type="submit" disabled={disabled}>Save Progress</Button>
          </form>}
        </div>)}
        {panel === "goal" && <form className="paper-form" onSubmit={edit(fields => {
          const title = text(fields,"title");
          return title ? { ...data, goals: [...data.goals, { id: crypto.randomUUID(), title, progress: 0 }] } : null;
        })}><TextField label="Goal" name="title" maxLength={160} required /><Button type="submit" disabled={disabled}>Save Goal</Button></form>}
      </Card>
      <Card className="paper-flow">
        <h2 className="paper-kicker">Bucket List (rank-up = cross off a dream)</h2>
        {data.dreams.length === 0 && <p>No bucket list dreams yet.</p>}
        {data.dreams.map(dream => {
          const memory = dream.memory;
          return <article className="paper-dream" key={dream.id}>
            <div className="paper-dream-head">
              <span className={memory ? "paper-dream-check done" : "paper-dream-check"} aria-hidden="true">{memory ? "\u2713" : ""}</span>
              <h3 className={memory ? "paper-dream-done" : undefined}>{dream.title}</h3>
              {!memory && action("+ Step", `${dream.id}:step`)}
            </div>
            {dream.steps.length > 0 && <ul>{dream.steps.map((step, i) => <li key={i}>{step}</li>)}</ul>}
            {!memory && <div className="paper-actions">{action("Cross Off", dream.id)}</div>}
            {memory && <>
              <p className="paper-meta">Memory saved{memory.rankPassed ? " / Passed SOUL Rank-Up!" : ""}</p>
              <p>{memory.text}</p>
              {onBucketCrossed && memory.rankPassed === undefined && <Button className="paper-secondary" disabled={disabled}
                onClick={() => void confirmRank(data, memory)}>Confirm Rank-Up</Button>}
            </>}
            {panel === `${dream.id}:step` && <form className="paper-form" onSubmit={edit(fields => {
              const step = text(fields,"step");
              return step ? { ...data, dreams: data.dreams.map(item => item.id === dream.id ? { ...item, steps: [...item.steps, step] } : item) } : null;
            })}><TextField label="Step" name="step" maxLength={300} required /><Button type="submit" disabled={disabled}>Save Step</Button></form>}
            {panel === dream.id && <form className="paper-form" onSubmit={edit(fields => {
              const note = text(fields,"memory");
              if (!note) { setMessage("Enter a memory before crossing off this dream."); return null; }
              const memory = { text: note, clientEventId: crypto.randomUUID(), occurredAt: new Date().toISOString() };
              return { ...data, dreams: data.dreams.map(item => item.id === dream.id ? { ...item, memory } : item) };
            }, async next => {
              const memory = next.dreams.find(item => item.id === dream.id)?.memory;
              if (memory) await confirmRank(next, memory);
            })}><TextField label="Private memory entry" name="memory" maxLength={1500} required />
              <Button type="submit" disabled={disabled}>Save Memory and Cross Off</Button></form>}
          </article>;
        })}
        {action("+ Add Bucket List Dream", "dream")}
        {panel === "dream" && <form className="paper-form" onSubmit={edit(fields => {
          const title = text(fields,"title");
          return title ? { ...data, dreams: [...data.dreams, { id: crypto.randomUUID(), title, steps: [] }] } : null;
        })}><TextField label="Dream" name="title" maxLength={160} required /><Button type="submit" disabled={disabled}>Save Dream</Button></form>}
      </Card>
    </>}
  </>;
}
