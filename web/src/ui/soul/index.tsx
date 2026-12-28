"use client";

import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import {
  BUCKET_STARTER_PACK,
  draftPrinciplesFromValues,
  evaluateSoulCheckIn,
  formatWoopPlan,
  VALUE_CARDS,
  WOOP_TEMPLATES,
  type BucketStarterItem,
  type SoulCheckInResult,
} from "../../core-engine/soul-guide";
import type { LangText } from "../../core-engine/text";
import { useStore } from "../../store/store";
import { Button, ButtonLink, Card, StatValue, TextField } from "../primitives";
import { OctagonMirror } from "../status/OctagonStage";
import { VaultGate, useVault, useVaultDocument } from "../vault";

type Completion = { clientEventId: string; occurredAt: string };
type Dream = { id: string; title: string; steps: string[]; memory?: Completion & { text: string; rankPassed?: boolean } };
type Goal = {
  id: string;
  title: string;
  progress: number;
  outcome?: string;
  obstacle?: string;
  ifThenPlan?: string;
};
type SoulCheckInRecord = { day: string; alignmentPct: number; reflection: string; xpAwarded: number };
type Chronicle = {
  identity: string;
  avatar: string;
  values?: string[];
  antiVision?: string;
  principles: string[];
  goals: Goal[];
  dreams: Dream[];
  checkIns?: SoulCheckInRecord[];
};

