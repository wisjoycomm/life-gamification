import { create } from "zustand";
import { useLang } from "../config/language";
import { readAiAssistConfig, saveAiAssistConfig, type QuestionAIProvider } from "../core-engine/question-engine";
import { ANSWER_PASS } from "../core-engine/scoring";
import type { LangText } from "../core-engine/text";
import { createRemote } from "./remote";
import { api, ApiError } from "./syncWorker";
import { newId } from "./new-id";

/** What AI can do for this player today (server/internal/api/ai.go). */
export interface Ai {
  /** False: this server has no AI. */
  available: boolean;
  /** Calls that are left today, and how many there are in a day. A day begins at 00:00 UTC. */
  left: number;
  limit: number;
}

function readAi(reply: unknown): Ai {
  const { available, left = 0, limit = 0 } = (reply ?? {}) as Partial<Ai>;
  if (typeof available !== "boolean") throw new ApiError(0);
  return { available, left, limit };
}

const { use, ask, forget } = createRemote(() => "ai", readAi);
export const useAiStore = use;
export const loadAi = () => void ask();
/** Call while a screen shows it and the player is signed in. Returns a stop function. */
export function watchAi() {
  loadAi();
  return forget;
}

/** Whether the player lets AI help. This holds for one device, and a backup leaves it out. */
export const useAiHelp = create<boolean>(() => readAiAssistConfig().enabled);
export function setAiHelp(enabled: boolean) {
  saveAiAssistConfig({ enabled });
  useAiHelp.setState(enabled, true);
}

/** The model writes in the language on screen only, so its text stands for both. */
function written(text: unknown): LangText {
  if (typeof text !== "string" || !text) throw new ApiError(0);
  return { en: text, vi: text };
}
async function call(op: "test" | "marks", body: object) {
  try {
    return await api(`ai/${op}`, { ...body, lang: useLang.getState() });
  } finally {
    loadAi(); // One call fewer is left.
  }
}

/** Asks through the account server. Whatever goes wrong here, the app goes on with its own questions and marks. */
export const aiProvider: QuestionAIProvider = {
  async generateQuestions(stat, level) {
    const { questions } = await call("test", { stat, level }) as {
      questions: { kind: "mcq" | "rubric"; prompt: string; hint?: string; options?: { label: string; score: number }[] }[];
    };
    const id = newId();
    return questions.map(({ kind, prompt, hint, options }, n) => ({
      id: `ai:${id}:${n}`, statKey: stat, kind, prompt: written(prompt),
      ...(kind === "mcq" ? { options: options!.map(({ label, score }) => ({ label: written(label), score })) } : { hint: written(hint) }),
    }));
  },
  async evaluateRubric({ statKey, prompt }, answer) {
    const { feedback, ...criteria } = await call("marks", { stat: statKey, question: prompt[useLang.getState()], answer }) as {
      specificity: number; insight: number; nextStep: number; feedback: string;
    };
    const score = criteria.specificity + criteria.insight + criteria.nextStep;
    return { source: "ai", score, passed: score >= ANSWER_PASS, quality: score / 100, criteria, feedback: written(feedback) };
  },
};
