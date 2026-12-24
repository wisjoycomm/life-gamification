"use client";

import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { focusXp } from "../../core-engine/intents";
import { focusDurations, focusNoteLimit, focusRemaining, useFocusStore, type FocusTarget } from "../../store/focus";
import {
  getDevHourOverride,
  getDevLoopSpeed,
  getDevLoopTimeOverride,
  getDevMoonPhaseOverride,
  subscribeDevHour,
  subscribeDevLoop,
  subscribeDevMoon,
  subscribeDevShake,
} from "../dev/dev-clock";
import { Button, Card, TextField } from "../primitives";
import {
  GARDEN_BIOMES,
  generateProceduralTree,
  growthStageLabel,
  TREE_SPECIES,
  type GardenBiome,
} from "./garden-pcg";
import { createGentleWindAudio, type GentleWindAudio } from "./wind-audio";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
const targets = { INT: "Deep Work", PROF: "Skill Practice" } as const;

export type FocusBuddy = { id: string; name: string; minutes: number; target?: FocusTarget };

// ponytail: receive real presence from the shell when party transport lands; do not show sample friends as live.
export function FocusGarden({ buddies = [] }: { buddies?: readonly FocusBuddy[] }) {
  const {
    duration,
    target,
    session,
    history,
    preferredSpecies,
    activeTree,
    forest,
    justMatured,
    select,
    selectSpecies,
    rollTreeSeed,
    toggle,
    observe,
    abandon,
    complete,
  } = useFocusStore();
  const [now, setNow] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState("");
  const [biome, setBiome] = useState<GardenBiome>("hills");
  const [previewFresh, setPreviewFresh] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [gardenPopupOpen, setGardenPopupOpen] = useState(false);
  const [windEnabled, setWindEnabled] = useState(false);
  const [shakeNonce, setShakeNonce] = useState(0);
  const windAudioRef = useRef<GentleWindAudio | null>(null);
  const hourOverride = useSyncExternalStore(subscribeDevHour, getDevHourOverride, () => null);
  const moonPhaseOverride = useSyncExternalStore(subscribeDevMoon, getDevMoonPhaseOverride, () => null);
  const loopSpeed = useSyncExternalStore(subscribeDevLoop, getDevLoopSpeed, () => 1);
  const loopTimeOverride = useSyncExternalStore(subscribeDevLoop, getDevLoopTimeOverride, () => null);
  const rollSeed = (fresh = false) => {
    rollTreeSeed();
    if (fresh) setPreviewFresh(true);
  };
  const chooseBiome = (next: GardenBiome) => {
    setBiome(next);
    try {
      window.localStorage.setItem("lifeos-garden-biome", next);
    } catch {}
  };

  useEffect(() => {
    return subscribeDevShake(() => setShakeNonce((n) => n + 1));
  }, []);

  useEffect(() => {
    const wind = createGentleWindAudio();
    windAudioRef.current = wind;
    return () => {
      wind.destroy();
      windAudioRef.current = null;
    };
  }, []);

  const enterZen = () => {
    setGardenPopupOpen(false);
    setZenMode(true);
    setWindEnabled(true);
    void windAudioRef.current?.start();
  };

  const exitZen = () => {
    setZenMode(false);
    setWindEnabled(false);
    windAudioRef.current?.stop();
  };

  const toggleWind = async () => {
    const audio = windAudioRef.current;
    if (windEnabled) {
      audio?.stop();
      setWindEnabled(false);
    } else {
      setWindEnabled(true);
      await audio?.start();
    }
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lifeos-garden-biome");
      if (saved && GARDEN_BIOMES.some((item) => item.id === saved)) {
        setBiome(saved as GardenBiome);
      }
    } catch {}
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.resolve(useFocusStore.persist?.rehydrate()).then(() => {
      if (mounted) {
        setNow(Date.now());
        setLoaded(true);
      }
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
  const reward = outcome?.status === "grown" ? outcome.reward : undefined;
  const rewardNote = outcome?.status !== "grown" || !reward ? ""
    : `${reward.xp > 0 ? ` +${reward.xp} ${outcome.target}-XP.` : " Daily XP limit reached."}${reward.locked ? ` ${outcome.target} is at its ceiling: pass the Rank-Up Test to raise it.` : ""}`;
  const withered = !session && outcome?.status === "withered" && !previewFresh;
  const grownDone = Boolean(justMatured && !session && !previewFresh);
  const shownTree = grownDone && justMatured ? justMatured : activeTree;
  const grown = forest.length;
  const grownSeeds = useMemo(() => forest.map((tree) => tree.seed), [forest]);
  const grownSpecies = useMemo(() => forest.map((tree) => tree.species), [forest]);
  const shownTreeData = useMemo(
    () => generateProceduralTree(shownTree.seed, { species: shownTree.species, variantIndex: shownTree.variantIndex }),
    [shownTree.seed, shownTree.species, shownTree.variantIndex],
  );
  const speciesLabel = shownTreeData.variantName;
  const remaining = loaded ? Math.min(duration * 60_000, focusRemaining({ duration, session }, now)) : duration * 60_000;
  const seconds = Math.ceil(remaining / 1000);
  const progress = 1 - remaining / (duration * 60_000);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  const sessionElapsedMinutes = session ? (duration * 60_000 - remaining) / 60_000 : 0;
  const liveTreeMinutes = grownDone
    ? shownTree.targetMinutes
    : Math.min(shownTree.targetMinutes, shownTree.grownMinutes + sessionElapsedMinutes);
  const treeProgress = shownTree.targetMinutes > 0
    ? Math.min(1, Math.max(0, liveTreeMinutes / shownTree.targetMinutes))
    : 0;
  const treePct = Math.round(treeProgress * 100);
  const stageLabel = growthStageLabel(treeProgress, Boolean(session), grownDone);

  return (
    <section className="focus-garden" aria-label="Focus Garden">
      <header className="focus-header">
        <h1>Focus Garden</h1>
        <div className="focus-header-actions">
          <a className="focus-skin-link" href="#settings">Skins</a>
          <a className="focus-live" href="#friends" data-empty={buddies.length === 0 || undefined}>{buddies.length} live {buddies.length === 1 ? "friend" : "friends"}</a>
        </div>
      </header>

      <Card className="focus-stage" data-zen={zenMode || undefined} aria-label="Paper garden" role="region">
        <Suspense fallback={null}>
          <GardenStage
            progress={treeProgress}
            grown={grown}
            grownSeeds={grownSeeds}
            grownSpecies={grownSpecies}
            seed={shownTree.seed}
            species={shownTree.species}
            preferredSpecies={preferredSpecies}
            variantIndex={shownTree.variantIndex}
            biome={biome}
            withered={withered}
            running={session?.status === "running"}
            hasSession={Boolean(session)}
            zenMode={zenMode}
            windActive={zenMode ? windEnabled : true}
            target={target}
            hourOverride={hourOverride}
            moonPhaseOverride={moonPhaseOverride}
            loopSpeed={loopSpeed}
            loopTimeOverride={loopTimeOverride}
            shakeNonce={shakeNonce}
            onSelectSpecies={(choice) => { setPreviewFresh(true); selectSpecies(choice); }}
            onRollSeed={() => rollSeed(true)}
            onSelectBiome={chooseBiome}
            onEnterZen={enterZen}
            onPopupChange={setGardenPopupOpen}
          />
        </Suspense>

        {!zenMode ? (
          !gardenPopupOpen && (
            <>
              <div className="focus-badges">
                <div className="focus-badge-group">
                  <span>{grown > 0 ? `Living Garden \u00b7 ${grown} ${grown === 1 ? "tree" : "trees"}` : "Living Paper Garden"}</span>
                </div>
                <span title="The tree withers after more than 25 seconds away.">Strict Lock</span>
              </div>
              <span className="focus-zen-hint">Tap garden &middot; Zen Mode</span>
            </>
          )
        ) : (
          <>
            <div className="focus-zen-top">
              <button type="button" className="focus-glass-btn" onClick={exitZen}>
                Quit
              </button>
              <button
                type="button"
                className="focus-glass-btn"
                aria-pressed={windEnabled}
                onClick={() => { void toggleWind(); }}
                aria-label="Toggle breeze"
              >
                &#8779; {windEnabled ? "Wind" : "Muted"}
              </button>
            </div>
            <div className="focus-zen-hud">
              <p className="focus-zen-clock" role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`}>{clock}</p>
              <progress className="focus-progress focus-zen-progress" aria-label="Focus progress" value={progress} max={1} />
              {session?.status === "ready" ? (
                <form className="focus-controls" onSubmit={(event) => {
                  event.preventDefault();
                  complete(note);
                  if (!useFocusStore.getState().session) {
                    setNote("");
                    setPreviewFresh(false);
                  }
                }}>
                  <TextField label="Write a one-line output note" value={note} maxLength={focusNoteLimit} required onChange={(event) => setNote(event.target.value)} />
                  <Button type="submit" disabled={!note.trim()}>Complete session</Button>
                </form>
              ) : (
                <div className="focus-zen-actions">
                  <Button disabled={!loaded} onClick={() => { const time = Date.now(); setPreviewFresh(false); setNow(time); toggle(time); }}>
                    {session?.status === "running" ? "Pause" : session?.status === "paused" ? "Resume" : "Focus"}
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        {!session && (
          <div className="focus-sr" role="group" aria-label="Choose tree seed">
            <button type="button" aria-pressed={preferredSpecies === "auto"} onClick={() => { setPreviewFresh(true); selectSpecies("auto"); }}>Random Seed</button>
            {TREE_SPECIES.map((item) => (
              <button key={item.id} type="button" aria-pressed={preferredSpecies === item.id} onClick={() => { setPreviewFresh(true); selectSpecies(item.id); }}>
                {item.label} ({item.growthMinutes}m)
              </button>
            ))}
          </div>
        )}
        {!zenMode && (
          <div className="focus-sr" role="group" aria-label="Choose garden biome">
            {GARDEN_BIOMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card className="focus-timer">
        <p className="focus-mode">
          {withered ? `${speciesLabel} withered` : `${stageLabel} \u00b7 ${speciesLabel}`} &middot; {targets[target]}
          {!withered && shownTreeData.rarity && (
            <span className="focus-mutation-pill" data-rarity={shownTreeData.rarity}>
              &#10022; {shownTreeData.rarity} &middot; {shownTreeData.rarityLabel}
            </span>
          )}
        </p>
        <p className="focus-clock" role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`}>{clock}</p>
        <progress className="focus-progress" aria-label="Focus progress" value={progress} max={1} />
        <div className="focus-tree-growth">
          <span>Tree growth: {Math.round(liveTreeMinutes)}m / {shownTree.targetMinutes}m ({treePct}%)</span>
          <progress className="focus-tree-bar" aria-label="Tree maturity progress" value={treeProgress} max={1} />
        </div>
        <div className="focus-durations" role="group" aria-label="Session duration">
          {focusDurations.map((value) => (
            <Button key={value} disabled={!loaded || !!session} aria-pressed={duration === value} onClick={() => select({ duration: value })}>
              {value}m
            </Button>
          ))}
        </div>
        {!zenMode && (
          <div className="focus-sr" role="group" aria-label="Choose garden biome">
            {GARDEN_BIOMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="focus-targets" role="group" aria-label="Target stat">
        {(["INT", "PROF"] as const).map((value) => (
          <Button key={value} disabled={!loaded || !!session} aria-pressed={target === value} onClick={() => select({ target: value })}>
            <span>{value} &middot; {targets[value]}</span>
            <span className="focus-target-mark">{target === value ? "Active \u2713" : "Select"}</span>
          </Button>
        ))}
      </div>

      <Card className="focus-rewards">
        <p>Reward: 1-line output &middot; +{focusXp[duration]} {target}-XP</p>
        <p>Full XP up to 400 per stat each day, then half up to 600</p>
        {!zenMode && (
          <div className="focus-sr" role="group" aria-label="Choose garden biome">
            {GARDEN_BIOMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      </Card>

      {buddies.length > 0 ? (
        <ul className="focus-buddies" aria-label="Focusing friends">
          {buddies.slice(0, 2).map((buddy) => (
            <li key={buddy.id} title={buddy.name}>{buddy.name} &middot; {buddy.minutes}m ({buddy.target ?? "Co-op"})</li>
          ))}
        </ul>
      ) : (
        <p className="focus-coop-note">
          Co-op: No friends focusing right now &middot; <a href="#friends">Friends &rarr;</a>
        </p>
      )}

      {session?.status === "ready" ? (
        <form className="focus-controls" onSubmit={(event) => {
          event.preventDefault();
          complete(note);
          if (!useFocusStore.getState().session) {
            setNote("");
            setPreviewFresh(false);
          }
        }}>
          <TextField label="Write a one-line output note" value={note} maxLength={focusNoteLimit} required onChange={(event) => setNote(event.target.value)} />
          <Button type="submit" disabled={!note.trim()}>Complete session</Button>
        </form>
      ) : (
        <div className="focus-controls">
          <Button disabled={!loaded} onClick={() => { const time = Date.now(); setPreviewFresh(false); setNow(time); toggle(time); }}>
            {session?.status === "running" ? "Pause Session" : session?.status === "paused" ? "Resume Session" : "Start Focus Session"}
          </Button>
        </div>
      )}
      {session ? <Button className="focus-abandon" onClick={() => { setPreviewFresh(false); abandon(Date.now()); setNote(""); }}>
        Leave / Give up &rarr; Tree withers &amp; -0.1 WIS
      </Button> : <p className="focus-abandon-hint">Leave / Give up &rarr; Tree withers &amp; -0.1 WIS</p>}
      <p className="focus-feedback" role="status">{withered ? "Tree withered. -0.1 WIS recorded locally." : session?.status === "ready" ? "Time is up. Add an output note to finish." : grownDone && justMatured ? `${speciesLabel} reached 100% (${justMatured.targetMinutes}m) and joined your forest!${rewardNote}` : !session && outcome?.status === "grown" ? `+${outcome.minutes ?? duration}m added to ${speciesLabel} (${Math.round(activeTree.grownMinutes)}/${activeTree.targetMinutes}m).${rewardNote}` : ""}</p>
    </section>
  );
}

export default FocusGarden;
