"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { STAT_KEYS, type StatKey } from "../../core-engine";
import { generateDailyDeck, type DailyQuest } from "../../core-engine/quest-generator";
import {
  calculateActionXp,
  computeDailyScore,
  evaluateRubricAnswer,
  PROOF_MULTIPLIER,
  type ProofType,
} from "../../core-engine/scoring";
import { cheatDayStatus, localDay, usePlanStore, weeklyQuota, type DailyQuestCompletion } from "../../store/plan";
import { useStore } from "../../store/store";
import { Button, Card, StatValue, TextField } from "../primitives";
import { decimal, starterProfile, summarizeStats } from "../status/status-data";
import "./plan.css";

const tempos = { normal: "Normal", sprint: "Sprint", recovery: "Recovery" } as const;
const HASH_LABELS: Record<string, string> = {
  "#focus": "Mở Focus Garden",
  "#soul": "Mở SOUL",
  "#friends": "Mở Friends",
  "#prof": "Mở PROF",
  "#hub": "Mở Hub",
  "#reports": "Xem Reports",
};

const PROOF_OPTIONS: { id: ProofType; label: string }[] = [
  { id: "timer_output", label: "Timer / Output (1.0×)" },
  { id: "quiz_rubric", label: "Phản tư Rubric (1.05×)" },
  { id: "health_sync", label: "Health Sync (1.15×)" },
  { id: "artifact", label: "Sản phẩm / Artifact (1.2×)" },
  { id: "self_check", label: "Tự tick nhanh (0.65×)" },
];

type AxisFilter = "priority" | "all" | StatKey;

