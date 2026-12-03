"use client";

import { useId, useRef, useState } from "react";
import { useStore } from "../../store/store";
import { Button, Card } from "../primitives";
import { buildChronicle, partyInvite, periods, type ChroniclePeriod, type PublicHighlights } from "./chronicle";
import { downloadPaperCard, PaperCard } from "./paper-card";
import "./reports.css";

export type { PublicHighlights } from "./chronicle";

export function ChronicleReportsScreen({ publicHighlights, partyInviteUrl }: {
  publicHighlights?: PublicHighlights;
  partyInviteUrl?: string;
} = {}) {
  const engine = useStore((state) => state.engine);
  const [period, setPeriod] = useState<ChroniclePeriod>("Monthly");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const tabGroup = useId();
  const heading = useId();
  const card = useRef<SVGSVGElement>(null);
  const report = engine && buildChronicle(engine, period, new Date(), publicHighlights);
  const invite = partyInvite(partyInviteUrl);

  async function save() {
    if (!card.current || !report || saving) return;
    setSaving(true);
    setNotice("");
    try {
      await downloadPaperCard(card.current, `lifeos-${period.toLowerCase()}-${report.from}.png`);
      setNotice("Paper Card download started.");
    } catch {
      setNotice("Could not download the Paper Card. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function copyInvite() {
    if (!invite) return;
    setNotice("");
    try {
      await navigator.clipboard.writeText(invite);
      setNotice("Party Co-op invite link copied.");
    } catch {
      setNotice("Could not copy the Party Co-op invite link.");
    }
  }

  return (
    <section className="chronicle-screen" aria-labelledby={heading}>
      <header className="chronicle-header">
        <h1 id={heading}>Chronicle</h1>
        <Button className="chronicle-export" onClick={save} disabled={!report || saving}>Export PNG</Button>
      </header>
      <fieldset className="chronicle-periods">
        <legend className="sr-only">Report period</legend>
        {periods.map((option) => (
          <label key={option}>
            <input type="radio" name={tabGroup} checked={period === option} onChange={() => { setPeriod(option); setNotice(""); }} />
            <span>{option}{period === option && <span className="chronicle-check" aria-hidden="true"> &#10003;</span>}</span>
          </label>
        ))}
      </fieldset>
      {report ? <PaperCard report={report} cardRef={card} /> : <Card>Chronicle is unavailable until your profile loads.</Card>}
      <Button className="chronicle-save" onClick={save} disabled={!report || saving}>Save Paper Card (PNG)</Button>
      <Button className="chronicle-invite" onClick={copyInvite} disabled={!invite}>Copy Party Co-op Invite Link</Button>
      {!invite && <p className="chronicle-unavailable">No Party Co-op invite link available.</p>}
      <p className="chronicle-notice" role="status">{notice}</p>
    </section>
  );
}
