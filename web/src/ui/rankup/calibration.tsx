"use client";

import { useState, type FormEvent } from "react";
import { evaluateCalibrationQuiz, type CalibrationQuiz, type CalibrationResult } from "../../core-engine/question-engine";
import { Button } from "../primitives";

/** The 8-axis quiz form, shared by Rank-Up and onboarding. All eight answers are required. */
export function CalibrationForm({ quiz, onResult }: { quiz: CalibrationQuiz; onResult: (result: CalibrationResult) => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  function submit(event: FormEvent) {
    event.preventDefault();
    onResult(evaluateCalibrationQuiz(quiz, quiz.questions.map((q) => ({
      questionId: q.id, kind: "mcq", selectedIndex: answers[q.id] ?? -1,
    }))));
  }
  return (
    <form className="rankup-quiz-body" onSubmit={submit}>
      <div className="rankup-quiz-meta">
        <strong>{quiz.title}</strong>
        <span className="paper-pill paper-sage">8 câu &middot; 8 trục</span>
      </div>
      {quiz.questions.map((q, idx) => (
        <fieldset className="rankup-question" key={q.id}>
          <legend>[{q.statKey}] Câu {idx + 1}: {q.prompt}</legend>
          <div className="rankup-options">
            {q.options?.map((option, optionIdx) => (
              <label className="rankup-option" key={optionIdx}>
                <input
                  type="radio" name={q.id} required checked={answers[q.id] === optionIdx}
                  onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optionIdx }))}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="rankup-quiz-actions"><Button type="submit">Xem đánh giá 8 trục</Button></div>
    </form>
  );
}
