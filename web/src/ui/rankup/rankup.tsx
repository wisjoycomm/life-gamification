"use client";

import { useState } from "react";
import { STAT_KEYS, type Profile, type StatKey } from "../../core-engine";
import {
  generateCalibrationQuiz,
  generateRankUpTrial,
  type CalibrationQuiz,
  type CalibrationResult,
  type RankUpTrial,
} from "../../core-engine/question-engine";
import { evaluateQuizAttempt, type AssessmentAnswer, type QuizAttemptResult } from "../../core-engine/scoring";
import { useStore } from "../../store/store";
import { Button, ButtonLink, Card } from "../primitives";
import { CalibrationForm } from "./calibration";
import { decimal, levelNumber, summarizeStats } from "../status/status-data";

export function RankUp({ profile }: { profile: Profile }) {
  const { lowest, sum, ready } = summarizeStats(profile);
  const pact = profile.comebackPact;
  const recovery = pact?.active && Date.parse(pact.expiresAt) > Date.now() ? pact : null;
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
  const [unlockNotice, setUnlockNotice] = useState("");
  const [seedNonce, setSeedNonce] = useState(1);

  function startTrial(statKey: StatKey) {
    const stat = profile.stats[statKey];
    const nextTrial = generateRankUpTrial(statKey, stat.rankCeiling, seedNonce);
    setSeedNonce((n) => n + 1);
    setCalibration(null);
    setCalibrationResult(null);
    setAttemptResult(null);
    setUnlockNotice("");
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
    setUnlockNotice("");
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
        setUnlockNotice(`Đã mở khóa trần ${trial.statKey}! Ceiling tăng lên ${(trial.targetCeiling + 1).toFixed(1)}.`);
      } catch {
        setUnlockNotice("Đạt bài test nhưng chưa cập nhật được trạng thái local.");
      }
    } else if (res.passed) {
      setUnlockNotice(`Đạt ${res.pct}%! ${lockedStat ? "Hoàn tất vượt ngưỡng." : "Chế độ luyện tập đã ghi nhận."}`);
    } else {
      setUnlockNotice("");
    }
  }

  return (
    <div className="rankup-screen">
      <Card className="rankup-trial">
        <div className="rankup-trial-head">
          <div>
            <p className="paper-kicker">Trials &amp; Assessment Engine</p>
            <h2>Kiểm tra Vượt ngưỡng &amp; Đánh giá 8 trục</h2>
          </div>
          <Button type="button" className="paper-secondary" onClick={startCalibration}>
            Đánh giá nhanh 8 trục
          </Button>
        </div>

        <div className="rankup-axis-pick" role="group" aria-label="Chọn trục thi Rank-Up">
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
              <strong>{trial.title}</strong>
              <span className="paper-pill paper-indigo">
                {profile.stats[trial.statKey].rankLocked ? "Mở trần chính thức" : "Luyện tập"} &middot; Đạt &ge; {trial.passingPct}%
              </span>
            </div>

            {trial.questions.map((q, idx) => (
              <fieldset className="rankup-question" key={q.id}>
                <legend>
                  Câu {idx + 1}: {q.prompt}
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
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="rankup-rubric-wrap">
                    {q.hint && <p className="rankup-hint">Gợi ý: {q.hint}</p>}
                    <textarea
                      className="ui-input rankup-textarea"
                      rows={3}
                      placeholder="Nhập câu trả lời cụ thể (hành động thực tế, nhận xét, bước tiếp theo)..."
                      value={rubricAnswers[q.id] ?? ""}
                      onChange={(e) => setRubricAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    />
                  </div>
                )}
                {attemptResult?.perQuestion[idx] && (
                  <p className={attemptResult.perQuestion[idx].passed ? "rankup-q-feedback pass" : "rankup-q-feedback fail"}>
                    {attemptResult.perQuestion[idx].score}/100 &middot; {attemptResult.perQuestion[idx].feedback}
                  </p>
                )}
              </fieldset>
            ))}

            <div className="rankup-quiz-actions">
              <Button type="button" onClick={() => void submitTrial()}>
                Chấm điểm bài thi
              </Button>
            </div>

            {attemptResult && (
              <div className={attemptResult.passed ? "rankup-result pass" : "rankup-result fail"} role="status">
                <strong>
                  Kết quả: {attemptResult.pct}% ({attemptResult.passed ? "ĐẠT" : "CHƯA ĐẠT"})
                </strong>
                {unlockNotice && <p>{unlockNotice}</p>}
              </div>
            )}
          </div>
        )}

        {calibration && (
          <div>
            <CalibrationForm key={calibration.id} quiz={calibration} onResult={setCalibrationResult} />
            {calibrationResult && (
              <div className="rankup-result pass" role="status">
                <strong>Tổng điểm sẵn sàng: {calibrationResult.overallPct}%</strong>
                <p>3 trục nên ưu tiên trước: {calibrationResult.recommendedFocusAxes.join(" · ")}</p>
              </div>
            )}
          </div>
        )}
      </Card>

      {earned && (
        <Card className="rankup-cert">
          <p className="paper-kicker paper-pill paper-sage">Rank-Up &amp; Level Up</p>
          <div className="rankup-seal" aria-hidden="true">
            {levelNumber(profile.level)}
          </div>
          <h1>Level {profile.level} Reached</h1>
          <p className="rankup-sub">
            LV. {levelNumber(profile.level - 1)} &rarr; LV. {levelNumber(profile.level)}
          </p>
          <ul className="rankup-checks">
            <li>&#10003; Anti-imbalance gates met</li>
            <li>&#10003; 8-Stat Sum: {decimal(sum)} / {decimal(18 + (profile.level - 2) * 8)}</li>
            <li>&#10003; Min Floor: {decimal(lowest.value)} / {decimal(profile.level)}</li>
          </ul>
          {profile.level >= 3 && <p className="rankup-note">Lv.3+ Active: Weekly Quota enabled &middot; True Demotion ON</p>}
          <ButtonLink href="#status" className="rankup-claim">Claim &amp; Continue</ButtonLink>
        </Card>
      )}
      {recovery && (
        <Card className="rankup-demotion">
          <p className="paper-kicker paper-pill paper-brick">True Demotion + Comeback Pact</p>
          <h2>
            {recovery.targetLevel > profile.level
              ? <>Demoted: Lv. {levelNumber(recovery.targetLevel)} &rarr; Lv. {levelNumber(profile.level)}</>
              : "Comeback Pact"}
          </h2>
          <p>Lowest stat: {lowest.key} at {decimal(lowest.value)}. Recovery XP applies while the pact is active.</p>
          <div className="rankup-pact paper-ochre">
            <p className="paper-kicker">Comeback Pact Active (Octalysis CD8&rarr;CD2)</p>
            <ul>
              <li>Muscle Memory: {recovery.multiplier}x Recovery XP until {new Date(recovery.expiresAt).toLocaleString()}</li>
              <li>Reclaim Lv.{recovery.targetLevel} by meeting both level gates</li>
            </ul>
          </div>
          <ButtonLink href="#focus" className="rankup-recovery">Start Recovery Session ({recovery.multiplier}x XP)</ButtonLink>
          <ButtonLink href="#status" className="rankup-back">Back to Status</ButtonLink>
        </Card>
      )}
    </div>
  );
}
