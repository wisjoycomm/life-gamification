"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { focusDurations, focusNoteLimit, focusRemaining, useFocusStore, type FocusTarget } from "../../store/focus";
import { Button, Card, TextField } from "../primitives";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
const targets = { INT: "Deep Work", PROF: "Unity/C#" } as const;

export type FocusBuddy = { id: string; name: string; minutes: number; target?: FocusTarget };

// ponytail: receive real presence from the shell when party transport lands; do not show sample friends as live.
export function FocusGarden({ buddies = [] }: { buddies?: readonly FocusBuddy[] }) {
  const { duration, target, session, history, select, toggle, observe, abandon, complete } = useFocusStore();
  const [now, setNow] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.resolve(useFocusStore.persist?.rehydrate()).then(() => {
      if (mounted) setLoaded(true);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const tick = () => {
      const time = Date.now();
      observe(time, document.hidden);
      setNow(time);
    };
    const leave = () => observe(Date.now(), true);
    tick();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", tick);
    return () => {
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", tick);
      leave();
    };
  }, [loaded, observe]);

  useEffect(() => {
    if (!loaded || !session || session.status !== "running") return;
    const interval = window.setInterval(() => {
      const time = Date.now();
      observe(time, document.hidden);
      setNow(time);
    }, 250);
    return () => window.clearInterval(interval);
  }, [loaded, session, observe]);

  const outcome = history.at(-1);
  const withered = !session && outcome?.status === "withered";
  const grown = history.filter((tree) => tree.status === "grown").length;
  const remaining = loaded ? Math.min(duration * 60_000, focusRemaining({ duration, session }, now)) : duration * 60_000;
  const seconds = Math.ceil(remaining / 1000);
  const progress = 1 - remaining / (duration * 60_000);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <section className="focus-garden" aria-label="Focus Garden">
      <header className="focus-header">
        <h1>Focus Garden</h1>
        <span className="focus-live">{buddies.length} live {buddies.length === 1 ? "friend" : "friends"}</span>
      </header>

      <Card className="focus-stage" aria-label="Paper garden" role="region">
        <Suspense fallback={null}>
          <GardenStage progress={!session && outcome?.status === "grown" ? 1 : progress} grown={grown} withered={withered} />
        </Suspense>
        <div className="focus-badges">
          <span>Living Paper Garden</span>
          <span title="The tree withers after more than 25 seconds away.">Strict Lock</span>
        </div>
        <ul className="focus-buddies" aria-label="Focusing friends">
          {buddies.length ? buddies.slice(0, 2).map((buddy) => (
            <li key={buddy.id} title={buddy.name}>{buddy.name} &middot; {buddy.minutes}m ({buddy.target ?? "Co-op"})</li>
          )) : <li className="focus-no-buddies">No friends focusing right now</li>}
        </ul>
      </Card>

      <Card className="focus-timer">
        <p className="focus-mode">{withered ? "Oak withered" : "Planting oak"} &middot; {targets[target]}</p>
        <p className="focus-clock" role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`}>{clock}</p>
        <progress className="focus-progress" aria-label="Focus progress" value={progress} max={1} />
        <div className="focus-durations" role="group" aria-label="Session duration">
          {focusDurations.map((value) => (
            <Button key={value} disabled={!loaded || !!session} aria-pressed={duration === value} onClick={() => select({ duration: value })}>
              {value}m
            </Button>
          ))}
        </div>
      </Card>

      <div className="focus-targets" role="group" aria-label="Target stat">
        {(["INT", "PROF"] as const).map((value) => (
          <Button key={value} disabled={!loaded || !!session} aria-pressed={target === value} onClick={() => select({ target: value })}>
            {value} &middot; {targets[value]}{target === value && " \u2713"}
          </Button>
        ))}
      </div>

      <Card className="focus-rewards">
        <p>Reward preview: 1-line output &middot; +200 {target}-XP &middot; +40 Mana</p>
        <p>CD7 Drop: 20% chance of a Mystery Seed</p>
      </Card>

      {session?.status === "ready" ? (
        <form className="focus-controls" onSubmit={(event) => {
          event.preventDefault();
          complete(note);
          if (!useFocusStore.getState().session) setNote("");
        }}>
          <TextField label="Write a one-line output note" value={note} maxLength={focusNoteLimit} required onChange={(event) => setNote(event.target.value)} />
          <Button type="submit" disabled={!note.trim()}>Complete session</Button>
        </form>
      ) : (
        <div className="focus-controls">
          <Button disabled={!loaded} onClick={() => { const time = Date.now(); setNow(time); toggle(time); }}>
            {session?.status === "running" ? "Pause session" : session?.status === "paused" ? "Resume session" : "Start focus session"}
          </Button>
        </div>
      )}
      {session && <Button className="focus-abandon" onClick={() => { abandon(Date.now()); setNote(""); }}>
        Leave / Give up &middot; Tree withers &amp; -0.1 WIS
      </Button>}
      <p className="focus-feedback" role="status">{withered ? "Tree withered. -0.1 WIS recorded locally." : session?.status === "ready" ? "Time is up. Add an output note to finish." : !session && outcome ? "Oak grown. Output saved on this device." : ""}</p>
    </section>
  );
}

export default FocusGarden;
