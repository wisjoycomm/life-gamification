"use client";

import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { evaluateCalibrationQuiz, type CalibrationQuiz, type CalibrationResult } from "../../core-engine/question-engine";
import { Button } from "../primitives";

const text = {
  en: { size: "8 questions \u00b7 8 stats", question: "Question", submit: "See my 8-stat result" },
  vi: { size: "8 câu \u00b7 8 trục", question: "Câu", submit: "Xem đánh giá 8 trục" },
};

/** The 8-axis quiz form, shared by Rank-Up and onboarding. All eight answers are required. */
export function CalibrationForm({ quiz, onResult }: { quiz: CalibrationQuiz; onResult: (result: CalibrationResult) => void }) {
  const lang = useLang();
  const t = text[lang];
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
        <strong>{quiz.title[lang]}</strong>
        <span className="paper-pill paper-sage">{t.size}</span>
      </div>
      {quiz.questions.map((q, idx) => (
        <fieldset className="rankup-question" key={q.id}>
          <legend>[{q.statKey}] {t.question} {idx + 1}: {q.prompt[lang]}</legend>
          <div className="rankup-options">
            {q.options?.map((option, optionIdx) => (
              <label className="rankup-option" key={optionIdx}>
                <input
                  type="radio" name={q.id} required checked={answers[q.id] === optionIdx}
                  onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optionIdx }))}
                />
                <span>{option.label[lang]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="rankup-quiz-actions"><Button type="submit">{t.submit}</Button></div>
    </form>
  );
}
