"use client";

import { useEffect, useState, type FormEvent } from "react";
import { cheatDayStatus, localDay, questIds, usePlanStore, weeklyQuota } from "../../store/plan";
import { useStore } from "../../store/store";
import { Button, Card, StatValue, TextField } from "../primitives";
import { decimal, starterProfile, summarizeStats } from "../status/status-data";
import "./plan.css";

const tempos = { normal: "Normal", sprint: "Sprint", recovery: "Recovery" } as const;
const quests = {
  focus: { title: "50m Deep Work: Core Engine", detail: "Must-Do \u00b7 +150 INT-XP \u00b7 +35 Mana", badge: "+150 XP" },
  run: { title: "5km Morning Run", detail: "Health Sync \u00b7 +200 END-XP \u00b7 Auto", badge: "Synced" },
  friend: { title: "Message Tuan (Cooling 16d)", detail: "Bottleneck \u00b7 +80 CHA-XP", badge: "+80 XP" },
  vow: { title: "No Doomscroll Before 23:00", detail: "Vow (WIS) \u00b7 +100 WIS-XP", badge: "Keep" },
};

// Bottom navigation belongs to the app shell (T-13).
export function WeeklyPlan({ onRankUpTest }: { onRankUpTest: () => void }) {
  const { plan, error, load, save, setTempo, useCheatDay, complete, reschedule, log } = usePlanStore();
  const profile = useStore((state) => state.engine?.profile) ?? starterProfile;
  const { ready } = summarizeStats(profile);
  const [notice, setNotice] = useState("");
  // Refresh on focus so a PWA left open overnight shows the current day on return.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    void load();
    const refresh = () => setNow(new Date());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);

  if (!plan) return <section className="weekly-plan" aria-label="Weekly Plan">
    {error ? <p role="alert">Weekly plan could not load. <Button onClick={() => void load()}>Retry</Button></p>
      : <p role="status">Loading weekly plan...</p>}
  </section>;

  const quota = weeklyQuota(plan, now);
  const cheat = cheatDayStatus(plan, now);
  const friendDeferred = !!plan.quests.friend.scheduledFor && plan.quests.friend.scheduledFor >
    localDay(now);

  function submitLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("note") as HTMLInputElement;
    if (!log(input.value)) {
      input.setCustomValidity("Enter a note before logging.");
      input.reportValidity();
      return;
    }
    form.reset();
    setNotice("Quick log added.");
  }

  return (
    <section className="weekly-plan" aria-labelledby="weekly-plan-title">
      <header className="plan-header">
        <h1 id="weekly-plan-title">Weekly Plan</h1>
        <Button className="plan-hit plan-cheat" disabled={cheat !== "available"} onClick={() => {
          const date = new Date();
          setNow(date);
          useCheatDay(date);
          setNotice("Cheat Day selected for today.");
        }}><span>{cheat === "active" ? "Cheat Day on" : cheat === "used" ? "Cheat Day used" : "Cheat Day"}</span></Button>
      </header>

      <div className="plan-tempo" role="group" aria-label="Tempo mode">
        {(Object.keys(tempos) as (keyof typeof tempos)[]).map((tempo) => (
          <Button className="plan-hit" key={tempo} aria-pressed={plan.tempo === tempo} onClick={() => setTempo(tempo)}>
            <span>{tempos[tempo]}{plan.tempo === tempo && <span aria-hidden="true"> {"\u2713"}</span>}</span>
          </Button>
        ))}
      </div>

      <Card className="plan-quota">
        <h2>Weekly Quota (Prevents Busy-Day Decay)</h2>
        <StatValue>
          <span>STR {quota.physicalSessions.done}/{quota.physicalSessions.target}</span>{" \u00b7 "}
          <span>Focus {Number((quota.focusMinutes.done / 60).toFixed(2))}/{quota.focusMinutes.target / 60}h</span>{" \u00b7 "}
          <span>Friends {quota.friendTouchpoints.done}/{quota.friendTouchpoints.target}</span>{" \u00b7 "}
          <span>Rest {quota.restDays.done}/{quota.restDays.target}</span>
        </StatValue>
      </Card>

      {ready.length > 0 && <Card className="plan-rank">
        <strong>{ready[0].key} {decimal(ready[0].value)} ceiling {"\u00b7"} Rank-Up Test ready</strong>
        <Button className="plan-hit" onClick={onRankUpTest} aria-label="Open Rank-Up Test"><span>Test {"\u2192"}</span></Button>
      </Card>}

      <Card className="plan-checklist">
        <ul aria-label="Weekly quests">
          {questIds.map((id) => {
            const { title, detail, badge } = quests[id];
            const done = !!plan.quests[id].doneOn;
            const tracked = id === "run" || done;
            const deferred = id === "friend" && friendDeferred;
            const check = <span className="plan-circle" aria-hidden="true">{done && id !== "run" ? "\u2713" : ""}</span>;
            return <li key={id} className="plan-quest" data-quest={id} data-done={done}>
              {tracked ? <span className="plan-marker">{check}</span> :
                <Button className="plan-hit plan-marker" disabled={deferred} aria-label={`Complete ${title}`} onClick={() => complete(id)}>{check}</Button>}
              <div className="plan-quest-copy">
                <h3>{title}</h3>
                <p>{detail}</p>
                {id === "run" ? <span className="plan-source">Strava Sync</span>
                  : done ? <small>{id === "friend" ? "Completed" : "Promise kept"} {"\u2713"}</small>
                    : id === "vow" ? <small>Promise Integrity: 92%</small>
                      : id === "friend" && (deferred ? <small>Moved to tomorrow</small> :
                        <Button className="plan-hit plan-reschedule" onClick={() => {
                          const date = new Date();
                          setNow(date);
                          reschedule(date);
                          setNotice("Message Tuan moved to tomorrow.");
                        }}><span>Move to tomorrow {"\u2192"}</span></Button>)}
              </div>
              {id === "vow" && !done ?
                <Button className="plan-hit plan-reward" onClick={() => complete(id)} aria-label="Keep no doomscroll vow"><span>{badge}</span></Button>
                : <span className="plan-reward plan-tag">{id === "vow" ? "+100 XP" : badge}</span>}
            </li>;
          })}
        </ul>
      </Card>

      <form className="plan-log" onSubmit={submitLog}>
        <TextField name="note" label="Quick log" placeholder="+ Quick log or reschedule..." required maxLength={200}
          onInput={(event) => event.currentTarget.setCustomValidity("")} />
        <Button className="plan-hit" type="submit"><span>Log</span></Button>
      </form>
      <p className="plan-sr" role="status">{notice}</p>
      {error === "save" && <p role="alert">Changes could not be saved. <Button onClick={() => void save()}>Retry save</Button></p>}
      {plan.logs.length > 0 && <details className="plan-notes"><summary>Quick log entries ({plan.logs.length})</summary>
        <ul>{plan.logs.map(({ day, text }, index) => <li key={index}><time dateTime={day}>{day}</time> {text}</li>)}</ul>
      </details>}
    </section>
  );
}

export default WeeklyPlan;
