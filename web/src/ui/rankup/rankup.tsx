"use client";

import { useState } from "react";
import { useLang } from "../../config/language";
import { pactWaits, STAT_KEYS, type Profile, type StatKey } from "../../core-engine";
import {
  generateCalibrationQuiz,
  generateRankUpTrial,
  type CalibrationQuiz,
  type CalibrationResult,
  type RankUpTrial,
} from "../../core-engine/question-engine";
import { evaluateQuizAttempt, type AssessmentAnswer, type QuizAttemptResult } from "../../core-engine/scoring";
import type { LangText } from "../../core-engine/text";
import { useStore } from "../../store/store";
import { Button, ButtonLink, Card } from "../primitives";
import { CalibrationForm } from "./calibration";
import { decimal, levelNumber, summarizeStats } from "../status/status-data";

const text = {
  en: {
    engine: "Trials & Assessment Engine", title: "Rank-Up Test & 8-Stat Assessment", quickCheck: "Quick 8-stat check",
    pick: "Choose a stat for the Rank-Up Test", official: "Raises the ceiling", practice: "Practice", pass: "Pass",
    question: "Question", hint: "Hint", placeholder: "Write a specific answer (a real action, what you noticed, the next step)...",
    submit: "Score the test", result: "Result", passed: "PASSED", failed: "NOT PASSED",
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

  function startTrial(statKey: StatKey) {
    const stat = profile.stats[statKey];
    const nextTrial = generateRankUpTrial(statKey, stat.rankCeiling, seedNonce);
    setSeedNonce((n) => n + 1);
    setCalibration(null);
    setCalibrationResult(null);
    setAttemptResult(null);
    setUnlockNotice(null);
    setMcqAnswers({});
    setRubricAnswers({});
    setTrial(nextTrial);
  }

  function startCalibration() {
    const quiz = generateCalibrationQuiz(seedNonce);
    setSeedNonce((n) => n + 1);
    setTrial(null);
    setAttemptResult(null);
    setCalibrationResult(null);
    setUnlockNotice(null);
    setMcqAnswers({});
    setRubricAnswers({});
    setCalibration(quiz);
  }

  async function submitTrial() {
    if (!trial) return;
    const answers: AssessmentAnswer[] = trial.questions.map((q) =>
      q.kind === "mcq"
        ? { questionId: q.id, kind: "mcq", selectedIndex: mcqAnswers[q.id] ?? -1 }
        : { questionId: q.id, kind: "rubric", text: rubricAnswers[q.id] ?? "" },
    );
    const res = evaluateQuizAttempt(trial.questions, answers);
    setAttemptResult(res);

    const lockedStat = profile.stats[trial.statKey].rankLocked;
    if (res.passed && lockedStat && hasEngine) {
      try {
        await dispatch({
          clientEventId: crypto.randomUUID(),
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

            {trial.questions.map((q, idx) => (
              <fieldset className="rankup-question" key={q.id}>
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
                      placeholder={t.placeholder}
                      value={rubricAnswers[q.id] ?? ""}
                      onChange={(e) => setRubricAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    />
                  </div>
                )}
                {attemptResult?.perQuestion[idx] && (
                  <p className={attemptResult.perQuestion[idx].passed ? "rankup-q-feedback pass" : "rankup-q-feedback fail"}>
                    {attemptResult.perQuestion[idx].score}/100 &middot; {attemptResult.perQuestion[idx].feedback[lang]}
                  </p>
                )}
              </fieldset>
            ))}

            <div className="rankup-quiz-actions">
              <Button type="button" onClick={() => void submitTrial()}>
                {t.submit}
              </Button>
            </div>

            {attemptResult && (
              <div className={attemptResult.passed ? "rankup-result pass" : "rankup-result fail"} role="status">
                <strong>
                  {t.result}: {attemptResult.pct}% ({attemptResult.passed ? t.passed : t.failed})
                </strong>
                {unlockNotice && <p>{unlockNotice[lang]}</p>}
              </div>
            )}
          </div>
        )}

        {calibration && (
          <div>
            <CalibrationForm key={calibration.id} quiz={calibration} onResult={setCalibrationResult} />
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
