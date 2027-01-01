"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import { localDay, STAT_KEYS, TEMPO_MODES, type StatKey } from "../../core-engine";
import { ITEM_LABELS, TEMPO_LABELS, type DailyQuest } from "../../core-engine/quest-generator";
import {
  calculateActionXp,
  computeDailyScore,
  evaluateRubricAnswer,
  PROOF_MULTIPLIER,
  type ProofType,
} from "../../core-engine/scoring";
import type { LangText } from "../../core-engine/text";
import { cardItem, cheatDayStatus, planDeck, usePlanStore, weekOf, type DailyQuestCompletion } from "../../store/plan";
import { useReminder } from "../../store/reminder";
import { act, useStore } from "../../store/store";
import { SettingsBack } from "../settings/parts";
import { Button, Card, StatValue, TextField } from "../primitives";
import { blankState, decimal, summarizeStats } from "../status/status-data";
import { useNow } from "../use-now";
import "./plan.css";

const HASH_LABELS: Record<string, LangText> = {
  "#focus": { en: "Open Focus Garden", vi: "Mở Focus Garden" },
  "#soul": { en: "Open SOUL", vi: "Mở SOUL" },
  "#friends": { en: "Open Friends", vi: "Mở Bạn bè" },
  "#reports": { en: "Open Reports", vi: "Xem Báo cáo" },
};

const PROOF_OPTIONS: { id: ProofType; label: LangText }[] = [
  { id: "timer_output", label: { en: "Timer / output (1.0×)", vi: "Đồng hồ / kết quả (1.0×)" } },
  { id: "quiz_rubric", label: { en: "Written reflection (1.05×)", vi: "Viết phản tư (1.05×)" } },
  { id: "health_sync", label: { en: "Health app data (1.15×)", vi: "Dữ liệu app sức khỏe (1.15×)" } },
  { id: "artifact", label: { en: "Finished work / artifact (1.2×)", vi: "Sản phẩm hoàn thành (1.2×)" } },
  { id: "self_check", label: { en: "Quick tick (0.65×)", vi: "Tự tick nhanh (0.65×)" } },
];

const text = {
  en: {
    plan: "Weekly Plan", planError: "Weekly plan could not load.", retry: "Retry", loading: "Loading weekly plan...",
    enterNote: "Enter a note before logging.",
    completed: (title: string) => `${title} completed`, openQuest: (title: string) => `Complete ${title}`,
    collapse: "Close", answer: "Answer & score", confirm: "Confirm", open: "Open",
    proof: "Kind of proof", reflection: "Write what you did, what you noticed and the next step...",
    note: "Short note (optional)", notePlaceholder: "One line about the result or how it felt...",
    expected: "Expected rubric score", scoring: "Scoring...", complete: (xp: number) => `Complete (+${xp} XP)`,
    title: "Daily & Weekly Plan", cheatOn: "Cheat Day on", cheatUsed: "Cheat Day used", cheatDay: "Cheat Day",
    tempo: "Tempo mode", score: "Daily Execution Score", rank: "Rank", mustDo: "Must-Do", quota: "Quota", balance: "Balance",
    weeklyQuota: "Last 7 days (a goal you meet stops rust)", exercise: "Exercise", focus: "Focus", friends: "Friends", rest: "Rest",
    restDay: "Rest Day", restOn: "Rest Day on", restUsed: "Rest Days used",
    testReady: (stat: string) => `${stat} ceiling \u00b7 Rank-Up Test ready`, openTest: "Open Rank-Up Test", test: "Test",
    filter: "Filter by category", priority: (count: number) => `Priority (${count} Must-Do)`, all: "All (8 stats)", reroll: "New suggestions",
    quests: "Daily quests", mystery: "Mystery Card", sealed: "Today\u2019s surprise quest is still sealed", openCard: "Open card", mysteryQuest: "Mystery quest",
    log: "Quick log", logPlaceholder: "+ Quick log or reschedule...", addLog: "Log",
    saveError: "Changes could not be saved.", retrySave: "Retry save", entries: (count: number) => `Quick log entries (${count})`,
    remind: "Set a daily reminder", reminded: (time: string) => `Daily reminder at ${time}`,
  },
  vi: {
    plan: "Kế hoạch tuần", planError: "Không tải được kế hoạch tuần.", retry: "Thử lại", loading: "Đang tải kế hoạch tuần...",
    enterNote: "Hãy nhập ghi chú trước khi ghi.",
    completed: (title: string) => `Đã hoàn thành: ${title}`, openQuest: (title: string) => `Hoàn thành: ${title}`,
    collapse: "Thu gọn", answer: "Trả lời & Chấm điểm", confirm: "Xác nhận", open: "Mở",
    proof: "Loại bằng chứng", reflection: "Viết rõ bạn đã làm gì, nhận ra điều gì và bước tiếp theo...",
    note: "Ghi chú ngắn (tùy chọn)", notePlaceholder: "1 dòng kết quả hoặc cảm nhận...",
    expected: "Điểm rubric dự kiến", scoring: "Đang chấm...", complete: (xp: number) => `Hoàn thành (+${xp} XP)`,
    title: "Kế hoạch ngày & tuần", cheatOn: "Cheat Day: bật", cheatUsed: "Cheat Day: đã dùng", cheatDay: "Cheat Day",
    tempo: "Nhịp độ", score: "Điểm thực hiện hôm nay", rank: "Hạng", mustDo: "Phải làm", quota: "Quota", balance: "Cân bằng",
    weeklyQuota: "7 ngày qua (đạt mục tiêu thì không bị gỉ)", exercise: "Vận động", focus: "Tập trung", friends: "Bạn bè", rest: "Nghỉ",
    restDay: "Ngày nghỉ", restOn: "Ngày nghỉ: bật", restUsed: "Hết Ngày nghỉ",
    testReady: (stat: string) => `${stat} đã chạm trần \u00b7 Sẵn sàng thi Rank-Up`, openTest: "Mở bài thi Rank-Up", test: "Thi",
    filter: "Lọc theo hạng mục", priority: (count: number) => `Ưu tiên (${count} việc phải làm)`, all: "Tất cả (8 trục)", reroll: "Đổi gợi ý",
    quests: "Nhiệm vụ trong ngày", mystery: "Lá bài bí ẩn", sealed: "Nhiệm vụ bất ngờ hôm nay còn niêm phong", openCard: "Mở lá bài", mysteryQuest: "Nhiệm vụ bí ẩn",
    log: "Ghi nhanh", logPlaceholder: "+ Ghi nhanh hoặc dời lịch...", addLog: "Ghi",
    saveError: "Chưa lưu được thay đổi.", retrySave: "Lưu lại", entries: (count: number) => `Các dòng ghi nhanh (${count})`,
    remind: "Đặt giờ nhắc mỗi ngày", reminded: (time: string) => `Nhắc mỗi ngày lúc ${time}`,
  },
};

