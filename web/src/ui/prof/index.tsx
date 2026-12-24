"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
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

const text = {
  en: {
    title: "Skill Portfolio", addSkill: "+ Add Skill",
    shapes: { specialist: "Specialist", tShaped: "T-Shaped", polymath: "Polymath", developing: "Shape developing" },
    weighted: <>Weighted: Top Skill (55%) + Supporting Skills + Breadth Bonus.<br />Specialists and polymaths both thrive.</>,
    weights: ["Depth #1 (55% weight)", "Depth #2 (25% weight)", "Depth #3 (12% weight)"], breadth: "Breadth bonus",
    skillName: "Skill name", skill: "Skill", proofType: "Proof type", artifact: "Artifact", certificate: "Certificate",
    artifactLink: "HTTPS artifact link (optional)", proofLink: "HTTPS proof link", saveSkill: "Save Skill", saveProof: "Save Proof",
    skills: (count?: number) => `Skills (${count === undefined ? "" : `${count} tracked \u00b7 `}no limit)`,
    signIn: <>Skills are kept on the server. <a href="/#account">Sign in</a> to use the portfolio.</>,
    tryAgain: "Try Again", loading: "Loading skills...", noSkills: "No skills yet. Add your first skill to start.",
    logged: (hours: string) => `${hours}h logged`, rusty: (days: number) => `Rusty / ${days}d unpracticed`,
    testReady: "Scenario Test Ready", warmUp: "Practice to Warm Up", practice: "+ Log Practice",
    sources: "Rank-up proof sources", sourceList: "Artifact Link \u00b7 Certificate \u00b7 Scenario Test \u00b7 Witness",
    takeTest: "Take Scenario Test", addProof: "+ Upload Proof / Cert",
    errors: {
      load: "Could not load the portfolio.", link: "Enter a valid HTTPS proof link.",
      name: "Enter a shorter skill name (120 UTF-8 bytes maximum).", save: "Could not save. Refresh the portfolio before trying again.",
    },
  },
  vi: {
    title: "Hồ sơ kỹ năng", addSkill: "+ Thêm kỹ năng",
    shapes: { specialist: "Chuyên gia", tShaped: "Hình chữ T", polymath: "Đa tài", developing: "Đang định hình" },
    weighted: <>Tính theo trọng số: kỹ năng mạnh nhất (55%) + kỹ năng bổ trợ + thưởng bề rộng.<br />Chuyên sâu hay đa tài đều phát triển được.</>,
    weights: ["Chiều sâu #1 (trọng số 55%)", "Chiều sâu #2 (trọng số 25%)", "Chiều sâu #3 (trọng số 12%)"], breadth: "Thưởng bề rộng",
    skillName: "Tên kỹ năng", skill: "Kỹ năng", proofType: "Loại bằng chứng", artifact: "Sản phẩm", certificate: "Chứng chỉ",
    artifactLink: "Liên kết sản phẩm HTTPS (tùy chọn)", proofLink: "Liên kết bằng chứng HTTPS", saveSkill: "Lưu kỹ năng", saveProof: "Lưu bằng chứng",
    skills: (count?: number) => `Kỹ năng (${count === undefined ? "" : `${count} đang theo dõi \u00b7 `}không giới hạn)`,
    signIn: <>Kỹ năng được lưu trên máy chủ. <a href="/#account">Đăng nhập</a> để dùng hồ sơ.</>,
    tryAgain: "Thử lại", loading: "Đang tải kỹ năng...", noSkills: "Chưa có kỹ năng nào. Hãy thêm kỹ năng đầu tiên để bắt đầu.",
    logged: (hours: string) => `đã luyện ${hours} giờ`, rusty: (days: number) => `Đang gỉ / ${days} ngày chưa luyện`,
    testReady: "Sẵn sàng thi tình huống", warmUp: "Luyện lại cho nóng máy", practice: "+ Ghi buổi luyện",
    sources: "Nguồn bằng chứng Rank-Up", sourceList: "Liên kết sản phẩm \u00b7 Chứng chỉ \u00b7 Thi tình huống \u00b7 Người làm chứng",
    takeTest: "Thi tình huống", addProof: "+ Nộp bằng chứng",
    errors: {
      load: "Không tải được hồ sơ.", link: "Hãy nhập một liên kết bằng chứng HTTPS hợp lệ.",
      name: "Hãy nhập tên kỹ năng ngắn hơn (tối đa 120 byte UTF-8).", save: "Chưa lưu được. Hãy tải lại hồ sơ trước khi thử lại.",
    },
  },
};