export function WeeklyPlan({ onRankUpTest }: { onRankUpTest: () => void }) {
  const {
    plan,
    error,
    load,
    save,
    setTempo,
    useCheatDay,
    log,
    completeDailyQuest,
    revealMysteryCard,
    rerollDailyDeck,
  } = usePlanStore();
  const profile = useStore((state) => state.engine?.profile) ?? starterProfile;
  const { ready } = summarizeStats(profile);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<AxisFilter>("priority");
  const [activeQuestId, setActiveQuestId] = useState<string | null>(null);
  const [proofChoice, setProofChoice] = useState<Record<string, ProofType>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [questError, setQuestError] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    void load();
    const refresh = () => setNow(new Date());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);

  const dayKey = localDay(now);
  const quota = useMemo(() => (plan ? weeklyQuota(plan, now) : null), [plan, now]);
  const deck = useMemo(() => {
    if (!plan || !quota) return null;
    return generateDailyDeck({
      profile,
      dayKey,
      tempo: plan.tempo,
      quotas: {
        physicalSessions: quota.physicalSessions,
        focusMinutes: quota.focusMinutes,
        friendTouchpoints: quota.friendTouchpoints,
      },
      salt: plan.rerollNonce ?? 0,
    });
  }, [plan, quota, profile, dayKey]);

  if (!plan || !quota || !deck) {
    return (
      <section className="weekly-plan" aria-label="Weekly Plan">
        {error ? (
          <p role="alert">
            Weekly plan could not load. <Button onClick={() => void load()}>Retry</Button>
          </p>
        ) : (
          <p role="status">Loading weekly plan...</p>
        )}
      </section>
    );
  }

  const cheat = cheatDayStatus(plan, now);
  const todayDone = plan.dailyCompletions?.[dayKey] ?? [];
  const doneByQuest = new Map<string, DailyQuestCompletion>(todayDone.map((item) => [item.questId, item]));
  const doneByStat = new Set(todayDone.map((item) => item.statKey));

  const mustDoDoneCount = deck.mustDo.filter((q) => doneByStat.has(q.statKey)).length;
  const quotaRatio =
    (Math.min(1, quota.physicalSessions.done / Math.max(1, quota.physicalSessions.target)) +
      Math.min(1, quota.focusMinutes.done / Math.max(1, quota.focusMinutes.target)) +
      Math.min(1, quota.friendTouchpoints.done / Math.max(1, quota.friendTouchpoints.target))) /
    3;
  const dailyScore = computeDailyScore({
    mustDoDone: mustDoDoneCount,
    mustDoTotal: deck.mustDo.length,
    quotaRatio,
    stats: profile.stats,
    vowsKept: doneByStat.has("WIS") || Boolean(plan.quests.vow.doneOn) ? 1 : 0,
    vowsTotal: 1,
  });

  const visibleQuests =
    filter === "priority"
      ? deck.allQuests.slice(0, 5)
      : filter === "all"
        ? deck.allQuests
        : deck.allQuests.filter((q) => q.statKey === filter);

  const mysteryOpen = plan.mysteryRevealedDay === dayKey || doneByQuest.has(deck.mysteryCard.id);

  function selectedProofFor(quest: DailyQuest): ProofType {
    return proofChoice[quest.id] ?? quest.proofType;
  }

  async function submitQuest(quest: DailyQuest) {
    if (submittingId) return;
    setSubmittingId(quest.id);
    setQuestError((prev) => ({ ...prev, [quest.id]: "" }));
    const proof = selectedProofFor(quest);
    const answerText = noteDraft[quest.id] ?? "";
    const result = await completeDailyQuest(quest, { proofType: proof, answerText }, new Date());
    setSubmittingId(null);

    if (!result.ok) {
      setQuestError((prev) => ({ ...prev, [quest.id]: result.reason ?? "Không thể hoàn thành." }));
      return;
    }
    setActiveQuestId(null);
    setNotice(
      `+${result.xpAwarded} ${quest.statKey}-XP${result.rubric ? ` (Rubric ${result.rubric.score}/100)` : ""}.`,
    );
  }

  function submitLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("note") as HTMLInputElement;
    if (!log(input.value)) {
      input.setCustomValidity("Enter a note before logging.");
      input.reportValidity();
      return;
    }
    form.reset();
    setNotice("Quick log added.");
  }

  function renderQuestItem(quest: DailyQuest) {
    const completion = doneByQuest.get(quest.id);
    const isDone = Boolean(completion);
    const expanded = activeQuestId === quest.id && !isDone;
    const proof = selectedProofFor(quest);
    const draft = noteDraft[quest.id] ?? "";
    const liveRubric = quest.promptQuestion && proof !== "self_check" && draft.trim().length > 0
      ? evaluateRubricAnswer(draft)
      : null;
    const previewXp = calculateActionXp({
      tier: quest.tier,
      proofType: proof,
      statValue: profile.stats[quest.statKey].value,
      quality: liveRubric ? liveRubric.quality : 1,
    }).rawXp;

    return (
      <li
        key={quest.id}
        className="plan-quest"
        data-quest={quest.statKey.toLowerCase()}
        data-slot={quest.slot}
        data-done={isDone}
      >
        <button
          type="button"
          className="plan-hit plan-marker"
          disabled={isDone}
          aria-expanded={expanded}
          aria-label={isDone ? `${quest.title} completed` : `Mở hoàn thành ${quest.title}`}
          onClick={() => {
            setQuestError((prev) => ({ ...prev, [quest.id]: "" }));
            setActiveQuestId(expanded ? null : quest.id);
          }}
        >
          <span className="plan-circle" aria-hidden="true">
            {isDone ? "\u2713" : ""}
          </span>
        </button>

        <div className="plan-quest-copy">
          <div className="plan-quest-meta">
            <span className="paper-badge plan-axis-pill">{quest.statKey}</span>
            <span className="plan-reason-pill">{quest.reasonTag}</span>
            <span className="plan-proof-pill">
              {PROOF_MULTIPLIER[proof]}&times;
            </span>
            <span className="plan-psych-pill">{quest.psychTag}</span>
          </div>
          <h3>{quest.title}</h3>
          <p>{quest.subtitle}</p>
          {isDone && completion ? (
            <small className="plan-done-note">
              +{completion.xpAwarded} {quest.statKey}-XP
              {completion.rubricScore !== undefined ? ` \u00b7 Rubric ${completion.rubricScore}/100` : ""} {"\u2713"}
            </small>
          ) : (
            <div className="plan-quest-links">
              <button
                type="button"
                className="plan-inline-action"
                onClick={() => {
                  setQuestError((prev) => ({ ...prev, [quest.id]: "" }));
                  setActiveQuestId(expanded ? null : quest.id);
                }}
              >
                {expanded ? "Thu gọn" : quest.promptQuestion ? "Trả lời & Chấm điểm →" : "Xác nhận →"}
              </button>
              {quest.targetHash && (
                <a className="plan-deep-link" href={quest.targetHash}>
                  {HASH_LABELS[quest.targetHash] ?? "Mở"} &rarr;
                </a>
              )}
            </div>
          )}

          {expanded && (
            <div className="plan-complete-box">
              <label className="plan-proof-select">
                <span>Loại bằng chứng</span>
                <select
                  className="ui-input"
                  value={proof}
                  onChange={(e) => setProofChoice((prev) => ({ ...prev, [quest.id]: e.target.value as ProofType }))}
                >
                  {PROOF_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              {quest.promptQuestion && proof !== "self_check" ? (
                <label className="plan-rubric-field">
                  <span>{quest.promptQuestion}</span>
                  <textarea
                    className="ui-input plan-rubric-input"
                    rows={3}
                    placeholder="Viết rõ bạn đã làm gì, nhận ra điều gì và bước tiếp theo..."
                    value={draft}
                    onChange={(e) => {
                      setNoteDraft((prev) => ({ ...prev, [quest.id]: e.target.value }));
                      setQuestError((prev) => ({ ...prev, [quest.id]: "" }));
                    }}
                  />
                </label>
              ) : (
                <label className="plan-rubric-field">
                  <span>Ghi chú ngắn (tùy chọn)</span>
                  <input
                    type="text"
                    className="ui-input"
                    placeholder="1 dòng kết quả hoặc cảm nhận..."
                    value={draft}
                    onChange={(e) => setNoteDraft((prev) => ({ ...prev, [quest.id]: e.target.value }))}
                  />
                </label>
              )}

              {liveRubric && (
                <p className={liveRubric.passed ? "plan-rubric-live pass" : "plan-rubric-live"}>
                  Điểm rubric dự kiến: <strong>{liveRubric.score}/100</strong> &middot; {liveRubric.feedback}
                </p>
              )}
              {questError[quest.id] && <p className="plan-quest-error" role="alert">{questError[quest.id]}</p>}

              <div className="plan-complete-actions">
                <Button
                  type="button"
                  disabled={submittingId === quest.id}
                  onClick={() => void submitQuest(quest)}
                >
                  {submittingId === quest.id ? "Đang chấm..." : `Hoàn thành (+${previewXp} XP)`}
                </Button>
              </div>
            </div>
          )}
        </div>

        <span className="plan-reward plan-tag">+{isDone ? completion?.xpAwarded : previewXp} XP</span>
      </li>
    );
  }

  return (
    <section className="weekly-plan" aria-labelledby="weekly-plan-title">
      <header className="plan-header">
        <h1 id="weekly-plan-title">Daily &amp; Weekly Plan</h1>
        <Button
          className="plan-hit plan-cheat"
          disabled={cheat !== "available"}
          onClick={() => {
            const date = new Date();
            setNow(date);
            useCheatDay(date);
            setNotice("Cheat Day selected for today.");
          }}
        >
          <span>{cheat === "active" ? "Cheat Day on" : cheat === "used" ? "Cheat Day used" : "Cheat Day"}</span>
        </Button>
      </header>

      <div className="plan-tempo" role="group" aria-label="Tempo mode">
        {(Object.keys(tempos) as (keyof typeof tempos)[]).map((tempo) => (
          <Button className="plan-hit" key={tempo} aria-pressed={plan.tempo === tempo} onClick={() => setTempo(tempo)}>
            <span>
              {tempos[tempo]}
              {plan.tempo === tempo && <span aria-hidden="true"> {"\u2713"}</span>}
            </span>
          </Button>
        ))}
      </div>

      <Card className="plan-score-card">
        <div className="plan-score-head">
          <div>
            <p className="paper-kicker">Daily Execution Score</p>
            <strong className="plan-score-num">{dailyScore.score}/100</strong>
          </div>
          <span className="plan-grade-pill" data-grade={dailyScore.grade}>
            Rank {dailyScore.grade}
          </span>
        </div>
        <StatValue>
          <span>Must-Do {dailyScore.breakdown.mustDo}/40</span>{" \u00b7 "}
          <span>Quota {dailyScore.breakdown.quota}/30</span>{" \u00b7 "}
          <span>Balance {dailyScore.breakdown.balance}/20</span>{" \u00b7 "}
          <span>WIS {dailyScore.breakdown.vow}/10</span>
        </StatValue>
      </Card>

      <Card className="plan-quota">
        <h2>Weekly Quota (Prevents Busy-Day Decay)</h2>
        <StatValue>
          <span>STR {quota.physicalSessions.done}/{quota.physicalSessions.target}</span>{" \u00b7 "}
          <span>Focus {Number((quota.focusMinutes.done / 60).toFixed(2))}/{quota.focusMinutes.target / 60}h</span>{" \u00b7 "}
          <span>Friends {quota.friendTouchpoints.done}/{quota.friendTouchpoints.target}</span>{" \u00b7 "}
          <span>Rest {quota.restDays.done}/{quota.restDays.target}</span>
        </StatValue>
      </Card>

      {ready.length > 0 && (
        <Card className="plan-rank">
          <strong>
            {ready[0].key} {decimal(ready[0].value)} ceiling {"\u00b7"} Rank-Up Test ready
          </strong>
          <Button className="plan-hit" onClick={onRankUpTest} aria-label="Open Rank-Up Test">
            <span>Test {"\u2192"}</span>
          </Button>
        </Card>
      )}

      <div className="plan-filter-bar" role="toolbar" aria-label="Lọc theo hạng mục">
        <div className="plan-filter-chips">
          <button
            type="button"
            className="plan-chip"
            aria-pressed={filter === "priority"}
            onClick={() => setFilter("priority")}
          >
            Ưu tiên ({deck.mustDo.length} Must-Do)
          </button>
          <button
            type="button"
            className="plan-chip"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            Tất cả (8 trục)
          </button>
          {STAT_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className="plan-chip"
              aria-pressed={filter === key}
              data-done={doneByStat.has(key) || undefined}
              onClick={() => setFilter(key)}
            >
              {key}
            </button>
          ))}
        </div>
        <button type="button" className="plan-reroll" onClick={rerollDailyDeck}>
          &#8635; Đổi gợi ý
        </button>
      </div>

      <Card className="plan-checklist">
        <ul aria-label="Daily quests">{visibleQuests.map((quest) => renderQuestItem(quest))}</ul>
      </Card>

      <Card className="plan-mystery">
        {!mysteryOpen ? (
          <div className="plan-mystery-sealed">
            <div>
              <p className="paper-kicker">Mystery Card &middot; CD7</p>
              <strong>Nhiệm vụ bất ngờ hôm nay đang niêm phong</strong>
            </div>
            <Button type="button" onClick={() => revealMysteryCard(now)}>
              Mở thẻ
            </Button>
          </div>
        ) : (
          <ul className="plan-mystery-open" aria-label="Mystery quest">
            {renderQuestItem(deck.mysteryCard)}
          </ul>
        )}
      </Card>

      <form className="plan-log" onSubmit={submitLog}>
        <TextField
          name="note"
          label="Quick log"
          placeholder="+ Quick log or reschedule..."
          required
          maxLength={200}
          onInput={(event) => event.currentTarget.setCustomValidity("")}
        />
        <Button className="plan-hit" type="submit">
          <span>Log</span>
        </Button>
      </form>
      <p className="plan-sr" role="status">
        {notice}
      </p>
      {error === "save" && (
        <p role="alert">
          Changes could not be saved. <Button onClick={() => void save()}>Retry save</Button>
        </p>
      )}
      {plan.logs.length > 0 && (
        <details className="plan-notes">
          <summary>Quick log entries ({plan.logs.length})</summary>
          <ul>
            {plan.logs.map(({ day, text }, index) => (
              <li key={index}>
                <time dateTime={day}>{day}</time> {text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export default WeeklyPlan;