const blank: Chronicle = { identity: "", avatar: "", values: [], principles: [], goals: [], dreams: [], checkIns: [] };
const text = {
  en: {
    screen: "SOUL Chronicle", mirror: "Your shape right now", journey: "Look back on your journey", vaultOff: "Vault Off", lock: "Lock Vault", locked: "Vault Locked",
    opening: "Opening chronicle...", yourIdentity: "Your identity",
    avatar: "Avatar \u2192", nameAndTitle: "Display name and title", initials: "Avatar initials", saveIdentity: "Save Identity",
    compass: "Values Compass \u00b7 ACT & Schwartz", closeCompass: "Close guide", openCompass: "Open Compass \u2192",
    compassHint: <>Choose the <strong>3–5 core values</strong> that make your life feel worth living. The app then suggests questions to reflect on and drafts your principles, based on ACT psychology.</>,
    pickValues: "Choose 3 to 5 core values", draft: (count: number) => `Draft Principles (${count}/5) & Save`,
    wayOfLife: "Way of Life (my principles)", edit: "Edit", noPrinciples: "Choose 3–5 values in the compass above, or write 3 principles of your own.",
    principle: "Principle", savePrinciples: "Save Principles",
    goals: "Life Goals \u00b7 WOOP", addGoal: "+ Add Goal", noGoals: "No goals yet. Use the WOOP frame (If–Then) so you do not give up halfway.",
    progressOf: (title: string) => `${title} progress`, outcome: "Outcome", update: "Update Progress", progress: "Progress (%)", saveProgress: "Save Progress",
    templates: "WOOP goal templates", wish: "Goal (Wish)", bestOutcome: "Best result (Outcome)", obstacle: "Inner obstacle (Obstacle)", ifThen: "If–Then plan (Plan)", saveGoal: "Save WOOP Goal",
    bucket: "Bucket List (rank-up = cross off a dream)", hideIdeas: "Hide ideas", ideas: "Starter ideas (<5 min)",
    firstStep: "5-minute step", added: "Added", choose: "+ Choose", noDreams: "No Bucket List dreams yet. Choose a starter idea above or add your own.",
    addStep: "+ Step", crossOff: "Cross Off", memorySaved: "Memory saved", passed: "Passed SOUL Rank-Up!", confirmRank: "Confirm Rank-Up",
    step: "Step", saveStep: "Save Step", memory: "Private memory entry", saveMemory: "Save Memory and Cross Off",
    addDream: "+ Add Bucket List Dream", dream: "Dream", saveDream: "Save Dream",
    checkIn: "Weekly Compass Check-in \u00b7 SDT Alignment",
    checkInHint: "Measures how well your actions fit your core values. SOUL-XP is given at most once a day, so the reward does not replace your own reasons.",
    autonomy: "Free choice (Autonomy)", vitality: "Meaning & energy (Vitality)", smallStep: "Small step taken today",
    question: "What today felt true to the person you want to become?",
    reflection: "Write at least one specific sentence (what you did, why it mattered, the next step)...",
    alignment: "Alignment", saveCheckIn: "Save Compass Check-in", history: (count: number) => `Check-in history (${count})`,
  },
  vi: {
    screen: "Nhật ký SOUL", mirror: "Hình dáng của bạn lúc này", journey: "Xem lại hành trình", vaultOff: "Kho đang tắt", lock: "Khóa kho", locked: "Kho đang khóa",
    opening: "Đang mở nhật ký...", yourIdentity: "Danh tính của bạn",
    avatar: "Avatar \u2192", nameAndTitle: "Tên hiển thị và danh xưng", initials: "Chữ viết tắt cho avatar", saveIdentity: "Lưu danh tính",
    compass: "La bàn Giá trị \u00b7 ACT & Schwartz", closeCompass: "Đóng hướng dẫn", openCompass: "Mở La bàn \u2192",
    compassHint: <>Chọn <strong>3–5 giá trị cốt lõi</strong> khiến cuộc đời bạn thấy đáng sống. App sẽ gợi ý câu hỏi soi chiếu và viết nháp Nguyên tắc sống theo tâm lý học ACT.</>,
    pickValues: "Chọn 3 đến 5 giá trị cốt lõi", draft: (count: number) => `Tạo nháp Nguyên tắc (${count}/5) & Lưu`,
    wayOfLife: "Nguyên tắc sống của tôi", edit: "Sửa", noPrinciples: "Chọn 3–5 giá trị ở La bàn phía trên hoặc tự viết 3 nguyên tắc sống của riêng bạn.",
    principle: "Nguyên tắc", savePrinciples: "Lưu nguyên tắc",
    goals: "Mục tiêu cuộc đời \u00b7 WOOP", addGoal: "+ Thêm mục tiêu", noGoals: "Chưa có mục tiêu nào. Hãy dùng khung WOOP (Nếu–Thì) để chống bỏ cuộc giữa chừng.",
    progressOf: (title: string) => `Tiến độ: ${title}`, outcome: "Đích đến", update: "Cập nhật tiến độ", progress: "Tiến độ (%)", saveProgress: "Lưu tiến độ",
    templates: "Mẫu mục tiêu WOOP", wish: "Mục tiêu (Wish)", bestOutcome: "Kết quả đẹp nhất (Outcome)", obstacle: "Rào cản nội tâm (Obstacle)", ifThen: "Kế hoạch Nếu–Thì (Plan)", saveGoal: "Lưu mục tiêu WOOP",
    bucket: "Bucket List (Rank-Up = hoàn thành một ước mơ)", hideIdeas: "Ẩn gợi ý", ideas: "Gợi ý mẫu (<5 phút)",
    firstStep: "Bước 5 phút", added: "Đã thêm", choose: "+ Chọn", noDreams: "Chưa có ước mơ Bucket List nào. Chọn 1 gợi ý mẫu ở trên hoặc tự thêm.",
    addStep: "+ Bước", crossOff: "Đánh dấu hoàn thành", memorySaved: "Đã lưu kỷ niệm", passed: "Đã qua Rank-Up SOUL!", confirmRank: "Xác nhận Rank-Up",
    step: "Bước", saveStep: "Lưu bước", memory: "Kỷ niệm riêng tư", saveMemory: "Lưu kỷ niệm và hoàn thành",
    addDream: "+ Thêm ước mơ vào Bucket List", dream: "Ước mơ", saveDream: "Lưu ước mơ",
    checkIn: "Check-in La bàn tuần \u00b7 Đồng bộ SDT",
    checkInHint: "Đo mức độ đồng bộ giữa hành động và giá trị cốt lõi. SOUL-XP chỉ thưởng tối đa 1 lần mỗi ngày để bảo vệ động lực nội tại.",
    autonomy: "Tự chủ trong lựa chọn (Autonomy)", vitality: "Ý nghĩa & Sức sống (Vitality)", smallStep: "Bước hành động nhỏ hôm nay",
    question: "Điều nào hôm nay khiến bạn thấy đúng với con người mình muốn trở thành?",
    reflection: "Viết ít nhất 1 câu cụ thể (đã làm gì, vì sao ý nghĩa, bước tiếp theo)...",
    alignment: "Đồng bộ", saveCheckIn: "Lưu Check-in La bàn", history: (count: number) => `Lịch sử soi chiếu (${count})`,
  },
};

