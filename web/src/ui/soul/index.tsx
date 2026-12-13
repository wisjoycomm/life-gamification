"use client";

import { useState, type FormEvent } from "react";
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
import { useStore } from "../../store/store";
import { Button, ButtonLink, Card, StatValue, TextField } from "../primitives";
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
type Props = { onBucketCrossed?: (completion: Completion) => Promise<{ rankPassed: boolean }> };

export function SoulScreen(props: Props) {
  const vault = useVault();
  const disabled = vault?.disabled === true;
  const open = Boolean(vault && !vault.recoveryPhrase && (disabled || vault.unlocked));
  return (
    <section className="paper-screen paper-soul" aria-label="SOUL Chronicle">
      <header className="paper-header">
        <h1>SOUL</h1>
        {disabled ? (
          <ButtonLink href="#settings" className="paper-secondary">
            Vault Off
          </ButtonLink>
        ) : open ? (
          <Button className="indigo" onClick={vault?.lock}>
            Lock Vault
          </Button>
        ) : (
          <span className="paper-badge indigo">Vault Locked</span>
        )}
      </header>
      <VaultGate embedded>
        <ChronicleScreen {...props} />
      </VaultGate>
    </section>
  );
}

function ChronicleScreen({ onBucketCrossed }: Props) {
  const soul = useStore((state) => state.engine?.profile.stats.SOUL);
  const dispatch = useStore((state) => state.dispatch);
  const hasEngine = useStore((state) => Boolean(state.engine));
  const { data, error, save, saving } = useVaultDocument("soul_chronicle", blank);

  const [panel, setPanel] = useState("");
  const [message, setMessage] = useState("");
  const [proving, setProving] = useState(false);
  const [pickedValues, setPickedValues] = useState<string[] | null>(null);
  const [goalDraft, setGoalDraft] = useState({ title: "", outcome: "", obstacle: "", ifThenPlan: "" });
  const [showStarters, setShowStarters] = useState(false);
  const [checkInScores, setCheckInScores] = useState({ autonomy: 4, vitality: 4, progressStep: 4 });
  const [checkInNote, setCheckInNote] = useState("");
  const [checkInOutcome, setCheckInOutcome] = useState<SoulCheckInResult | null>(null);

  const toggle = (panelId: string) => {
    setMessage("");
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
      setMessage("");
      if (disabled) return;
      const next = update(new FormData(event.currentTarget));
      if (next && (await save(next))) {
        setPanel("");
        await afterSave?.(next);
      }
    };
  }
  const text = (fields: FormData, name: string) => String(fields.get(name) ?? "").trim();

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
      setMessage("Memory saved. Rank-up confirmation failed; try again.");
    } finally {
      setProving(false);
    }
  }

  const activeValues = pickedValues ?? data?.values ?? [];
  const compassOpen = panel === "compass" || (Boolean(data) && data!.principles.length === 0 && activeValues.length === 0 && panel === "");

  function toggleValueCard(id: string) {
    if (!data) return;
    const base = pickedValues ?? data.values ?? [];
    const exists = base.includes(id);
    if (!exists && base.length >= 5) {
      setMessage("Chọn tối đa 5 giá trị cốt lõi để la bàn không bị dàn trải.");
      return;
    }
    setMessage("");
    setPickedValues(exists ? base.filter((v) => v !== id) : [...base, id]);
  }

  async function applyCompassDraft() {
    if (!data || disabled) return;
    const selected = activeValues;
    if (selected.length < 3) {
      setMessage("Hãy chọn ít nhất 3 giá trị cốt lõi (ACT Values).");
      return;
    }
    const drafted = draftPrinciplesFromValues(selected);
    const ok = await save({ ...data, values: selected, principles: drafted });
    if (ok) {
      setPickedValues(null);
      setPanel("");
      setMessage("Đã tạo bộ Nguyên tắc sống từ giá trị cốt lõi của bạn (có thể chỉnh sửa lại bất cứ lúc nào).");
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

  async function adoptStarterDream(item: BucketStarterItem) {
    if (!data || disabled) return;
    if (data.dreams.some((d) => d.title === item.title)) {
      setMessage("Ước mơ này đã có trong Bucket List của bạn.");
      return;
    }
    const nextDream: Dream = {
      id: crypto.randomUUID(),
      title: item.title,
      steps: [item.firstStep],
    };
    if (await save({ ...data, dreams: [...data.dreams, nextDream] })) {
      setMessage(`Đã thêm "${item.title}" kèm bước nhỏ < 5p (Fogg B=MAP).`);
    }
  }

  async function submitSoulCheckIn() {
    if (!data || disabled) return;
    setMessage("");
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
            kind: "award",
            statKey: "SOUL",
            xp: xpToGrant,
            micro: false,
          });
        } catch {
          // keep saved record even if dispatch fails in isolated view
        }
      }
      setMessage(
        alreadyToday
          ? `Đã cập nhật soi chiếu hôm nay (${evalRes.alignmentPct}%). Đã nhận thưởng ngày hôm nay rồi (bảo vệ động lực nội tại).`
          : evalRes.feedback,
      );
    }
  }

  const chosenValueCards = VALUE_CARDS.filter((c) => activeValues.includes(c.id));

  return (
    <>
      {(error || message) && <p role="alert">{error || message}</p>}
      {!data ? (
        !error && <p role="status">Opening chronicle...</p>
      ) : (
        <>
          <Card className="paper-identity">
            <span className="paper-avatar" aria-hidden="true">
              {data.avatar || data.identity.slice(0, 1).toUpperCase() || "?"}
            </span>
            <div>
              <h2 className="paper-name">{data.identity || "Your identity"}</h2>
              {soul && (
                <StatValue data-drifting={soul.rustState !== "active" || undefined}>
                  SOUL {soul.value.toFixed(1)} &middot; {soul.rustState === "active" ? "Active" : "Drifting"}
                </StatValue>
              )}
            </div>
            {action("Avatar →", "identity")}
            {panel === "identity" && (
              <form
                className="paper-form"
                onSubmit={edit((fields) => ({
                  ...data,
                  identity: text(fields, "identity"),
                  avatar: text(fields, "avatar"),
                }))}
              >
                <TextField label="Display name and title" name="identity" defaultValue={data.identity} maxLength={120} required />
                <TextField label="Avatar initials" name="avatar" defaultValue={data.avatar} maxLength={3} />
                <Button type="submit" disabled={disabled}>
                  Save Identity
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow soul-compass-card">
            <div className="paper-row">
              <div>
                <h2 className="paper-kicker">La bàn Giá trị &middot; ACT &amp; Schwartz</h2>
                {activeValues.length > 0 && !compassOpen && (
                  <p className="paper-meta">
                    {VALUE_CARDS.filter((c) => activeValues.includes(c.id))
                      .map((c) => c.label)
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
                {compassOpen ? "Đóng hướng dẫn" : "Mở La bàn →"}
              </Button>
            </div>

            {compassOpen && (
              <div className="soul-compass-body">
                <p className="paper-meta">
                  Chọn <strong>3–5 giá trị cốt lõi</strong> khiến cuộc đời bạn thấy đáng sống. Hệ thống sẽ gợi ý câu hỏi soi chiếu và dự thảo Nguyên tắc sống theo tâm lý học ACT.
                </p>
                <div className="soul-value-grid" role="group" aria-label="Chọn 3 đến 5 giá trị cốt lõi">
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
                        {card.label}
                      </button>
                    );
                  })}
                </div>
                {chosenValueCards.length > 0 && (
                  <ul className="soul-socratic-list">
                    {chosenValueCards.slice(0, 3).map((card) => (
                      <li key={card.id}>
                        <strong>{card.label}:</strong> {card.question}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="paper-actions">
                  <Button type="button" disabled={disabled || activeValues.length < 3} onClick={() => void applyCompassDraft()}>
                    Tạo nháp Nguyên tắc ({activeValues.length}/5) &amp; Lưu
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="paper-flow">
            <div className="paper-row">
              <h2 className="paper-kicker">Way of Life (my principles)</h2>
              {action("Edit", "principles")}
            </div>
            {data.principles.length > 0 ? (
              <ol className="paper-principles">
                {data.principles.map((principle, i) => (
                  <li key={i}>{principle}</li>
                ))}
              </ol>
            ) : (
              <p>Chọn 3–5 giá trị ở La bàn phía trên hoặc tự viết 3 nguyên tắc sống của riêng bạn.</p>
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
                    setMessage("Enter at least three principles.");
                    return null;
                  }
                  return { ...data, principles };
                })}
              >
                {Array.from({ length: 5 }, (_, i) => (
                  <TextField
                    key={i}
                    label={`Principle ${i + 1}`}
                    name="principle"
                    maxLength={250}
                    defaultValue={data.principles[i]}
                    required={i < 3}
                  />
                ))}
                <Button type="submit" disabled={disabled}>
                  Save Principles
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow">
            <div className="paper-row">
              <h2 className="paper-kicker">Life Goals &middot; WOOP</h2>
              {action("+ Add Goal", "goal")}
            </div>
            {data.goals.length === 0 && <p>Chưa có mục tiêu nào. Hãy dùng khung WOOP (Nếu–Thì) để chống bỏ cuộc giữa chừng.</p>}
            {data.goals.map((goal) => {
              const woopLine = formatWoopPlan({
                obstacle: goal.obstacle ?? "",
                ifThenPlan: goal.ifThenPlan ?? "",
              });
              return (
                <div className="paper-flow" key={goal.id}>
                  <div className="paper-row">
                    <strong>{goal.title}</strong>
                    <StatValue>{goal.progress}%</StatValue>
                  </div>
                  <progress aria-label={`${goal.title} progress`} value={goal.progress} max={100} />
                  {goal.outcome && <p className="paper-meta">Đích đến: {goal.outcome}</p>}
                  {woopLine && <p className="soul-woop-note">{woopLine}</p>}
                  {action("Update Progress", goal.id)}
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
                        label="Progress (%)"
                        name="progress"
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={goal.progress}
                        required
                      />
                      <Button type="submit" disabled={disabled}>
                        Save Progress
                      </Button>
                    </form>
                  )}
                </div>
              );
            })}
            {panel === "goal" && (
              <form className="paper-form" onSubmit={(e) => void submitWoopGoal(e)}>
                <div className="soul-template-row" aria-label="Mẫu mục tiêu WOOP">
                  {WOOP_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.title}
                      type="button"
                      className="soul-template-chip"
                      onClick={() => setGoalDraft({ ...tpl })}
                    >
                      + {tpl.title}
                    </button>
                  ))}
                </div>
                <TextField
                  label="Mục tiêu (Wish)"
                  name="title"
                  value={goalDraft.title}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, title: e.target.value }))}
                  maxLength={160}
                  required
                />
                <TextField
                  label="Kết quả đẹp nhất (Outcome)"
                  name="outcome"
                  value={goalDraft.outcome}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, outcome: e.target.value }))}
                  maxLength={200}
                />
                <TextField
                  label="Rào cản nội tâm (Obstacle)"
                  name="obstacle"
                  value={goalDraft.obstacle}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, obstacle: e.target.value }))}
                  maxLength={200}
                />
                <TextField
                  label="Kế hoạch Nếu–Thì (Plan)"
                  name="ifThenPlan"
                  value={goalDraft.ifThenPlan}
                  onChange={(e) => setGoalDraft((p) => ({ ...p, ifThenPlan: e.target.value }))}
                  maxLength={220}
                />
                <Button type="submit" disabled={disabled}>
                  Save WOOP Goal
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow">
            <div className="paper-row">
              <h2 className="paper-kicker">Bucket List (rank-up = cross off a dream)</h2>
              <Button
                type="button"
                className="paper-secondary"
                disabled={disabled}
                aria-expanded={showStarters}
                onClick={() => setShowStarters((s) => !s)}
              >
                {showStarters ? "Ẩn gợi ý" : "Gợi ý mẫu (<5p)"}
              </Button>
            </div>
            {showStarters && (
              <div className="soul-starter-grid">
                {BUCKET_STARTER_PACK.map((item) => {
                  const exists = data.dreams.some((d) => d.title === item.title);
                  return (
                    <div key={item.id} className="soul-starter-item">
                      <div>
                        <span className="paper-kicker">{item.category}</span>
                        <p className="soul-starter-title">{item.title}</p>
                        <p className="paper-meta">Bước 5p: {item.firstStep}</p>
                      </div>
                      <Button
                        type="button"
                        className="paper-secondary"
                        disabled={disabled || exists}
                        onClick={() => void adoptStarterDream(item)}
                      >
                        {exists ? "Đã thêm" : "+ Chọn"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
            {data.dreams.length === 0 && <p>Chưa có ước mơ Bucket List nào. Chọn 1 gợi ý mẫu ở trên hoặc tự thêm.</p>}
            {data.dreams.map((dream) => {
              const memory = dream.memory;
              return (
                <article className="paper-dream" key={dream.id}>
                  <div className="paper-dream-head">
                    <span className={memory ? "paper-dream-check done" : "paper-dream-check"} aria-hidden="true">
                      {memory ? "\u2713" : ""}
                    </span>
                    <h3 className={memory ? "paper-dream-done" : undefined}>{dream.title}</h3>
                    {!memory && action("+ Step", `${dream.id}:step`)}
                  </div>
                  {dream.steps.length > 0 && (
                    <ul>
                      {dream.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  )}
                  {!memory && <div className="paper-actions">{action("Cross Off", dream.id)}</div>}
                  {memory && (
                    <>
                      <p className="paper-meta">
                        Memory saved{memory.rankPassed ? " / Passed SOUL Rank-Up!" : ""}
                      </p>
                      <p>{memory.text}</p>
                      {onBucketCrossed && memory.rankPassed === undefined && (
                        <Button
                          className="paper-secondary"
                          disabled={disabled}
                          onClick={() => void confirmRank(data, memory)}
                        >
                          Confirm Rank-Up
                        </Button>
                      )}
                    </>
                  )}
                  {panel === `${dream.id}:step` && (
                    <form
                      className="paper-form"
                      onSubmit={edit((fields) => {
                        const step = text(fields, "step");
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
                      <TextField label="Step" name="step" maxLength={300} required />
                      <Button type="submit" disabled={disabled}>
                        Save Step
                      </Button>
                    </form>
                  )}
                  {panel === dream.id && (
                    <form
                      className="paper-form"
                      onSubmit={edit(
                        (fields) => {
                          const note = text(fields, "memory");
                          if (!note) {
                            setMessage("Enter a memory before crossing off this dream.");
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
                      <TextField label="Private memory entry" name="memory" maxLength={1500} required />
                      <Button type="submit" disabled={disabled}>
                        Save Memory and Cross Off
                      </Button>
                    </form>
                  )}
                </article>
              );
            })}
            {action("+ Add Bucket List Dream", "dream")}
            {panel === "dream" && (
              <form
                className="paper-form"
                onSubmit={edit((fields) => {
                  const title = text(fields, "title");
                  return title ? { ...data, dreams: [...data.dreams, { id: crypto.randomUUID(), title, steps: [] }] } : null;
                })}
              >
                <TextField label="Dream" name="title" maxLength={160} required />
                <Button type="submit" disabled={disabled}>
                  Save Dream
                </Button>
              </form>
            )}
          </Card>

          <Card className="paper-flow soul-checkin-card">
            <h2 className="paper-kicker">Check-in La bàn Tuần &middot; SDT Alignment</h2>
            <p className="paper-meta">
              Đo mức độ đồng bộ giữa hành động và giá trị cốt lõi (tối đa 1 lần thưởng SOUL-XP/ngày để bảo vệ động lực nội tại).
            </p>
            <div className="soul-slider-group">
              <label>
                <span>Tự chủ trong lựa chọn (Autonomy): {checkInScores.autonomy}/5</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={checkInScores.autonomy}
                  onChange={(e) => setCheckInScores((p) => ({ ...p, autonomy: e.target.valueAsNumber }))}
                />
              </label>
              <label>
                <span>Ý nghĩa &amp; Sức sống (Vitality): {checkInScores.vitality}/5</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={checkInScores.vitality}
                  onChange={(e) => setCheckInScores((p) => ({ ...p, vitality: e.target.valueAsNumber }))}
                />
              </label>
              <label>
                <span>Bước hành động nhỏ hôm nay: {checkInScores.progressStep}/5</span>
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
              <span>Điều nào hôm nay khiến bạn thấy đúng với con người mình muốn trở thành?</span>
              <textarea
                className="ui-input"
                rows={3}
                placeholder="Viết ít nhất 1 câu cụ thể (đã làm gì, vì sao ý nghĩa, bước tiếp theo)..."
                value={checkInNote}
                onChange={(e) => {
                  setCheckInNote(e.target.value);
                  setCheckInOutcome(null);
                }}
              />
            </label>
            {checkInOutcome && (
              <p className={checkInOutcome.passed ? "soul-checkin-res pass" : "soul-checkin-res fail"} role="status">
                Đồng bộ: <strong>{checkInOutcome.alignmentPct}%</strong> &middot; {checkInOutcome.feedback}
              </p>
            )}
            <Button type="button" disabled={disabled} onClick={() => void submitSoulCheckIn()}>
              Lưu Check-in La bàn
            </Button>
            {(data.checkIns?.length ?? 0) > 0 && (
              <details>
                <summary>Lịch sử soi chiếu ({data.checkIns?.length ?? 0})</summary>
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
