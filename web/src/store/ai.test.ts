import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLang } from "../config/language";
import { evaluateHybridRubric, readAiAssistConfig, resolveHybridTrial } from "../core-engine/question-engine";
import { aiProvider, setAiHelp, useAiHelp, useAiStore, watchAi } from "./ai";

const answer = "I read 20 pages because the talk is on Friday, and tomorrow I will write down three questions.";
const offer = { available: true, left: 19, limit: 20 };
const written = {
  questions: [
    { kind: "mcq", prompt: "One?", options: [{ label: "poor", score: 0 }, { label: "best", score: 1 }, { label: "fair", score: 0.5 }] },
    { kind: "mcq", prompt: "Two?", options: [{ label: "best", score: 1 }, { label: "fair", score: 0.5 }, { label: "poor", score: 0 }] },
    { kind: "rubric", prompt: "Three?", hint: "Say what you did." },
  ],
};
let answers: Record<string, [status: number, reply?: unknown]>;
let calls: [path: string, body?: unknown][];

beforeEach(() => {
  calls = [];
  answers = { ai: [200, offer] };
  useLang.setState("vi", true);
  const kept = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1/", ""), body = init?.body && JSON.parse(init.body as string);
    calls.push(body ? [path, body] : [path]);
    const [status, data] = answers[path];
    return new Response(JSON.stringify(data ?? null), { status });
  });
});
afterEach(() => {
  setAiHelp(false);
  useAiStore.setState({ data: undefined, busy: false, failed: false });
  vi.unstubAllGlobals();
});

it("knows a server without AI from one that does not answer, and from any other page", async () => {
  const show = async (status: number, data?: unknown) => {
    answers.ai = [status, data];
    const stop = watchAi();
    await vi.waitFor(() => { const { failed, data } = useAiStore.getState(); expect(failed || data).toBeTruthy(); });
    const { failed, data: seen } = useAiStore.getState();
    stop();
    expect(useAiStore.getState().data).toBeUndefined();
    return failed ? "failed" : seen;
  };
  expect(await show(200, offer)).toEqual(offer);
  expect(await show(200, { available: false, left: 0, limit: 0 })).toEqual({ available: false, left: 0, limit: 0 });
  expect(await show(503)).toBe("failed");
  expect(await show(200, "<html>Please pay for the Wi-Fi</html>")).toBe("failed");
});

it("asks for nothing until the player turns it on, and remembers that on this device", async () => {
  expect((await resolveHybridTrial("INT", 3, 0, aiProvider)).source).toBe("offline");
  expect((await evaluateHybridRubric((await resolveHybridTrial("INT", 3)).questions[2], answer, aiProvider)).source).toBeUndefined();
  expect(calls).toEqual([]);
  setAiHelp(true);
  expect(useAiHelp.getState()).toBe(true);
  expect(readAiAssistConfig()).toEqual({ enabled: true });
  setAiHelp(false);
  expect(readAiAssistConfig()).toEqual({ enabled: false });
});

it("puts the questions of the model into a test, and sends only the stat, its level and the language", async () => {
  setAiHelp(true);
  answers["ai/test"] = [200, written];
  const trial = await resolveHybridTrial("INT", 3, 7, aiProvider);
  expect(trial).toMatchObject({ source: "ai", statKey: "INT", targetCeiling: 3, passingPct: 75 });
  expect(trial.questions.map(({ kind, prompt, hint, optionScores }) => ({ kind, prompt, hint, optionScores }))).toEqual([
    { kind: "mcq", prompt: { en: "One?", vi: "One?" }, hint: undefined, optionScores: [0, 1, 0.5] },
    { kind: "mcq", prompt: { en: "Two?", vi: "Two?" }, hint: undefined, optionScores: [1, 0.5, 0] },
    { kind: "rubric", prompt: { en: "Three?", vi: "Three?" }, hint: { en: "Say what you did.", vi: "Say what you did." }, optionScores: undefined },
  ]);
  expect(new Set(trial.questions.map(({ id }) => id)).size).toBe(3);
  // Then it asks how many calls are left.
  await vi.waitFor(() => expect(useAiStore.getState().data).toEqual(offer));
  expect(calls).toEqual([["ai/test", { stat: "INT", level: 3, lang: "vi" }], ["ai"]]);
});

it("adds up the marks of the model, and sends only the stat, the question, the answer and the language", async () => {
  setAiHelp(true);
  const [, , question] = (await resolveHybridTrial("INT", 3)).questions;
  answers["ai/marks"] = [200, { specificity: 40, insight: 10, nextStep: 10, feedback: "Rõ ràng." }];
  expect(await evaluateHybridRubric(question, answer, aiProvider)).toEqual({
    source: "ai", score: 60, passed: true, quality: 0.6, criteria: { specificity: 40, insight: 10, nextStep: 10 }, feedback: { en: "Rõ ràng.", vi: "Rõ ràng." },
  });
  answers["ai/marks"] = [200, { specificity: 20, insight: 10, nextStep: 20, feedback: "Thêm số liệu." }];
  expect(await evaluateHybridRubric(question, answer, aiProvider)).toMatchObject({ source: "ai", score: 50, passed: false });
  expect(calls.filter(([path]) => path !== "ai")[0]).toEqual(["ai/marks", { stat: "INT", question: question.prompt.vi, answer, lang: "vi" }]);
});

it.each([
  ["no calls left", 429, undefined], ["no answer", 503, undefined], ["signed out", 401, undefined], ["another page", 200, "<html>"],
  ["a text is missing", 200, { questions: [written.questions[0], { kind: "mcq", prompt: "Two?" }, { kind: "rubric", prompt: "" }], specificity: 40, insight: 30, nextStep: 30 }],
  ["a mark is missing", 200, { specificity: 40, feedback: "Good." }],
])("goes on with its own questions and marks: %s", async (_, status, reply) => {
  setAiHelp(true);
  answers["ai/test"] = answers["ai/marks"] = [status, reply];
  const own = await resolveHybridTrial("INT", 3, 0, aiProvider);
  expect(own).toMatchObject({ source: "offline", questions: [{ kind: "mcq" }, { kind: "mcq" }, { kind: "rubric" }] });
  expect(await evaluateHybridRubric(own.questions[2], answer, aiProvider)).toEqual(await evaluateHybridRubric(own.questions[2], answer));
  expect(calls.filter(([path]) => path !== "ai").map(([path]) => path)).toEqual(["ai/test", "ai/marks"]);
});