type Props = { onBucketCrossed?: (completion: Completion) => Promise<{ rankPassed: boolean }> };

export function SoulScreen(props: Props) {
  const t = text[useLang()];
  const vault = useVault();
  const stats = useStore((state) => state.engine?.profile.stats);
  const disabled = vault?.disabled === true;
  const open = Boolean(vault && !vault.recoveryPhrase && (disabled || vault.unlocked));
  return (
    <section className="paper-screen paper-soul" aria-label={t.screen}>
      <header className="paper-header">
        <h1>SOUL</h1>
        {disabled ? (
          <ButtonLink href="#settings" className="paper-secondary">
            {t.vaultOff}
          </ButtonLink>
        ) : open ? (
          <Button className="indigo" onClick={vault?.lock}>
            {t.lock}
          </Button>
        ) : (
          <span className="paper-badge indigo">{t.locked}</span>
        )}
      </header>
      {/* Outside the gate: the shape comes from the stats, not from anything the vault keeps. */}
      <Card className="paper-flow">
        <h2 className="paper-kicker">{t.mirror}</h2>
        {stats && <OctagonMirror stats={stats} label={t.mirror} />}
        <ButtonLink href="#reports" className="paper-secondary">{t.journey} &rarr;</ButtonLink>
      </Card>
      <VaultGate embedded>
        <ChronicleScreen {...props} />
      </VaultGate>
    </section>
  );
}

