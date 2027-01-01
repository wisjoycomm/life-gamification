"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { useFocusStore } from "../../store/focus";
import { newId } from "../../store/new-id";
import { usePanel } from "../focus/use-panel";
import type { Chronicle } from "../soul/chronicle";
import { useVault, useVaultDocument } from "../vault";
import "./onboarding.css";

const goalLimit = 80;
const text = {
  en: {
    grow: "You focus, and it grows", why: "What do you want to focus for?", example: "Finish my first book",
    here: "Stays on this device", failed: "Not saved. Try again.", saved: "Saved in Soul", save: "Save", skip: "Skip",
  },
  vi: {
    grow: "Bạn tập trung, cây lớn lên", why: "Bạn muốn tập trung để làm gì?", example: "Viết xong cuốn sách đầu tiên",
    here: "Chỉ nằm trên máy này", failed: "Chưa lưu được. Hãy thử lại.", saved: "Đã lưu vào Soul", save: "Lưu", skip: "Bỏ qua",
  },
};

/** What the garden shows while the film runs: the tree as it will be, and the hour. */
export type Scene = { grown: boolean; hour: number };
/** The days that go by while the tree grows up, and the seconds each of them lasts. */
const HOURS = [8, 13, 18.3, 22, 9], HOUR_LASTS = 1.8;
/** After the glow of the session comes the film, then it winds back to the tree of today. */
const STARTS = 1.9, WINDS_BACK = 2.4, STAR = 4.6;

/**
 * After the first session that went well, and only once: a film in the player's own garden. The tree grows up through days and nights.
 * Then SOUL asks for one goal, and a star plants its flag on a hill. Almost no words, and nothing to find the way through.
 */
export function Introduction({ soul, onScene, onFlag }: { soul: ReturnType<typeof useVaultDocument<Chronicle>>; onScene: (scene: Scene | null) => void; onFlag: () => void }) {
  const t = text[useLang()], vault = useVault();
  const [part, setPart] = useState<"wait" | "grow" | "back" | "why" | "star">("wait");
  const end = useCallback(() => {
    onScene(null);
    useFocusStore.setState({ introduced: true });
    // Browsers may clear what a site keeps. From here on there is something to lose.
    void navigator.storage?.persist?.().catch(() => {});
  }, [onScene]);
  /** A vault that is locked, or a SOUL with goals, asks for nothing. */
  const asks = (vault?.disabled === true || vault?.unlocked === true) && soul.data?.goals.length === 0;
  const last = useRef({ end, asks });
  last.current = { end, asks };

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let hour = 0;
    const timers: number[] = [], after = (seconds: number, run: () => void) => timers.push(window.setTimeout(run, seconds * 1000));
    const show = () => {
      onScene({ grown: true, hour: HOURS[hour] });
      hour += 1;
      if (hour < HOURS.length && !calm) after(HOUR_LASTS, show);
      else after(calm ? 4 : HOUR_LASTS + 1, () => setPart("back"));
    };
    if (part === "wait") after(STARTS, () => setPart("grow"));
    if (part === "grow") show();
    if (part === "back") {
      onScene({ grown: false, hour: HOURS[HOURS.length - 1] });
      after(WINDS_BACK, () => last.current.asks ? setPart("why") : last.current.end());
    }
    if (part === "star") after(STAR, () => last.current.end());
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [part, onScene]);

  async function save(title: string) {
    if (!soul.data || !(await soul.save({ ...soul.data, goals: [...soul.data.goals, { id: newId(), title, progress: 0 }] }))) throw new Error("Not saved");
    onFlag();
    setPart("star");
  }

  if (part === "why") return <Why onSave={save} onSkip={end} />;
  return (
    <>
      <p className="film-words" role="status" key={part === "star" ? "star" : "film"} data-part={part}>{part === "star" ? <span className="sr-only">{t.saved}</span> : part === "grow" && t.grow}</p>
      {part === "back" && <div className="film-light" />}
      {(part === "grow" || part === "star") && <button type="button" className="film-skip" aria-label={t.skip} onClick={() => part === "star" ? end() : setPart("back")} />}
    </>
  );
}

function Why({ onSave, onSkip }: { onSave: (goal: string) => Promise<void>; onSkip: () => void }) {
  const t = text[useLang()], heading = usePanel(onSkip), id = useId();
  const [goal, setGoal] = useState(""), [state, setState] = useState<"busy" | "failed" | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!goal.trim() || state === "busy") return;
    setState("busy");
    await onSave(goal.trim()).catch(() => setState("failed"));
  }
  return (
    <form className="focus-dock film-why" role="dialog" aria-labelledby={id} onSubmit={submit}>
      <button type="button" className="film-close" aria-label={t.skip} onClick={onSkip}>&times;</button>
      <svg className="film-flag" viewBox="0 0 40 40" aria-hidden="true"><path className="film-pole" d="M15 36V5" /><path className="film-cloth" d="M15 6c6-4 10 4 18 0v13c-8 4-12-4-18 0z" /><path className="film-pole" d="M8 36h15" /></svg>
      <p>SOUL</p>
      <h2 id={id} ref={heading} tabIndex={-1}>{t.why}</h2>
      <div className="film-field">
        <input aria-labelledby={id} value={goal} maxLength={goalLimit} placeholder={t.example} autoComplete="off" enterKeyHint="done" onChange={(event) => setGoal(event.target.value)} />
        <button type="submit" aria-label={t.save} disabled={!goal.trim() || state === "busy"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button>
      </div>
      <small role={state === "failed" ? "alert" : undefined}>{state === "failed" ? t.failed : t.here}</small>
    </form>
  );
}
