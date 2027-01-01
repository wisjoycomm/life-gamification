"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "../../config/language";
import { pactWaits, STAT_KEYS, type Profile, type StatKey } from "../../core-engine";
import {
  aiMayRead,
  evaluateHybridRubric,
  generateCalibrationQuiz,
  generateRankUpTrial,
  resolveHybridTrial,
  type CalibrationQuiz,
  type CalibrationResult,
  type RankUpTrial,
} from "../../core-engine/question-engine";
import { evaluateQuizAttempt, isRealAnswer, type AssessmentAnswer, type QuizAttemptResult, type RubricResult } from "../../core-engine/scoring";
import type { LangText } from "../../core-engine/text";
import { aiProvider, useAiHelp, useAiStore, watchAi } from "../../store/ai";
import { usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card } from "../primitives";
import { CalibrationForm } from "./calibration";
import { decimal, levelNumber, summarizeStats } from "../status/status-data";
import { newId } from "../../store/new-id";

const text = {
  en: {
    engine: "Trials & Assessment Engine", title: "Rank-Up Test & 8-Stat Assessment", quickCheck: "Quick 8-stat check",
    pick: "Choose a stat for the Rank-Up Test", official: "Raises the ceiling", practice: "Practice", pass: "Pass",
    question: "Question", hint: "Hint", placeholder: "Write a specific answer (a real action, what you noticed, the next step)...",
    submit: "Score the test", result: "Result", passed: "PASSED", failed: "NOT PASSED",
    aiOffer: "AI can write new questions and read your answer. Turn it on in Settings.", byApp: "Built-in questions", byAi: "Questions by AI", askAi: "New questions from AI", writing: "AI is writing\u2026", marking: "AI is reading\u2026",
    noneLeft: "AI is used up for today", markedByAi: "marked by AI",
    aiReads: "AI reads this answer. It gets the question and your answer, not who you are.", aiNever: "AI does not get this answer. It stays on this device.",
    missed: { questions: "AI did not reply, so the questions stay as they are.", marks: "AI did not reply, so the app marked your answer by its own rules." },
    readiness: "Overall readiness", first: "3 stats to train first",
    levelUp: "Rank-Up & Level Up", reached: (level: number) => `Level ${level} Reached`,
    gates: "Anti-imbalance gates met", sum: "8-Stat Sum", floor: "Min Floor",
    active: "Lv.3+ Active: Weekly Quota enabled \u00b7 True Demotion ON", claim: "Claim & Continue",
    demotion: "True Demotion + Comeback Pact", demoted: "Demoted", pact: "Comeback Pact",
    lowest: (stat: string, value: string) => `Lowest stat: ${stat} at ${value}. Recovery XP applies while the pact is active.`,
    pactActive: "Comeback Pact Active (Octalysis CD8\u2192CD2)",
    memory: (multiplier: number, until?: string) => `Muscle Memory: ${multiplier}x Recovery XP ${until ? `until ${until}` : "for 3 days from your next activity"}`,
    reclaim: (level: number) => `Reclaim Lv.${level} by meeting both level gates`,
    recover: (multiplier: number) => `Start Recovery Session (${multiplier}x XP)`, back: "Back to Status",
  },
  vi: {
    engine: "Bài thi & Đánh giá", title: "Bài thi Rank-Up & Đánh giá 8 trục", quickCheck: "Đánh giá nhanh 8 trục",
    pick: "Chọn trục thi Rank-Up", official: "Mở trần chính thức", practice: "Luyện tập", pass: "Đạt",
    question: "Câu", hint: "Gợi ý", placeholder: "Nhập câu trả lời cụ thể (hành động thực tế, nhận xét, bước tiếp theo)...",
    submit: "Chấm điểm bài thi", result: "Kết quả", passed: "ĐẠT", failed: "CHƯA ĐẠT",
    aiOffer: "AI có thể viết câu hỏi mới và đọc câu trả lời của bạn. Bật trong Cài đặt.", byApp: "Câu hỏi có sẵn", byAi: "Câu hỏi do AI viết", askAi: "Câu hỏi mới từ AI", writing: "AI đang viết\u2026", marking: "AI đang đọc\u2026",
    noneLeft: "Hôm nay đã dùng hết lượt AI", markedByAi: "AI chấm",
    aiReads: "AI sẽ đọc câu trả lời này. AI chỉ nhận câu hỏi và câu trả lời, không biết bạn là ai.", aiNever: "AI không nhận câu trả lời này. Câu trả lời ở lại trên máy của bạn.",
    missed: { questions: "AI không trả lời, nên câu hỏi giữ nguyên.", marks: "AI không trả lời, nên app đã tự chấm theo luật của app." },
    readiness: "Tổng điểm sẵn sàng", first: "3 trục nên ưu tiên trước",
    levelUp: "Rank-Up & Lên Level", reached: (level: number) => `Đã đạt Level ${level}`,
    gates: "Đã qua các cổng chống lệch", sum: "Tổng 8 chỉ số", floor: "Chỉ số thấp nhất",
    active: "Từ Lv.3: có quota tuần \u00b7 có thể tụt Level", claim: "Nhận & Tiếp tục",
    demotion: "Tụt Level + Giao ước trở lại", demoted: "Tụt Level", pact: "Giao ước trở lại",
    lowest: (stat: string, value: string) => `Chỉ số thấp nhất: ${stat}, đang ở ${value}. XP hồi phục có tác dụng khi giao ước còn hiệu lực.`,
    pactActive: "Giao ước trở lại đang có hiệu lực (Octalysis CD8\u2192CD2)",
    memory: (multiplier: number, until?: string) => `Trí nhớ cơ bắp: XP hồi phục x${multiplier} ${until ? `đến ${until}` : "trong 3 ngày, tính từ hoạt động tiếp theo"}`,
    reclaim: (level: number) => `Lấy lại Lv.${level} khi đạt cả hai cổng Level`,
    recover: (multiplier: number) => `Bắt đầu phiên hồi phục (XP x${multiplier})`, back: "Về Trạng thái",
  },
};