function ChronicleScreen({ onBucketCrossed }: Props) {
  const lang = useLang();
  const t = text[lang];
  const soul = useStore((state) => state.engine?.profile.stats.SOUL);
  const dispatch = useStore((state) => state.dispatch);
  const hasEngine = useStore((state) => Boolean(state.engine));
  const { data, error, save, saving } = useVaultDocument("soul_chronicle", blank);

  const [panel, setPanel] = useState("");
  const [message, setMessage] = useState<LangText>();
  const [proving, setProving] = useState(false);
  const [pickedValues, setPickedValues] = useState<string[] | null>(null);
  const [goalDraft, setGoalDraft] = useState({ title: "", outcome: "", obstacle: "", ifThenPlan: "" });
  const [showStarters, setShowStarters] = useState(false);
  const [checkInScores, setCheckInScores] = useState({ autonomy: 4, vitality: 4, progressStep: 4 });
  const [checkInNote, setCheckInNote] = useState("");
  const [checkInOutcome, setCheckInOutcome] = useState<SoulCheckInResult | null>(null);

  const toggle = (panelId: string) => {
    setMessage(undefined);
    setPanel(panel === panelId ? "" : panelId);
  };
  const disabled = saving || proving;
  const action = (label: string, panelId: string) => (
    <Button
      className="paper-secondary"
      disabled={disabled}
      aria-expanded={panel === panelId}
      onClick={() => toggle(panelId)}
    >
      {label}
    </Button>
  );

  function edit(update: (fields: FormData) => Chronicle | null, afterSave?: (next: Chronicle) => Promise<void>) {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setMessage(undefined);
      if (disabled) return;
      const next = update(new FormData(event.currentTarget));
      if (next && (await save(next))) {
        setPanel("");
        await afterSave?.(next);
      }
    };
  }
  const field = (fields: FormData, name: string) => String(fields.get(name) ?? "").trim();

  async function confirmRank(next: Chronicle, memory: NonNullable<Dream["memory"]>) {
    if (!onBucketCrossed) return;
    setProving(true);
    try {
      const { clientEventId, occurredAt } = memory;
      const result = await onBucketCrossed({ clientEventId, occurredAt });
      await save({
        ...next,
        dreams: next.dreams.map((item) =>
          item.memory?.clientEventId === clientEventId
            ? { ...item, memory: { ...memory, rankPassed: result.rankPassed } }
            : item,
        ),
      });
    } catch {
      setMessage({
        en: "Memory saved. Rank-up confirmation failed; try again.",
        vi: "Đã lưu kỷ niệm nhưng chưa xác nhận được Rank-Up. Hãy thử lại.",
      });
    } finally {
      setProving(false);
    }
  }

  const activeValues = pickedValues ?? data?.values ?? [];
  const compassOpen = panel === "compass" || (panel === "" && data?.principles.length === 0 && !data.values?.length);

  function toggleValueCard(id: string) {
    if (!data) return;
    const base = pickedValues ?? data.values ?? [];
    const exists = base.includes(id);
    if (!exists && base.length >= 5) {
      setMessage({
        en: "Choose at most 5 core values, so your compass stays clear.",
        vi: "Chọn tối đa 5 giá trị cốt lõi để la bàn không bị dàn trải.",
      });
      return;
    }
    setMessage(undefined);
    setPickedValues(exists ? base.filter((v) => v !== id) : [...base, id]);
  }

  async function applyCompassDraft() {
    if (!data || disabled) return;
    const selected = activeValues;
    if (selected.length < 3) {
      setMessage({ en: "Choose at least 3 core values (ACT Values).", vi: "Hãy chọn ít nhất 3 giá trị cốt lõi (ACT Values)." });
      return;
    }
    const drafted = draftPrinciplesFromValues(selected, lang);
    const ok = await save({ ...data, values: selected, principles: drafted });
    if (ok) {
      setPickedValues(null);
      setPanel("");
      setMessage({
        en: "Your principles are drafted from your core values. You can edit them at any time.",
        vi: "Đã tạo bộ Nguyên tắc sống từ giá trị cốt lõi của bạn (có thể chỉnh sửa lại bất cứ lúc nào).",
      });
    }
  }

  async function submitWoopGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || disabled) return;
    const title = goalDraft.title.trim();
    if (!title) return;
    const nextGoal: Goal = {
      id: crypto.randomUUID(),
      title,
      progress: 0,
      outcome: goalDraft.outcome.trim() || undefined,
      obstacle: goalDraft.obstacle.trim() || undefined,
      ifThenPlan: goalDraft.ifThenPlan.trim() || undefined,
    };
    if (await save({ ...data, goals: [...data.goals, nextGoal] })) {
      setGoalDraft({ title: "", outcome: "", obstacle: "", ifThenPlan: "" });
      setPanel("");
    }
  }

  /** A chosen idea is saved as the player's own text, in the language of that moment. */
  const hasStarter = (item: BucketStarterItem) => data?.dreams.some((d) => Object.values(item.title).includes(d.title)) ?? false;

  async function adoptStarterDream(item: BucketStarterItem) {
    if (!data || disabled || hasStarter(item)) return;
    const nextDream: Dream = {
      id: crypto.randomUUID(),
      title: item.title[lang],
      steps: [item.firstStep[lang]],
    };
    if (await save({ ...data, dreams: [...data.dreams, nextDream] })) {
      setMessage({
        en: `Added "${item.title.en}" with a small step under 5 minutes (Fogg B=MAP).`,
        vi: `Đã thêm "${item.title.vi}" kèm bước nhỏ dưới 5 phút (Fogg B=MAP).`,
      });
    }
  }

  async function submitSoulCheckIn() {
    if (!data || disabled) return;
    setMessage(undefined);
    const today = new Date().toISOString().slice(0, 10);
    const alreadyToday = (data.checkIns ?? []).some((c) => c.day === today);
    const evalRes = evaluateSoulCheckIn({
      autonomy: checkInScores.autonomy,
      vitality: checkInScores.vitality,
      progressStep: checkInScores.progressStep,
      reflection: checkInNote,
      statValue: soul?.value ?? 1,
    });
    setCheckInOutcome(evalRes);
    if (!evalRes.passed) return;

    const xpToGrant = alreadyToday ? 0 : evalRes.xpAwarded;
    const record: SoulCheckInRecord = {
      day: today,
      alignmentPct: evalRes.alignmentPct,
      reflection: checkInNote.trim(),
      xpAwarded: xpToGrant,
    };
    const nextCheckIns = [...(data.checkIns ?? []).filter((c) => c.day !== today), record];
    if (await save({ ...data, checkIns: nextCheckIns })) {
      setCheckInNote("");
      if (xpToGrant > 0 && hasEngine) {
        try {
          await dispatch({
            clientEventId: crypto.randomUUID(),
            occurredAt: new Date().toISOString(),
            kind: "soul_step_meta",
            score: evalRes.rubric.score,
          });
        } catch {
          // keep saved record even if dispatch fails in isolated view
        }
      }
      setMessage(
        alreadyToday
          ? {
            en: `Today\u2019s check-in is updated (${evalRes.alignmentPct}%). You already got today\u2019s reward.`,
            vi: `Đã cập nhật soi chiếu hôm nay (${evalRes.alignmentPct}%). Phần thưởng hôm nay bạn đã nhận rồi.`,
          }
          : evalRes.feedback,
      );
    }
  }

  const chosenValueCards = VALUE_CARDS.filter((c) => activeValues.includes(c.id));

  return (
    <>
      {(error || message) && <p role="alert">{(error ?? message)?.[lang]}</p>}
      {!data ? (
        !error && <p role="status">{t.opening}</p>
      ) : (
        <>
          <Card className="paper-identity">
            <span className="paper-avatar" aria-hidden="true">
              {data.avatar || data.identity.slice(0, 1).toUpperCase() || "?"}
            </span>
            <div>
              <h2 className="paper-name">{data.identity || t.yourIdentity}</h2>
            </div>
            {action(t.avatar, "identity")}
            {panel === "identity" && (
              <form
                className="paper-form"
                onSubmit={edit((fields) => ({
                  ...data,
                  identity: field(fields, "identity"),
                  avatar: field(fields, "avatar"),
                }))}
              >
                <TextField label={t.nameAndTitle} name="identity" defaultValue={data.identity} maxLength={120} required />
                <TextField label={t.initials} name="avatar" defaultValue={data.avatar} maxLength={3} />
                <Button type="submit" disabled={disabled}>
                  {t.saveIdentity}
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow soul-compass-card">
            <div className="paper-row">
              <div>
                <h2 className="paper-kicker">{t.compass}</h2>
                {activeValues.length > 0 && !compassOpen && (
                  <p className="paper-meta">
                    {VALUE_CARDS.filter((c) => activeValues.includes(c.id))
                      .map((c) => c.label[lang])
                      .join(" · ")}
                  </p>
                )}
              </div>
              <Button
                className="paper-secondary"
                disabled={disabled}
                aria-expanded={compassOpen}
                onClick={() => setPanel(compassOpen ? "closed-compass" : "compass")}
              >
                {compassOpen ? t.closeCompass : t.openCompass}
              </Button>
            </div>

            {compassOpen && (
              <div className="soul-compass-body">
                <p className="paper-meta">{t.compassHint}</p>
                <div className="soul-value-grid" role="group" aria-label={t.pickValues}>
                  {VALUE_CARDS.map((card) => {
                    const selected = activeValues.includes(card.id);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        className="soul-value-pill"
                        aria-pressed={selected}
                        onClick={() => toggleValueCard(card.id)}
                      >
                        {card.label[lang]}
                      </button>
                    );
                  })}
                </div>
                {chosenValueCards.length > 0 && (
                  <ul className="soul-socratic-list">
                    {chosenValueCards.slice(0, 3).map((card) => (
                      <li key={card.id}>
                        <strong>{card.label[lang]}:</strong> {card.question[lang]}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="paper-actions">
                  <Button type="button" disabled={disabled || activeValues.length < 3} onClick={() => void applyCompassDraft()}>
                    {t.draft(activeValues.length)}
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="paper-flow">
            <div className="paper-row">
              <h2 className="paper-kicker">{t.wayOfLife}</h2>
              {action(t.edit, "principles")}
            </div>
            {data.principles.length > 0 ? (
              <ol className="paper-principles">
                {data.principles.map((principle, i) => (
                  <li key={i}>{principle}</li>
                ))}
              </ol>
            ) : (
              <p>{t.noPrinciples}</p>
            )}
            {panel === "principles" && (
              <form
                className="paper-form"
                onSubmit={edit((fields) => {
                  const principles = fields
                    .getAll("principle")
                    .map((value) => String(value).trim())
                    .filter(Boolean);
                  if (principles.length < 3) {
                    setMessage({ en: "Enter at least three principles.", vi: "Hãy nhập ít nhất ba nguyên tắc." });
                    return null;
                  }
                  return { ...data, principles };
                })}
              >
                {Array.from({ length: 5 }, (_, i) => (
                  <TextField
                    key={i}
                    label={`${t.principle} ${i + 1}`}
                    name="principle"
                    maxLength={250}
                    defaultValue={data.principles[i]}
                    required={i < 3}
                  />
                ))}
                <Button type="submit" disabled={disabled}>
                  {t.savePrinciples}
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow">
            <div className="paper-row">
              <h2 className="paper-kicker">{t.goals}</h2>
              {action(t.addGoal, "goal")}
            </div>
            {data.goals.length === 0 && <p>{t.noGoals}</p>}
            {data.goals.map((goal) => {
              const woopLine = formatWoopPlan({
                obstacle: goal.obstacle ?? "",
                ifThenPlan: goal.ifThenPlan ?? "",
              }, lang);
              return (
                <div className="paper-flow" key={goal.id}>
                  <div className="paper-row">
                    <strong>{goal.title}</strong>
                    <StatValue>{goal.progress}%</StatValue>
                  </div>
                  <progress aria-label={t.progressOf(goal.title)} value={goal.progress} max={100} />
                  {goal.outcome && <p className="paper-meta">{t.outcome}: {goal.outcome}</p>}
                  {woopLine && <p className="soul-woop-note">{woopLine}</p>}
                  {action(t.update, goal.id)}
                  {panel === goal.id && (
                    <form
                      className="paper-form"
                      onSubmit={edit((fields) => ({
                        ...data,
                        goals: data.goals.map((item) =>
                          item.id === goal.id ? { ...item, progress: Number(fields.get("progress")) } : item,
                        ),
                      }))}
                    >
                      <TextField
                        label={t.progress}
                        name="progress"
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={goal.progress}
                        required
                      />
                      <Button type="submit" disabled={disabled}>
                        {t.saveProgress}
                      </Button>
                    </form>
                  )}
                </div>
              );
            })}
            {panel === "goal" && (
              <form className="paper-form" onSubmit={(e) => void submitWoopGoal(e)}>
                <div className="soul-template-row" role="group" aria-label={t.templates}>
                  {WOOP_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.title.en}
                      type="button"
                      className="soul-template-chip"
                      onClick={() => setGoalDraft({
                        title: tpl.title[lang], outcome: tpl.outcome[lang], obstacle: tpl.obstacle[lang], ifThenPlan: tpl.ifThenPlan[lang],
                      })}
                    >
                      + {tpl.title[lang]}
                    </button>
                  ))}
                </div>
                <TextField
                  label={t.wish}
                  name="title"
                  value={goalDraft.title}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, title: e.target.value }))}
                  maxLength={160}
                  required
                />
                <TextField
                  label={t.bestOutcome}
                  name="outcome"
                  value={goalDraft.outcome}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, outcome: e.target.value }))}
                  maxLength={200}
                />
                <TextField
                  label={t.obstacle}
                  name="obstacle"
                  value={goalDraft.obstacle}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, obstacle: e.target.value }))}
                  maxLength={200}
                />
                <TextField
                  label={t.ifThen}
                  name="ifThenPlan"
                  value={goalDraft.ifThenPlan}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, ifThenPlan: e.target.value }))}
                  maxLength={220}
                />
                <Button type="submit" disabled={disabled}>
                  {t.saveGoal}
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow">
            <div className="paper-row">
              <h2 className="paper-kicker">{t.bucket}</h2>
              <Button
                type="button"
                className="paper-secondary"
                disabled={disabled}
                aria-expanded={showStarters}
                onClick={() => setShowStarters((s) => !s)}
              >
                {showStarters ? t.hideIdeas : t.ideas}
              </Button>
            </div>
            {showStarters && (
              <div className="soul-starter-grid">
                {BUCKET_STARTER_PACK.map((item) => {
                  const exists = hasStarter(item);
                  return (
                    <div key={item.id} className="soul-starter-item">
                      <div>
                        <span className="paper-kicker">{item.category[lang]}</span>
                        <p className="soul-starter-title">{item.title[lang]}</p>
                        <p className="paper-meta">{t.firstStep}: {item.firstStep[lang]}</p>
                      </div>
                      <Button
                        type="button"
                        className="paper-secondary"
                        disabled={disabled || exists}
                        onClick={() => void adoptStarterDream(item)}
                      >
                        {exists ? t.added : t.choose}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
            {data.dreams.length === 0 && <p>{t.noDreams}</p>}
            {data.dreams.map((dream) => {
              const memory = dream.memory;
              return (
                <article className="paper-dream" key={dream.id}>
                  <div className="paper-dream-head">
                    <span className={memory ? "paper-dream-check done" : "paper-dream-check"} aria-hidden="true">
                      {memory ? "\u2713" : ""}
                    </span>
                    <h3 className={memory ? "paper-dream-done" : undefined}>{dream.title}</h3>
                    {!memory && action(t.addStep, `${dream.id}:step`)}
                  </div>
                  {dream.steps.length > 0 && (
                    <ul>
                      {dream.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  )}
                  {!memory && <div className="paper-actions">{action(t.crossOff, dream.id)}</div>}
                  {memory && (
                    <>
                      <p className="paper-meta">
                        {t.memorySaved}{memory.rankPassed ? ` / ${t.passed}` : ""}
                      </p>
                      <p>{memory.text}</p>
                      {onBucketCrossed && memory.rankPassed === undefined && (
                        <Button
                          className="paper-secondary"
                          disabled={disabled}
                          onClick={() => void confirmRank(data, memory)}
                        >
                          {t.confirmRank}
                        </Button>
                      )}
                    </>
                  )}
                  {panel === `${dream.id}:step` && (
                    <form
                      className="paper-form"
                      onSubmit={edit((fields) => {
                        const step = field(fields, "step");
                        return step
                          ? {
                              ...data,
                              dreams: data.dreams.map((item) =>
                                item.id === dream.id ? { ...item, steps: [...item.steps, step] } : item,
                              ),
                            }
                          : null;
                      })}
                    >
                      <TextField label={t.step} name="step" maxLength={300} required />
                      <Button type="submit" disabled={disabled}>
                        {t.saveStep}
                      </Button>
                    </form>
                  )}
                  {panel === dream.id && (
                    <form
                      className="paper-form"
                      onSubmit={edit(
                        (fields) => {
                          const note = field(fields, "memory");
                          if (!note) {
                            setMessage({
                              en: "Enter a memory before crossing off this dream.",
                              vi: "Hãy viết một kỷ niệm trước khi đánh dấu hoàn thành ước mơ này.",
                            });
                            return null;
                          }
                          const memory = {
                            text: note,
                            clientEventId: crypto.randomUUID(),
                            occurredAt: new Date().toISOString(),
                          };
                          return {
                            ...data,
                            dreams: data.dreams.map((item) => (item.id === dream.id ? { ...item, memory } : item)),
                          };
                        },
                        async (next) => {
                          const memory = next.dreams.find((item) => item.id === dream.id)?.memory;
                          if (memory) await confirmRank(next, memory);
                        },
                      )}
                    >
                      <TextField label={t.memory} name="memory" maxLength={1500} required />
                      <Button type="submit" disabled={disabled}>
                        {t.saveMemory}
                      </Button>
                    </form>
                  )}
                </article>
              );
            })}
            {action(t.addDream, "dream")}
            {panel === "dream" && (
              <form
                className="paper-form"
                onSubmit={edit((fields) => {
                  const title = field(fields, "title");
                  return title ? { ...data, dreams: [...data.dreams, { id: crypto.randomUUID(), title, steps: [] }] } : null;
                })}
              >
                <TextField label={t.dream} name="title" maxLength={160} required />
                <Button type="submit" disabled={disabled}>
                  {t.saveDream}
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow soul-checkin-card">
            <h2 className="paper-kicker">{t.checkIn}</h2>
            <p className="paper-meta">{t.checkInHint}</p>
            <div className="soul-slider-group">
              <label>
                <span>{t.autonomy}: {checkInScores.autonomy}/5</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={checkInScores.autonomy}
                  onChange={(e) => setCheckInScores((p) => ({ ...p, autonomy: e.target.valueAsNumber }))}
                />
              </label>
              <label>
                <span>{t.vitality}: {checkInScores.vitality}/5</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={checkInScores.vitality}
                  onChange={(e) => setCheckInScores((p) => ({ ...p, vitality: e.target.valueAsNumber }))}
                />
              </label>
              <label>
                <span>{t.smallStep}: {checkInScores.progressStep}/5</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={checkInScores.progressStep}
                  onChange={(e) => setCheckInScores((p) => ({ ...p, progressStep: e.target.valueAsNumber }))}
                />
              </label>
            </div>
            <label className="soul-checkin-note">
              <span>{t.question}</span>
              <textarea
                className="ui-input"
                rows={3}
                placeholder={t.reflection}
                value={checkInNote}
                onChange={(e) => {
                  setCheckInNote(e.target.value);
                  setCheckInOutcome(null);
                }}
              />
            </label>
            {checkInOutcome && (
              <p className={checkInOutcome.passed ? "soul-checkin-res pass" : "soul-checkin-res fail"} role="status">
                {t.alignment}: <strong>{checkInOutcome.alignmentPct}%</strong> &middot; {checkInOutcome.feedback[lang]}
              </p>
            )}
            <Button type="button" disabled={disabled} onClick={() => void submitSoulCheckIn()}>
              {t.saveCheckIn}
            </Button>
            {(data.checkIns?.length ?? 0) > 0 && (
              <details>
                <summary>{t.history(data.checkIns?.length ?? 0)}</summary>
                <ul>
                  {[...(data.checkIns ?? [])].reverse().map((item, idx) => (
                    <li key={idx}>
                      <time dateTime={item.day}>{item.day}</time> ({item.alignmentPct}%): {item.reflection}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>
        </>
      )}
    </>
  );
}
