"use client";

import { useEffect, useState, type FormEvent } from "react";
import { computeProf } from "../../core-engine";
import { useStore } from "../../store/store";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card, StatValue, TextField } from "../primitives";
import { httpsLink, inactiveDays } from "../vault/links";
import "../vault/screens.css";

type Skill = { id: string; name: string; mastery: number; practiceMinutes: number; lastPracticedAt: string;
  artifactUrls: string[]; certificateIds: string[] };
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");
function isSkill(value: unknown): value is Skill {
  if (!value || typeof value !== "object") return false;
  const skill = value as Partial<Skill>;
  return typeof skill.id === "string" && typeof skill.name === "string" && typeof skill.mastery === "number"
    && skill.mastery >= 0 && skill.mastery <= 10 && typeof skill.practiceMinutes === "number" && Number.isFinite(skill.practiceMinutes)
    && typeof skill.lastPracticedAt === "string" && Number.isFinite(Date.parse(skill.lastPracticedAt))
    && isStrings(skill.artifactUrls) && isStrings(skill.certificateIds);
}
const endpoint = "/api/v1/skills";
const weights = ["Depth #1 (55% weight)", "Depth #2 (25% weight)", "Depth #3 (12% weight)"];

export function PortfolioScreen({ onScenarioTest, onPractice, onAddProof }: {
  onScenarioTest?: (skillId?: string) => void; onPractice?: (skillId: string) => void;
  onAddProof?: (proof: { skillId: string; kind: "artifact" | "certificate"; href: string }) => Promise<void>;
}) {
  const prof = useStore(state => state.engine?.profile.stats.PROF);
  const signedIn = useSync(state => state.link?.signedIn === true);
  const [skills, setSkills] = useState<Skill[]>();
  const [panel, setPanel] = useState<"skill" | "proof" | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadAttempt, reload] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Load failed");
        const result: unknown = await response.json();
        if (!Array.isArray(result) || !result.every(isSkill)) throw new Error("Invalid skills");
        if (!controller.signal.aborted) setSkills(result);
      } catch { if (!controller.signal.aborted) setError("Could not load the portfolio."); }
    })();
    return () => controller.abort();
  }, [loadAttempt, signedIn]);

  const sorted = (skills ?? []).toSorted((a, b) => b.mastery - a.mastery);
  const masteries = sorted.map(skill => skill.mastery);
  const [top = 0, next = 0] = masteries;
  const shape = top - next >= 2.5 ? "Specialist" : top >= 3 && sorted.length >= 3 ? "T-Shaped" : sorted.length >= 4 ? "Polymath" : "Shape developing";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!skills || saving) return;
    const fields = new FormData(event.currentTarget);
    const rawLink = String(fields.get("link") ?? "").trim();
    const link = httpsLink(rawLink);
    const name = String(fields.get("name") ?? "").trim();
    if ((rawLink && !link) || (panel === "proof" && !link)) return setError("Enter a valid HTTPS proof link.");
    if (panel === "skill" && (!name || new TextEncoder().encode(name).length > 120)) return setError("Enter a shorter skill name (120 UTF-8 bytes maximum).");
    setError("");
    setSaving(true);
    try {
      if (panel === "proof" && onAddProof && link) {
        const skillId = String(fields.get("skill"));
        if (!skills.some(skill => skill.id === skillId)) throw new Error("Unknown skill");
        await onAddProof({ skillId, href: link.href, kind: fields.get("kind") === "certificate" ? "certificate" : "artifact" });
        reload(attempt => attempt + 1);
      } else if (panel === "skill") {
        const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, artifactUrls: link ? [link.href] : [] }) });
        if (!response.ok) throw new Error("Save failed");
        const skill: unknown = await response.json();
        if (!isSkill(skill)) throw new Error("Invalid skill");
        setSkills(current => [...(current ?? []), skill]);
      }
      setPanel(null);
    } catch { setError("Could not save. Refresh the portfolio before trying again."); }
    finally { setSaving(false); }
  }
  function toggle(nextPanel: "skill" | "proof") { setError(""); setPanel(panel === nextPanel ? null : nextPanel); }

  return <section className="paper-screen paper-prof" aria-label="Skill Portfolio">
    <header className="paper-header"><h1>Skill Portfolio</h1>
      <Button disabled={!skills || saving} aria-expanded={panel === "skill"} onClick={() => toggle("skill")}>+ Add Skill</Button>
    </header>
    <Card className="paper-flow paper-prof-summary">
      <div className="paper-row"><p className="paper-badge indigo">{shape}</p>
        <StatValue>PROF {(prof?.value ?? (skills ? computeProf(masteries) : null))?.toFixed(1) ?? "-"}</StatValue></div>
      <p className="paper-meta">Weighted: Top Skill (55%) + Supporting Skills + Breadth Bonus.<br />Specialists and polymaths both thrive.</p>
    </Card>
    {panel && <Card><form key={panel} className="paper-form" onSubmit={event => void submit(event)}>
      {panel === "skill" ? <TextField label="Skill name" name="name" maxLength={120} required /> : <>
        <label>Skill<select className="ui-input" name="skill" required>{sorted.map(skill => <option key={skill.id} value={skill.id}>{skill.name}</option>)}</select></label>
        <label>Proof type<select className="ui-input" name="kind"><option value="artifact">Artifact</option><option value="certificate">Certificate</option></select></label>
      </>}
      <TextField label={panel === "skill" ? "HTTPS artifact link (optional)" : "HTTPS proof link"} name="link" type="url" maxLength={2048} required={panel === "proof"} />
      <Button type="submit" disabled={saving}>{panel === "skill" ? "Save Skill" : "Save Proof"}</Button>
    </form></Card>}
    <div className="paper-flow paper-prof-skills">
      <h2 className="paper-kicker">Skills ({skills ? `${skills.length} tracked · ` : ""}no limit)</h2>
      <Card className="paper-list">
        {!signedIn && <p>Skills are kept on the server. <a href="/#account">Sign in</a> to use the portfolio.</p>}
        {error && <p role="alert">{error}</p>}
        {signedIn && !skills && (error ? <Button onClick={() => { setError(""); reload(attempt => attempt + 1); }}>Try Again</Button> : <p role="status">Loading skills...</p>)}
        {skills && sorted.length === 0 && <p>No skills yet. Add your first skill to start.</p>}
        {sorted.map((skill, i) => {
          const days = inactiveDays(skill.lastPracticedAt);
          const rusty = days >= 7;
          return <article key={skill.id} className={rusty ? "paper-item paper-cooling" : "paper-item"}>
            <div className="paper-row"><h3>{skill.name}</h3><StatValue>Lv. {skill.mastery.toFixed(1)}</StatValue></div>
            <p className="paper-meta">{weights[i] ?? "Breadth bonus"} &middot; {Math.round(skill.practiceMinutes / 60 * 10) / 10}h logged</p>
            {rusty && <p className="paper-badge ochre">Rusty / {days}d unpracticed</p>}
            <div className="paper-actions">
              {onScenarioTest && i === 0 && prof?.rankLocked && <Button className="indigo" onClick={() => onScenarioTest(skill.id)}>Scenario Test Ready</Button>}
              {onPractice && <Button className="paper-secondary" onClick={() => onPractice(skill.id)}>{rusty ? "Practice to Warm Up" : "+ Log Practice"}</Button>}
              {[...skill.artifactUrls.map(href => ({ href, label: "Artifact" })), ...skill.certificateIds.map(href => ({ href, label: "Certificate" }))].map(({ href, label }, index) => {
                const link = httpsLink(href);
                return link ? <ButtonLink key={index} className="paper-secondary" href={link.href} target="_blank" rel="noopener noreferrer">{label}: {link.hostname}</ButtonLink>
                  : label === "Certificate" ? <span key={index} className="paper-meta">Certificate: {href}</span> : null;
              })}
            </div>
          </article>;
        })}
      </Card>
    </div>
    <Card className="paper-flow paper-note">
      <h2 className="paper-kicker">Rank-up proof sources</h2>
      <p className="paper-meta">Artifact Link &middot; Certificate &middot; Scenario Test &middot; Witness</p>
      <div className="paper-actions">
        <Button disabled={!onScenarioTest || !sorted.length} onClick={() => onScenarioTest?.(sorted[0]?.id)}>Take Scenario Test</Button>
        <Button className="paper-secondary" disabled={!onAddProof || !sorted.length || saving} aria-expanded={panel === "proof"}
          onClick={() => toggle("proof")}>+ Upload Proof / Cert</Button>
      </div>
    </Card>
  </section>;
}