export function PortfolioScreen({ onScenarioTest, onPractice, onAddProof }: {
  onScenarioTest?: (skillId?: string) => void; onPractice?: (skillId: string) => void;
  onAddProof?: (proof: { skillId: string; kind: "artifact" | "certificate"; href: string }) => Promise<void>;
}) {
  const lang = useLang();
  const t = text[lang];
  const prof = useStore(state => state.engine?.profile.stats.PROF);
  const signedIn = useSync(state => state.link?.signedIn === true);
  const [skills, setSkills] = useState<Skill[]>();
  const [panel, setPanel] = useState<"skill" | "proof" | null>(null);
  const [error, setError] = useState<keyof typeof text.en.errors>();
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
      } catch { if (!controller.signal.aborted) setError("load"); }
    })();
    return () => controller.abort();
  }, [loadAttempt, signedIn]);

  const sorted = (skills ?? []).toSorted((a, b) => b.mastery - a.mastery);
  const masteries = sorted.map(skill => skill.mastery);
  const [top = 0, next = 0] = masteries;
  const shape = top - next >= 2.5 ? "specialist" : top >= 3 && sorted.length >= 3 ? "tShaped" : sorted.length >= 4 ? "polymath" : "developing";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!skills || saving) return;
    const fields = new FormData(event.currentTarget);
    const rawLink = String(fields.get("link") ?? "").trim();
    const link = httpsLink(rawLink);
    const name = String(fields.get("name") ?? "").trim();
    if ((rawLink && !link) || (panel === "proof" && !link)) return setError("link");
    if (panel === "skill" && (!name || new TextEncoder().encode(name).length > 120)) return setError("name");
    setError(undefined);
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
    } catch { setError("save"); }
    finally { setSaving(false); }
  }
  function toggle(nextPanel: "skill" | "proof") { setError(undefined); setPanel(panel === nextPanel ? null : nextPanel); }

  return <section className="paper-screen paper-prof" aria-label={t.title}>
    <header className="paper-header"><h1>{t.title}</h1>
      <Button disabled={!skills || saving} aria-expanded={panel === "skill"} onClick={() => toggle("skill")}>{t.addSkill}</Button>
    </header>
    <Card className="paper-flow paper-prof-summary">
      <div className="paper-row"><p className="paper-badge indigo">{t.shapes[shape]}</p>
        <StatValue>PROF {(prof?.value ?? (skills ? computeProf(masteries) : null))?.toFixed(1) ?? "-"}</StatValue></div>
      <p className="paper-meta">{t.weighted}</p>
    </Card>
    {panel && <Card><form key={panel} className="paper-form" onSubmit={event => void submit(event)}>
      {panel === "skill" ? <TextField label={t.skillName} name="name" maxLength={120} required /> : <>
        <label>{t.skill}<select className="ui-input" name="skill" required>{sorted.map(skill => <option key={skill.id} value={skill.id}>{skill.name}</option>)}</select></label>
        <label>{t.proofType}<select className="ui-input" name="kind"><option value="artifact">{t.artifact}</option><option value="certificate">{t.certificate}</option></select></label>
      </>}
      <TextField label={panel === "skill" ? t.artifactLink : t.proofLink} name="link" type="url" maxLength={2048} required={panel === "proof"} />
      <Button type="submit" disabled={saving}>{panel === "skill" ? t.saveSkill : t.saveProof}</Button>
    </form></Card>}
    <div className="paper-flow paper-prof-skills">
      <h2 className="paper-kicker">{t.skills(skills?.length)}</h2>
      <Card className="paper-list">
        {!signedIn && <p>{t.signIn}</p>}
        {error && <p role="alert">{t.errors[error]}</p>}
        {signedIn && !skills && (error ? <Button onClick={() => { setError(undefined); reload(attempt => attempt + 1); }}>{t.tryAgain}</Button> : <p role="status">{t.loading}</p>)}
        {skills && sorted.length === 0 && <p>{t.noSkills}</p>}
        {sorted.map((skill, i) => {
          const days = inactiveDays(skill.lastPracticedAt);
          const rusty = days >= 7;
          return <article key={skill.id} className={rusty ? "paper-item paper-cooling" : "paper-item"}>
            <div className="paper-row"><h3>{skill.name}</h3><StatValue>Lv. {skill.mastery.toFixed(1)}</StatValue></div>
            <p className="paper-meta">{t.weights[i] ?? t.breadth} &middot; {t.logged((Math.round(skill.practiceMinutes / 60 * 10) / 10).toLocaleString(lang))}</p>
            {rusty && <p className="paper-badge ochre">{t.rusty(days)}</p>}
            <div className="paper-actions">
              {onScenarioTest && i === 0 && prof?.rankLocked && <Button className="indigo" onClick={() => onScenarioTest(skill.id)}>{t.testReady}</Button>}
              {onPractice && <Button className="paper-secondary" onClick={() => onPractice(skill.id)}>{rusty ? t.warmUp : t.practice}</Button>}
              {[...skill.artifactUrls.map(href => ({ href, kind: "artifact" as const })), ...skill.certificateIds.map(href => ({ href, kind: "certificate" as const }))].map(({ href, kind }, index) => {
                const link = httpsLink(href);
                return link ? <ButtonLink key={index} className="paper-secondary" href={link.href} target="_blank" rel="noopener noreferrer">{t[kind]}: {link.hostname}</ButtonLink>
                  : kind === "certificate" ? <span key={index} className="paper-meta">{t.certificate}: {href}</span> : null;
              })}
            </div>
          </article>;
        })}
      </Card>
    </div>
    <Card className="paper-flow paper-note">
      <h2 className="paper-kicker">{t.sources}</h2>
      <p className="paper-meta">{t.sourceList}</p>
      <div className="paper-actions">
        <Button disabled={!onScenarioTest || !sorted.length} onClick={() => onScenarioTest?.(sorted[0]?.id)}>{t.takeTest}</Button>
        <Button className="paper-secondary" disabled={!onAddProof || !sorted.length || saving} aria-expanded={panel === "proof"}
          onClick={() => toggle("proof")}>{t.addProof}</Button>
      </div>
    </Card>
  </section>;
}