type AxisFilter = "priority" | "all" | StatKey;

/** Without `onRankUpTest` the plan does not offer the Rank-Up Test. */
export function WeeklyPlan({ onRankUpTest }: { onRankUpTest?: () => void }) {
  const lang = useLang();
  const t = text[lang];
  const {
    plan,
    error,
    load,
    save,
    useCheatDay,
    log,
    completeDailyQuest,
    revealMysteryCard,
    rerollDailyDeck,
  } = usePlanStore();
  const engine = useStore((state) => state.engine) ?? blankState;
  const reminder = useReminder((state) => state.time);
  const { profile } = engine;
  const { ready } = summarizeStats(profile);
  const [notice, setNotice] = useState<LangText>();
  const [filter, setFilter] = useState<AxisFilter>("priority");
  const [activeQuestId, setActiveQuestId] = useState<string | null>(null);
  const [proofChoice, setProofChoice] = useState<Record<string, ProofType>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [questError, setQuestError] = useState<Record<string, LangText | undefined>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const now = useNow();
  useEffect(() => { void load(); }, [load]);

  const dayKey = localDay(now);
  const quota = useMemo(() => weekOf(engine, now), [engine, now]);
  const deck = useMemo(() => (plan ? planDeck(plan, engine, now) : null), [plan, engine, now]);

  if (!plan || !deck) {
    return (
      <section className="weekly-plan" aria-label={t.plan}>
        {error ? (
          <p role="alert">
            {t.planError} <Button onClick={() => void load()}>{t.retry}</Button>
          </p>
        ) : (
          <p role="status">{t.loading}</p>
        )}
      </section>
    );
  }

  const cheat = cheatDayStatus(plan, now);
  const today = engine.days.get(dayKey);
  const noRestLeft = quota.restDays.done >= quota.restDays.target;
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
    setQuestError((prev) => ({ ...prev, [quest.id]: undefined }));
    const proof = selectedProofFor(quest);
    const answerText = noteDraft[quest.id] ?? "";
    const result = await completeDailyQuest(quest, { proofType: proof, answerText }, new Date());
    setSubmittingId(null);

    if (!result.ok) {
      setQuestError((prev) => ({ ...prev, [quest.id]: result.reason ?? { en: "Could not complete this quest.", vi: "Không thể hoàn thành nhiệm vụ này." } }));
      return;
    }
    setActiveQuestId(null);
    const reward = `+${result.xpAwarded} ${quest.statKey}-XP${result.rubric ? ` (Rubric ${result.rubric.score}/100)` : ""}.`;
    const item = (inLang: "en" | "vi") => result.item ? ` +1 ${ITEM_LABELS[result.item][inLang]}.` : "";
    setNotice({ en: reward + item("en"), vi: reward + item("vi") });
  }

  function submitLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("note") as HTMLInputElement;
    if (!log(input.value)) {
      input.setCustomValidity(t.enterNote);
      input.reportValidity();
      return;
    }
    form.reset();
    setNotice({ en: "Quick log added.", vi: "Đã thêm dòng ghi nhanh." });
  }

  function renderQuestItem(quest: DailyQuest) {
    const completion = doneByQuest.get(quest.id);
    const isDone = Boolean(completion);
    const expanded = activeQuestId === quest.id && !isDone;
    const proof = selectedProofFor(quest);
    const draft = noteDraft[quest.id] ?? "";
    const item = cardItem(quest, isDone, engine, dayKey);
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
          aria-label={isDone ? t.completed(quest.title[lang]) : t.openQuest(quest.title[lang])}
          onClick={() => {
            setQuestError((prev) => ({ ...prev, [quest.id]: undefined }));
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
            <span className="plan-reason-pill">{quest.reasonTag[lang]}</span>
            <span className="plan-proof-pill">
              {PROOF_MULTIPLIER[proof]}&times;
            </span>
            <span className="plan-psych-pill">{quest.psychTag[lang]}</span>
            {item && <span className="plan-proof-pill">+1 {ITEM_LABELS[item][lang]}</span>}
          </div>
          <h3>{quest.title[lang]}</h3>
          <p>{quest.subtitle[lang]}</p>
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
                  setQuestError((prev) => ({ ...prev, [quest.id]: undefined }));
                  setActiveQuestId(expanded ? null : quest.id);
                }}
              >
                {expanded ? t.collapse : <>{quest.promptQuestion ? t.answer : t.confirm} &rarr;</>}
              </button>
              {quest.targetHash && HASH_LABELS[quest.targetHash] && (
                <a className="plan-deep-link" href={quest.targetHash}>
                  {HASH_LABELS[quest.targetHash][lang]} &rarr;
                </a>
              )}
            </div>
          )}

          {expanded && (
            <div className="plan-complete-box">
              <label className="plan-proof-select">
                <span>{t.proof}</span>
                <select
                  className="ui-input"
                  value={proof}
                  onChange={(e) => setProofChoice((prev) => ({ ...prev, [quest.id]: e.target.value as ProofType }))}
                >
                  {PROOF_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label[lang]}
                    </option>
                  ))}
                </select>
              </label>

              {quest.promptQuestion && proof !== "self_check" ? (
                <label className="plan-rubric-field">
                  <span>{quest.promptQuestion[lang]}</span>
                  <textarea
                    className="ui-input plan-rubric-input"
                    rows={3}
                    placeholder={t.reflection}
                    value={draft}
                    onChange={(e) => {
                      setNoteDraft((prev) => ({ ...prev, [quest.id]: e.target.value }));
                      setQuestError((prev) => ({ ...prev, [quest.id]: undefined }));
                    }}
                  />
                </label>
              ) : (
                <label className="plan-rubric-field">
                  <span>{t.note}</span>
                  <input
                    type="text"
                    className="ui-input"
                    placeholder={t.notePlaceholder}
                    value={draft}
                    onChange={(e) => setNoteDraft((prev) => ({ ...prev, [quest.id]: e.target.value }))}
                  />
                </label>
              )}

              {liveRubric && (
                <p className={liveRubric.passed ? "plan-rubric-live pass" : "plan-rubric-live"}>
                  {t.expected}: <strong>{liveRubric.score}/100</strong> &middot; {liveRubric.feedback[lang]}
                </p>
              )}
              {questError[quest.id] && <p className="plan-quest-error" role="alert">{questError[quest.id]?.[lang]}</p>}

              <div className="plan-complete-actions">
                <Button
                  type="button"
                  disabled={submittingId === quest.id}
                  onClick={() => void submitQuest(quest)}
                >
                  {submittingId === quest.id ? t.scoring : t.complete(previewXp)}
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
      <SettingsBack />
      <header className="plan-header">
        <h1 id="weekly-plan-title">{t.title}</h1>
        <Button
          className="plan-hit plan-cheat"
          disabled={cheat !== "available"}
          onClick={() => {
            useCheatDay();
            setNotice({ en: "Cheat Day selected for today.", vi: "Đã chọn hôm nay là Cheat Day." });
          }}
        >
          <span>{cheat === "active" ? t.cheatOn : cheat === "used" ? t.cheatUsed : t.cheatDay}</span>
        </Button>
      </header>

      <div className="plan-tempo" role="group" aria-label={t.tempo}>
        {TEMPO_MODES.map((tempoMode) => (
          <Button className="plan-hit" key={tempoMode} aria-pressed={profile.tempoMode === tempoMode} onClick={() => act({ kind: "tempo_change", tempoMode })}>
            <span>
              {TEMPO_LABELS[tempoMode][lang]}
              {profile.tempoMode === tempoMode && <span aria-hidden="true"> {"\u2713"}</span>}
            </span>
          </Button>
        ))}
      </div>

      <Card className="plan-score-card">
        <div className="plan-score-head">
          <div>
            <p className="paper-kicker">{t.score}</p>
            <strong className="plan-score-num">{dailyScore.score}/100</strong>
          </div>
          <span className="plan-grade-pill" data-grade={dailyScore.grade}>
            {t.rank} {dailyScore.grade}
          </span>
        </div>
        <StatValue>
          <span>{t.mustDo} {dailyScore.breakdown.mustDo}/40</span>{" \u00b7 "}
          <span>{t.quota} {dailyScore.breakdown.quota}/30</span>{" \u00b7 "}
          <span>{t.balance} {dailyScore.breakdown.balance}/20</span>{" \u00b7 "}
          <span>WIS {dailyScore.breakdown.vow}/10</span>
        </StatValue>
      </Card>

      <Card className="plan-quota">
        <div className="plan-quota-head">
          <h2>{t.weeklyQuota}</h2>
          <Button
            className="plan-hit plan-cheat"
            disabled={today?.rest || noRestLeft}
            onClick={() => {
              act({ kind: "rest_day_activate", day: dayKey });
              setNotice({ en: "Today is a Rest Day: no stat rusts for it.", vi: "Hôm nay là Ngày nghỉ: không chỉ số nào bị gỉ vì hôm nay." });
            }}
          >
            <span>{today?.rest ? t.restOn : noRestLeft ? t.restUsed : t.restDay}</span>
          </Button>
        </div>
        <StatValue>
          <span>{t.exercise} {quota.physicalSessions.done}/{quota.physicalSessions.target}</span>{" \u00b7 "}
          <span>{t.focus} {Number((quota.focusMinutes.done / 60).toFixed(2))}/{quota.focusMinutes.target / 60}h</span>{" \u00b7 "}
          <span>{t.friends} {quota.friendTouchpoints.done}/{quota.friendTouchpoints.target}</span>{" \u00b7 "}
          <span>{t.rest} {quota.restDays.done}/{quota.restDays.target}</span>
        </StatValue>
      </Card>

      {onRankUpTest && ready.length > 0 && (
        <Card className="plan-rank">
          <strong>
            {t.testReady(`${ready[0].key} ${decimal(ready[0].value)}`)}
          </strong>
          <Button className="plan-hit" onClick={onRankUpTest} aria-label={t.openTest}>
            <span>{t.test} {"\u2192"}</span>
          </Button>
        </Card>
      )}

      <div className="plan-filter-bar" role="toolbar" aria-label={t.filter}>
        <div className="plan-filter-chips">
          <button
            type="button"
            className="plan-chip"
            aria-pressed={filter === "priority"}
            onClick={() => setFilter("priority")}
          >
            {t.priority(deck.mustDo.length)}
          </button>
          <button
            type="button"
            className="plan-chip"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            {t.all}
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
          &#8635; {t.reroll}
        </button>
      </div>

      <Card className="plan-checklist">
        <ul aria-label={t.quests}>{visibleQuests.map((quest) => renderQuestItem(quest))}</ul>
      </Card>

      <Card className="plan-mystery">
        {!mysteryOpen ? (
          <div className="plan-mystery-sealed">
            <div>
              <p className="paper-kicker">{t.mystery} &middot; CD7</p>
              <strong>{t.sealed}</strong>
            </div>
            <Button type="button" onClick={() => revealMysteryCard()}>
              {t.openCard}
            </Button>
          </div>
        ) : (
          <ul className="plan-mystery-open" aria-label={t.mysteryQuest}>
            {renderQuestItem(deck.mysteryCard)}
          </ul>
        )}
      </Card>

      <form className="plan-log" onSubmit={submitLog}>
        <TextField
          name="note"
          label={t.log}
          placeholder={t.logPlaceholder}
          required
          maxLength={200}
          onInput={(event) => event.currentTarget.setCustomValidity("")}
        />
        <Button className="plan-hit" type="submit">
          <span>{t.addLog}</span>
        </Button>
      </form>
      <p className="plan-sr" role="status">
        {notice?.[lang]}
      </p>
      {!isApp && <a className="plan-deep-link plan-reminder" href="#reminder">{reminder ? t.reminded(reminder) : t.remind} {"\u2192"}</a>}
      {error === "save" && (
        <p role="alert">
          {t.saveError} <Button onClick={() => void save()}>{t.retrySave}</Button>
        </p>
      )}
      {plan.logs.length > 0 && (
        <details className="plan-notes">
          <summary>{t.entries(plan.logs.length)}</summary>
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