/** The server takes no longer answer for AI to read (server/internal/api/ai.go). */
const ANSWER_LENGTH = 2000;

export function RankUp({ profile }: { profile: Profile }) {
  const lang = useLang();
  const t = text[lang];
  const { lowest, sum, ready } = summarizeStats(profile);
  const pact = profile.comebackPact;
  const waits = pactWaits(profile);
  const recovery = pact?.active && (waits || Date.parse(pact.expiresAt) > Date.now()) ? pact : null;
  const earned = !recovery && profile.level >= 2 && lowest.value >= profile.level && sum >= 18 + (profile.level - 2) * 8;

  const dispatch = useStore((s) => s.dispatch);
  const hasEngine = useStore((s) => Boolean(s.engine));

  const [trial, setTrial] = useState<RankUpTrial | null>(() =>
    ready.length > 0 ? generateRankUpTrial(ready[0].key, ready[0].rankCeiling, 0) : null,
  );
  const [calibration, setCalibration] = useState<CalibrationQuiz | null>(null);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [rubricAnswers, setRubricAnswers] = useState<Record<string, string>>({});
  const [attemptResult, setAttemptResult] = useState<QuizAttemptResult | null>(null);
  const [calibrationResult, setCalibrationResult] = useState<CalibrationResult | null>(null);
  const [unlockNotice, setUnlockNotice] = useState<LangText | null>(null);
  const [seedNonce, setSeedNonce] = useState(1);
  const setPlayer = usePlanStore((state) => state.setPlayer);

  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const aiOn = useAiHelp();
  const offer = useAiStore(({ data }) => data?.available ? data : undefined);
  const ai = aiOn ? offer : undefined;
  const [waiting, setWaiting] = useState<"writing" | "marking">();
  const [missed, setMissed] = useState<"questions" | "marks">();
  /** Counts what the player asks for, so an answer for a test that they have left is dropped. */
  const turn = useRef(0);
  /** AI marks by question and answer: the same answer is not worth another call. */
  const marked = useRef(new Map<string, RubricResult>());
  useEffect(() => signedIn ? watchAi() : undefined, [signedIn]);

  function open(nextTrial: RankUpTrial | null, quiz: CalibrationQuiz | null) {
    turn.current++;
    setSeedNonce((n) => n + 1);
    setTrial(nextTrial);
    setCalibration(quiz);
    setCalibrationResult(null);
    setAttemptResult(null);
    setUnlockNotice(null);
    setMcqAnswers({});
    setRubricAnswers({});
    setWaiting(undefined);
    setMissed(undefined);
  }
  const startTrial = (statKey: StatKey) => open(generateRankUpTrial(statKey, profile.stats[statKey].rankCeiling, seedNonce), null);
  const startCalibration = () => open(null, generateCalibrationQuiz(seedNonce));

  async function askForQuestions() {
    if (!trial) return;
    const mine = ++turn.current;
    setWaiting("writing");
    setMissed(undefined);
    const next = await resolveHybridTrial(trial.statKey, profile.stats[trial.statKey].rankCeiling, seedNonce, aiProvider);
    if (mine !== turn.current) return;
    if (next.source === "ai") return open(next, null);
    setWaiting(undefined);
    setMissed("questions");
  }

  async function submitTrial() {
    if (!trial) return;
    const mine = ++turn.current;
    setMissed(undefined);
    const written = trial.questions.find(({ kind }) => kind === "rubric");
    const answer = (written && rubricAnswers[written.id]) ?? "";
    let mark = marked.current.get(`${written?.id} ${answer}`);
    if (!mark && written && ai?.left && aiMayRead(trial.statKey) && isRealAnswer(answer)) {
      setWaiting("marking");
      mark = await evaluateHybridRubric(written, answer, aiProvider);
      if (mine !== turn.current) return;
      setWaiting(undefined);
      if (mark.source === "ai") marked.current.set(`${written.id} ${answer}`, mark);
      else setMissed("marks");
    }
    const answers: AssessmentAnswer[] = trial.questions.map((q) =>
      q.kind === "mcq"
        ? { questionId: q.id, kind: "mcq", selectedIndex: mcqAnswers[q.id] ?? -1 }
        : { questionId: q.id, kind: "rubric", text: rubricAnswers[q.id] ?? "" },
    );
    const res = evaluateQuizAttempt(trial.questions, answers, written && mark && new Map([[written.id, mark]]));
    setAttemptResult(res);

    const lockedStat = profile.stats[trial.statKey].rankLocked;
    if (res.passed && lockedStat && hasEngine) {
      try {
        await dispatch({
          clientEventId: newId(),
          occurredAt: new Date().toISOString(),
          kind: "rank_up_attempt",
          statKey: trial.statKey,
          sessionId: trial.id,
          score: res.pct,
        });
        const ceiling = decimal(trial.targetCeiling + 1);
        setUnlockNotice({
          en: `${trial.statKey} ceiling unlocked! It goes up to ${ceiling}.`,
          vi: `Đã mở khóa trần ${trial.statKey}! Trần tăng lên ${ceiling}.`,
        });
      } catch {
        setUnlockNotice({
          en: "You passed, but this device could not save it. Try again.",
          vi: "Bạn đã đạt nhưng chưa lưu được trên máy này. Hãy thử lại.",
        });
      }
    } else if (res.passed) {
      setUnlockNotice(lockedStat
        ? { en: "You are past the ceiling.", vi: "Bạn đã vượt trần." }
        : { en: "Good practice. The ceiling does not change.", vi: "Luyện tập tốt. Trần không thay đổi." });
    } else {
      setUnlockNotice(null);
    }
  }

  return (
    <div className="rankup-screen">
      <Card className="rankup-trial">
        <div className="rankup-trial-head">
          <div>
            <p className="paper-kicker">{t.engine}</p>
            <h2>{t.title}</h2>
          </div>
          <Button type="button" className="paper-secondary" onClick={startCalibration}>
            {t.quickCheck}
          </Button>
        </div>

        <div className="rankup-axis-pick" role="group" aria-label={t.pick}>
          {STAT_KEYS.map((key) => {
            const locked = profile.stats[key].rankLocked;
            const selected = trial?.statKey === key && !calibration;
            return (
              <button
                key={key}
                type="button"
                className="rankup-axis-btn"
                data-locked={locked || undefined}
                aria-pressed={selected}
                onClick={() => startTrial(key)}
              >
                {key} {locked ? "\u26a1" : ""}
              </button>
            );
          })}
        </div>

        {trial && (
          <div className="rankup-quiz-body">
            <div className="rankup-quiz-meta">
              <strong>{trial.title[lang]}</strong>
              <span className="paper-pill paper-indigo">
                {profile.stats[trial.statKey].rankLocked ? t.official : t.practice} &middot; {t.pass} &ge; {trial.passingPct}%
              </span>
            </div>
            {offer && !aiOn && <p className="rankup-hint"><a href="#ai">{t.aiOffer}</a></p>}
            {ai && (
              <div className="rankup-ai">
                <p className="rankup-hint" role="status">{missed === "questions" ? t.missed.questions : trial.source === "ai" ? t.byAi : t.byApp}</p>
                <Button type="button" className="paper-secondary" disabled={waiting !== undefined || ai.left === 0} onClick={() => void askForQuestions()}>
                  {waiting === "writing" ? t.writing : ai.left > 0 ? t.askAi : t.noneLeft}
                </Button>
              </div>
            )}

            {trial.questions.map((q, idx) => (
              <fieldset className="rankup-question" key={q.id} disabled={waiting !== undefined}>
                <legend>
                  {t.question} {idx + 1}: {q.prompt[lang]}
                </legend>
                {q.kind === "mcq" && q.options ? (
                  <div className="rankup-options">
                    {q.options.map((opt, optIdx) => (
                      <label className="rankup-option" key={optIdx}>
                        <input
                          type="radio"
                          name={q.id}
                          checked={mcqAnswers[q.id] === optIdx}
                          onChange={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        />
                        <span>{opt.label[lang]}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="rankup-rubric-wrap">
                    {q.hint && <p className="rankup-hint">{t.hint}: {q.hint[lang]}</p>}
                    <textarea
                      className="ui-input rankup-textarea"
                      rows={3}
                      maxLength={ANSWER_LENGTH}
                      aria-label={q.prompt[lang]}
                      placeholder={t.placeholder}
                      value={rubricAnswers[q.id] ?? ""}
                      onChange={(e) => setRubricAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    />
                    {ai && ai.left > 0 && <p className="rankup-hint">{aiMayRead(q.statKey) ? t.aiReads : t.aiNever}</p>}
                  </div>
                )}
                {attemptResult?.perQuestion[idx] && (
                  <p className={attemptResult.perQuestion[idx].passed ? "rankup-q-feedback pass" : "rankup-q-feedback fail"}>
                    {attemptResult.perQuestion[idx].score}/100{attemptResult.perQuestion[idx].rubric?.source === "ai" && ` (${t.markedByAi})`} &middot; {attemptResult.perQuestion[idx].feedback[lang]}
                  </p>
                )}
              </fieldset>
            ))}

            <div className="rankup-quiz-actions">
              <Button type="button" disabled={waiting !== undefined} onClick={() => void submitTrial()}>
                {waiting === "marking" ? t.marking : t.submit}
              </Button>
            </div>

            {attemptResult && (
              <div className={attemptResult.passed ? "rankup-result pass" : "rankup-result fail"} role="status">
                <strong>
                  {t.result}: {attemptResult.pct}% ({attemptResult.passed ? t.passed : t.failed})
                </strong>
                {missed === "marks" && <p>{t.missed.marks}</p>}
                {unlockNotice && <p>{unlockNotice[lang]}</p>}
              </div>
            )}
          </div>
        )}

        {calibration && (
          <div>
            <CalibrationForm key={calibration.id} quiz={calibration} onResult={(result) => { setCalibrationResult(result); setPlayer({ focusAxes: result.recommendedFocusAxes }); }} />
            {calibrationResult && (
              <div className="rankup-result pass" role="status">
                <strong>{t.readiness}: {calibrationResult.overallPct}%</strong>
                <p>{t.first}: {calibrationResult.recommendedFocusAxes.join(" · ")}</p>
              </div>
            )}
          </div>
        )}
      </Card>

      {earned && (
        <Card className="rankup-cert">
          <p className="paper-kicker paper-pill paper-sage">{t.levelUp}</p>
          <div className="rankup-seal" aria-hidden="true">
            {levelNumber(profile.level)}
          </div>
          <h1>{t.reached(profile.level)}</h1>
          <p className="rankup-sub">
            LV. {levelNumber(profile.level - 1)} &rarr; LV. {levelNumber(profile.level)}
          </p>
          <ul className="rankup-checks">
            <li>&#10003; {t.gates}</li>
            <li>&#10003; {t.sum}: {decimal(sum)} / {decimal(18 + (profile.level - 2) * 8)}</li>
            <li>&#10003; {t.floor}: {decimal(lowest.value)} / {decimal(profile.level)}</li>
          </ul>
          {profile.level >= 3 && <p className="rankup-note">{t.active}</p>}
          <ButtonLink href="#status" className="rankup-claim">{t.claim}</ButtonLink>
        </Card>
      )}
      {recovery && (
        <Card className="rankup-demotion">
          <p className="paper-kicker paper-pill paper-brick">{t.demotion}</p>
          <h2>
            {recovery.targetLevel > profile.level
              ? <>{t.demoted}: Lv. {levelNumber(recovery.targetLevel)} &rarr; Lv. {levelNumber(profile.level)}</>
              : t.pact}
          </h2>
          <p>{t.lowest(lowest.key, decimal(lowest.value))}</p>
          <div className="rankup-pact paper-ochre">
            <p className="paper-kicker">{t.pactActive}</p>
            <ul>
              <li>{t.memory(recovery.multiplier, waits ? undefined : new Date(recovery.expiresAt).toLocaleString(lang))}</li>
              <li>{t.reclaim(recovery.targetLevel)}</li>
            </ul>
          </div>
          <ButtonLink href="#focus" className="rankup-recovery">{t.recover(recovery.multiplier)}</ButtonLink>
          <ButtonLink href="#status" className="rankup-back">{t.back}</ButtonLink>
        </Card>
      )}
    </div>
  );
}
