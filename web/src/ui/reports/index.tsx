"use client";

import { useId, useRef, useState } from "react";
import { useLang } from "../../config/language";
import { useStore } from "../../store/store";
import { Button, Card } from "../primitives";
import { isApp } from "../../platform";
import { buildChronicle, partyInvite, periods, type ChroniclePeriod, type PublicHighlights } from "./chronicle";
import { downloadPaperCard, PaperCard } from "./paper-card";
import "./reports.css";

export type { PublicHighlights } from "./chronicle";

const text = {
  en: {
    title: "Chronicle", export: "Export PNG", period: "Report period", periods: { Weekly: "Weekly", Monthly: "Monthly", Yearly: "Yearly" },
    unavailable: "Chronicle is unavailable until your profile loads.",
    save: "Save Paper Card (PNG)", copy: "Copy Party Co-op Invite Link", noInvite: "No Party Co-op invite link available.",
    notices: {
      started: "Paper Card download started.", failed: "Could not download the Paper Card. Try again.",
      copied: "Party Co-op invite link copied.", copyFailed: "Could not copy the Party Co-op invite link.",
    },
  },
  vi: {
    title: "Báo cáo", export: "Xuất PNG", period: "Kỳ báo cáo", periods: { Weekly: "Tuần", Monthly: "Tháng", Yearly: "Năm" },
    unavailable: "Báo cáo sẽ hiện khi hồ sơ của bạn tải xong.",
    save: "Lưu Thẻ giấy (PNG)", copy: "Sao chép liên kết mời Co-op", noInvite: "Chưa có liên kết mời Co-op.",
    notices: {
      started: "Đang tải Thẻ giấy xuống.", failed: "Không tải được Thẻ giấy. Hãy thử lại.",
      copied: "Đã sao chép liên kết mời Co-op.", copyFailed: "Không sao chép được liên kết mời Co-op.",
    },
  },
};

export function ChronicleReportsScreen({ publicHighlights, partyInviteUrl }: {
  publicHighlights?: PublicHighlights;
  partyInviteUrl?: string;
} = {}) {
  const lang = useLang();
  const t = text[lang];
  const engine = useStore((state) => state.engine);
  const [period, setPeriod] = useState<ChroniclePeriod>("Monthly");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<keyof typeof text.en.notices>();
  const tabGroup = useId();
  const heading = useId();
  const card = useRef<SVGSVGElement>(null);
  const report = engine && buildChronicle(engine, period, new Date(), lang, publicHighlights);
  const invite = partyInvite(partyInviteUrl);

  async function save() {
    if (!card.current || !report || saving) return;
    setSaving(true);
    setNotice(undefined);
    try {
      await downloadPaperCard(card.current, `lifeos-${period.toLowerCase()}-${report.from}.png`);
      setNotice("started");
    } catch {
      setNotice("failed");
    } finally {
      setSaving(false);
    }
  }

  async function copyInvite() {
    if (!invite) return;
    setNotice(undefined);
    try {
      await navigator.clipboard.writeText(invite);
      setNotice("copied");
    } catch {
      setNotice("copyFailed");
    }
  }

  return (
    <section className="chronicle-screen" aria-labelledby={heading}>
      <header className="chronicle-header">
        <h1 id={heading}>{t.title}</h1>
        <Button className="chronicle-export" onClick={save} disabled={!report || saving}>{t.export}</Button>
      </header>
      <fieldset className="chronicle-periods">
        <legend className="sr-only">{t.period}</legend>
        {periods.map((option) => (
          <label key={option}>
            <input type="radio" name={tabGroup} checked={period === option} onChange={() => { setPeriod(option); setNotice(undefined); }} />
            <span>{t.periods[option]}{period === option && <span className="chronicle-check" aria-hidden="true"> &#10003;</span>}</span>
          </label>
        ))}
      </fieldset>
      {report ? <PaperCard report={report} cardRef={card} /> : <Card>{t.unavailable}</Card>}
      <Button className="chronicle-save" onClick={save} disabled={!report || saving}>{t.save}</Button>
      {!isApp && <Button className="chronicle-invite" onClick={copyInvite} disabled={!invite}>{t.copy}</Button>}
      {!isApp && !invite && <p className="chronicle-unavailable">{t.noInvite}</p>}
      <p className="chronicle-notice" role="status">{notice && t.notices[notice]}</p>
    </section>
  );
}
