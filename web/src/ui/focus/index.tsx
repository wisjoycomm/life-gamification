"use client";

import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { focusDurations, focusNoteLimit, focusRemaining, useFocusStore, type FocusTarget } from "../../store/focus";
import { getDevHourOverride, getDevMoonPhaseOverride, subscribeDevHour, subscribeDevMoon } from "../dev/dev-clock";
import { Button, Card, TextField } from "../primitives";
import {
  GARDEN_BIOMES,
  generateProceduralTree,
  growthStageLabel,
  TREE_SPECIES,
  type GardenBiome,
  type TreeSpecies,
} from "./garden-pcg";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
const targets = { INT: "Deep Work", PROF: "Unity/C#" } as const;
const rewardPreview = { 25: [100, 20], 50: [200, 40], 90: [360, 70] } as const;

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
  const hourOverride = useSyncExternalStore(subscribeDevHour, getDevHourOverride, () => null);
  const moonPhaseOverride = useSyncExternalStore(subscribeDevMoon, getDevMoonPhaseOverride, () => null);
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

  const [rewardXp, rewardMana] = rewardPreview[duration];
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

      <Card className="focus-stage" aria-label="Paper garden" role="region">
        <Suspense fallback={null}>
          <GardenStage
            progress={treeProgress}
            grown={grown}
            grownSeeds={grownSeeds}
            grownSpecies={grownSpecies}
            seed={shownTree.seed}
            species={shownTree.species}
            variantIndex={shownTree.variantIndex}
            biome={biome}
            withered={withered}
            running={session?.status === "running"}
            hasSession={Boolean(session)}
            target={target}
            hourOverride={hourOverride}
            moonPhaseOverride={moonPhaseOverride}
          />
        </Suspense>
        <div className="focus-badges">
          <div className="focus-badge-group">
            <span>{grown > 0 ? `Living Garden \u00b7 ${grown} ${grown === 1 ? "tree" : "trees"}` : "Living Paper Garden"}</span>
            {!session && (
              <button type="button" className="focus-seed-btn" onClick={() => rollSeed(true)} title="Generate a new procedural tree">
                &#8635; New Seed
              </button>
            )}
          </div>
          <span title="The tree withers after more than 25 seconds away.">Strict Lock</span>
        </div>
      </Card>

      <Card className="focus-timer">
        <p className="focus-mode">
          {withered ? `${speciesLabel} withered` : `${stageLabel} \u00b7 ${speciesLabel}`} &middot; {targets[target]}
          {!withered && shownTreeData.mutation !== "none" && (
            <span className="focus-mutation-pill" data-rarity={shownTreeData.mutationRarity ?? undefined}>
              &#10022; {shownTreeData.mutationRarity} &middot; {shownTreeData.mutationLabel}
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
      </Card>

      <div className="focus-targets" role="group" aria-label="Target stat">
        {(["INT", "PROF"] as const).map((value) => (
          <Button key={value} disabled={!loaded || !!session} aria-pressed={target === value} onClick={() => select({ target: value })}>
            {value} &middot; {targets[value]}{target === value && " \u2713"}
          </Button>
        ))}
      </div>

      <div className="focus-biomes" role="group" aria-label="Garden biome">
        {GARDEN_BIOMES.map((item) => (
          <Button key={item.id} aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
            {item.label}
          </Button>
        ))}
      </div>

      {!session && (
        <div className="focus-species" role="group" aria-label="Tree skin">
          <Button aria-pressed={preferredSpecies === "auto"} onClick={() => { setPreviewFresh(true); selectSpecies("auto"); }}>Random</Button>
          {TREE_SPECIES.map((item) => (
            <Button key={item.id} aria-pressed={preferredSpecies === item.id} onClick={() => { setPreviewFresh(true); selectSpecies(item.id); }}>
              {item.short} &middot; {item.growthMinutes}m
            </Button>
          ))}
        </div>
      )}

      <Card className="focus-rewards">
        <p>Reward preview: 1-line output &middot; +{rewardXp} {target}-XP &middot; +{rewardMana} Mana</p>
        <p>CD7 Drop: 20% chance of a Mystery Seed</p>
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
      <p className="focus-feedback" role="status">{withered ? "Tree withered. -0.1 WIS recorded locally." : session?.status === "ready" ? "Time is up. Add an output note to finish." : grownDone && justMatured ? `${speciesLabel} reached 100% (${justMatured.targetMinutes}m) and joined your forest!` : !session && outcome?.status === "grown" ? `+${duration}m added to ${speciesLabel} (${Math.round(activeTree.grownMinutes)}/${activeTree.targetMinutes}m).` : ""}</p>
    </section>
  );
}

export default FocusGarden;
