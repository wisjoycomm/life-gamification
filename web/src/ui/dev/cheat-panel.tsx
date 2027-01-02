"use client";

import { cheats, devEdition, isCheatEnabled, setCheatEnabled, setDevFree, subscribeCheat } from "../../config/cheats";
import { useState, useSyncExternalStore } from "react";
import { initialState, MAX_STAT, STAT_KEYS, type Profile, type StatKey } from "../../core-engine";
import { focusRemaining, timesWithered, useFocusStore, witherLimit, type MatureTreeRecord } from "../../store/focus";
import { useStore } from "../../store/store";
import {
  computeMoonPhase,
  findSeedForWonder,
  GARDEN_BIOMES,
  getSpeciesGrowthMinutes,
  getSpeciesVariants,
  rollSeed,
  withSelf,
  speciesOf,
  TREE_SPECIES,
  TREE_WONDERS,
  type TreeWonderKind,
} from "../focus/garden-pcg";
import { sightsOf } from "../focus/climate";
import { WIDE_LAND } from "../focus/garden-place";
import { sampleProfile } from "../status/status-data";
import {
  getDevHourOverride,
  getDevLoopSpeed,
  getDevLoopTimeOverride,
  getDevMoonPhaseOverride,
  setDevHourOverride,
  setDevLoopSpeed,
  setDevLoopTimeOverride,
  setDevMoonPhaseOverride,
  subscribeDevHour,
  subscribeDevLoop,
  subscribeDevMoon,
  triggerDevShake,
  inviteDevGuest,
} from "./dev-clock";
import { GUESTS, STORIES } from "../focus/visits";
import "./cheat-panel.css";

function cloneProfile(base: Profile): Profile {
  return {
    ...base,
    stats: Object.fromEntries(
      STAT_KEYS.map((key) => [key, { ...base.stats[key] }]),
    ) as Profile["stats"],
    comebackPact: base.comebackPact ? { ...base.comebackPact } : null,
  };
}

function buildPreset(kind: "starter" | "lv3" | "comeback" | "lv5"): Profile {
  if (kind === "starter") return cloneProfile(sampleProfile);
  const next = cloneProfile(sampleProfile);
  if (kind === "lv3") {
    for (const key of STAT_KEYS) {
      next.stats[key].value = key === "INT" ? 3.5 : 3.3;
      next.stats[key].rankCeiling = 4;
      next.stats[key].rankLocked = false;
    }
    next.level = 3;
    next.peakLevel = 3;
    next.mana = 120;
    next.comebackPact = null;
    return next;
  }
  if (kind === "comeback") {
    for (const key of STAT_KEYS) {
      next.stats[key].value = key === "STR" ? 2.7 : 3.2;
      next.stats[key].rankCeiling = 4;
      next.stats[key].rankLocked = false;
    }
    next.level = 2;
    next.peakLevel = 3;
    next.mana = 60;
    next.comebackPact = {
      active: true,
      targetLevel: 3,
      multiplier: 1.5,
      expiresAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
    };
    return next;
  }
  const breakout: Record<StatKey, number> = {
    STR: 5.4, END: 5.2, DEX: 5.0, INT: 6.0, WIS: 5.3, PROF: 5.8, CHA: 5.1, SOUL: 5.5,
  };
  for (const key of STAT_KEYS) {
    const val = breakout[key];
    next.stats[key].value = val;
    next.stats[key].rankCeiling = MAX_STAT;
    next.stats[key].rankLocked = val >= MAX_STAT;
  }
  next.level = 5;
  next.peakLevel = 5;
  next.mana = 500;
  next.comebackPact = null;
  return next;
}

/** Any song bird. */
const pickGuest = () => { const birds = GUESTS.filter(({ night }) => !night); return birds[Math.floor(Math.random() * birds.length)].id; };

export function CheatPanel() {
  if (!cheats) return null;

  const enabled = useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false), edition = useSyncExternalStore(subscribeCheat, devEdition, () => null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"stats" | "focus">("stats");
  const engine = useStore((state) => state.engine);
  const setEngine = useStore((state) => state.setEngine);
  const focus = useFocusStore();
  const hourOverride = useSyncExternalStore(subscribeDevHour, getDevHourOverride, () => null);
  const moonPhaseOverride = useSyncExternalStore(subscribeDevMoon, getDevMoonPhaseOverride, () => null);
  const loopSpeed = useSyncExternalStore(subscribeDevLoop, getDevLoopSpeed, () => 1);
  const loopTimeOverride = useSyncExternalStore(subscribeDevLoop, getDevLoopTimeOverride, () => null);

  if (!enabled) return null;

  const currentEngine = engine ?? initialState(sampleProfile);
  const profile = currentEngine.profile;

  function applyProfile(nextProfile: Profile) {
    const base = engine ?? initialState(nextProfile);
    void setEngine({ ...base, profile: nextProfile });
  }

  function updateStat(key: StatKey, rawValue: number) {
    const value = Math.round(Math.max(0, Math.min(MAX_STAT, rawValue)) * 10) / 10;
    const next = cloneProfile(profile);
    const stat = next.stats[key];
    stat.value = value;
    if (value > stat.rankCeiling) stat.rankCeiling = Math.min(MAX_STAT, Math.ceil(value));
    stat.rankLocked = value >= stat.rankCeiling && stat.rankCeiling < MAX_STAT;
    applyProfile(next);
  }

  function bumpAll(delta: number) {
    const next = cloneProfile(profile);
    for (const key of STAT_KEYS) {
      const stat = next.stats[key];
      const v = Math.round(Math.max(0, Math.min(MAX_STAT, stat.value + delta)) * 10) / 10;
      stat.value = v;
      if (v > stat.rankCeiling) stat.rankCeiling = Math.min(MAX_STAT, Math.ceil(v));
      stat.rankLocked = v >= stat.rankCeiling && stat.rankCeiling < MAX_STAT;
    }
    applyProfile(next);
  }

  function toggleIntLock() {
    const next = cloneProfile(profile);
    const stat = next.stats.INT;
    stat.rankLocked = !stat.rankLocked;
    if (stat.rankLocked && stat.value < stat.rankCeiling) stat.value = stat.rankCeiling;
    applyProfile(next);
  }

  function toggleSoulDrift() {
    const next = cloneProfile(profile);
    next.stats.SOUL.rustState = next.stats.SOUL.rustState === "active" ? "rusty" : "active";
    applyProfile(next);
  }

  const totalMs = focus.duration * 60_000;
  const remaining = focus.session ? focusRemaining({ duration: focus.duration, session: focus.session }, Date.now()) : totalMs;
  const progressPct = focus.session
    ? Math.round((1 - remaining / totalMs) * 100)
    : focus.history.at(-1)?.status === "grown" ? 100 : 0;

  const treeTarget = focus.justMatured ? focus.justMatured.targetMinutes : focus.activeTree.targetMinutes;
  const treeMinutes = focus.justMatured ? treeTarget : focus.activeTree.grownMinutes;
  const treePct = treeTarget > 0 ? Math.round((treeMinutes / treeTarget) * 100) : 0;
  const activeSpeciesVariants = getSpeciesVariants(focus.activeTree.species);

  function addGrownTrees(count: number) {
    useFocusStore.setState((state) => {
      const added: MatureTreeRecord[] = Array.from({ length: count }, (_, idx) => {
        // Every card shows another region, something that grows there and some sight of it.
        const nth = state.forest.length + idx, biome = GARDEN_BIOMES[nth % GARDEN_BIOMES.length].id, sights = sightsOf(biome), all = speciesOf(biome);
        const sp = all[nth % all.length], mins = getSpeciesGrowthMinutes(sp);
        return {
          seed: rollSeed(),
          species: sp,
          grownMinutes: mins,
          targetMinutes: mins,
          completedAt: Date.now(),
          sessions: [{ at: Date.now(), minutes: mins, note: "", sight: { place: { biome, land: WIDE_LAND + 1 + Math.floor(Math.random() * 999) }, weather: sights[Math.floor(Math.random() * sights.length)], at: Date.now() - idx * 8_640_000, wild: true } }],
        };
      });
      return { session: null, awaySince: null, justMatured: null, justDied: null, forest: [...state.forest, ...added] };
    });
  }

  /** Ten seconds before the end, to see how a session ends. */
  function almostDone() {
    const { session, toggle } = useFocusStore.getState(), now = Date.now();
    if (!session) toggle(now);
    useFocusStore.setState((state) => ({ session: { id: state.session?.id, status: "running", endsAt: now + 10_000 }, awaySince: null }));
  }

  /** The next time it withers, it dies. */
  function lastLife() {
    useFocusStore.setState((state) => ({ activeTree: { ...state.activeTree, withers: witherLimit - 1 } }));
  }

  /** The way of a player who gives up, so that the last time kills the tree. */
  function witherNow() {
    const { session, toggle, abandon } = useFocusStore.getState(), now = Date.now();
    if (!session) toggle(now);
    abandon(now);
  }

  function resetGarden() {
    useFocusStore.setState((state) => ({
      session: null,
      awaySince: null,
      history: [],
      forest: [],
      dead: [],
      justMatured: null, justDied: null,
      activeTree: { ...state.activeTree, grownMinutes: 0, withered: undefined, withers: undefined },
    }));
  }

  function spawnWonderMature(kind: TreeWonderKind) {
    useFocusStore.setState((state) => {
      const seed = withSelf(findSeedForWonder(kind, (state.activeTree.seed >>> 0) + 1));
      const mins = getSpeciesGrowthMinutes(state.activeTree.species);
      return {
        session: null,
        awaySince: null,
        justMatured: null, justDied: null,
        history: state.history.at(-1)?.status === "withered" ? state.history.slice(0, -1) : state.history,
        activeTree: {
          ...state.activeTree,
          seed,
          grownMinutes: mins,
          targetMinutes: mins,
        },
      };
    });
  }

  function formatHour(hour: number) {
    const h = Math.floor(hour) % 24;
    const m = Math.round((hour - Math.floor(hour)) * 60) % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const nowDate = new Date();
  const deviceHour = nowDate.getHours() + nowDate.getMinutes() / 60;
  const displayHour = hourOverride ?? deviceHour;
  const moonInfo = computeMoonPhase(nowDate, moonPhaseOverride);

  return (
    <>
      <button
        type="button"
        className="dev-fab"
        aria-expanded={open}
        aria-label="Toggle dev cheat panel"
        onClick={() => setOpen((v) => !v)}
      >
        DEV
      </button>

      {open && (
        <aside className="dev-drawer" aria-label="Dev cheat sandbox">
          <header className="dev-head">
            <div>
              <strong>Dev Sandbox</strong>
              <span>Lv.{profile.level} &middot; {profile.mana} Mana</span>
            </div>
            <button type="button" className="dev-close" aria-label="Close dev panel" onClick={() => setOpen(false)}>
              &times;
            </button>
          </header>

          <div className="dev-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "stats"} onClick={() => setTab("stats")}>
              Stats &amp; Rank
            </button>
            <button type="button" role="tab" aria-selected={tab === "focus"} onClick={() => setTab("focus")}>
              Focus Garden
            </button>
          </div>

          {tab === "stats" ? (
            <div className="dev-body">
              <div className="dev-group">
                <p className="dev-label">Presets</p>
                <div className="dev-btn-row">
                  <button type="button" onClick={() => applyProfile(buildPreset("starter"))}>Starter Lv.2</button>
                  <button type="button" onClick={() => applyProfile(buildPreset("lv3"))}>Lv.3 Earned</button>
                  <button type="button" onClick={() => applyProfile(buildPreset("comeback"))}>Comeback</button>
                  <button type="button" onClick={() => applyProfile(buildPreset("lv5"))}>Max Lv.5</button>
                </div>
              </div>

              <div className="dev-group">
                <p className="dev-label">Modifiers</p>
                <div className="dev-btn-row">
                  <button type="button" onClick={() => bumpAll(0.5)}>+0.5 All</button>
                  <button type="button" onClick={() => applyProfile({ ...cloneProfile(profile), mana: profile.mana + 100 })}>+100 Mana</button>
                  <button type="button" aria-pressed={profile.stats.INT.rankLocked} onClick={toggleIntLock}>INT Lock</button>
                  <button type="button" aria-pressed={profile.stats.SOUL.rustState !== "active"} onClick={toggleSoulDrift}>SOUL Drift</button>
                </div>
              </div>

              <div className="dev-group">
                <p className="dev-label">8 Axes (0.0 &ndash; 6.0)</p>
                <div className="dev-sliders">
                  {STAT_KEYS.map((key) => (
                    <label key={key} className="dev-slider">
                      <span>{key} <b>{profile.stats[key].value.toFixed(1)}</b></span>
                      <input
                        type="range"
                        min={0}
                        max={MAX_STAT}
                        step={0.1}
                        value={profile.stats[key].value}
                        onChange={(e) => updateStat(key, e.target.valueAsNumber)}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="dev-body">
              <div className="dev-group">
                <label className="dev-scrubber">
                  <span className="dev-label">Tree Growth: {Math.round(treeMinutes)}m / {treeTarget}m ({treePct}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={treeTarget}
                    step={5}
                    value={treeMinutes}
                    onChange={(e) => focus.setActiveTreeMinutes(e.target.valueAsNumber)}
                  />
                </label>
                <div className="dev-btn-row">
                  <button type="button" onClick={() => focus.setActiveTreeMinutes(focus.activeTree.grownMinutes + 50)}>+50m</button>
                  <button type="button" onClick={() => focus.setActiveTreeMinutes(focus.activeTree.grownMinutes + 100)}>+100m</button>
                  <button type="button" onClick={() => focus.setActiveTreeMinutes(focus.activeTree.targetMinutes)}>100%</button>
                </div>
              </div>

              <div className="dev-group">
                <p className="dev-label">
                  Post-100% Loop ({treePct >= 100 ? `Active · ${loopSpeed}x` : "Grow to 100% first"})
                </p>
                <div className="dev-btn-row">
                  {([1, 4, 10, 20] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      aria-pressed={loopSpeed === spd && loopTimeOverride === null}
                      onClick={() => {
                        setDevLoopTimeOverride(null);
                        setDevLoopSpeed(spd);
                      }}
                    >
                      {spd}&times;
                    </button>
                  ))}
                  <button type="button" onClick={triggerDevShake}>
                    Shake Tree
                  </button>
                </div>
                <label className="dev-scrubber">
                  <span className="dev-label">
                    Loop Time ({loopTimeOverride === null ? "Live" : `${loopTimeOverride.toFixed(1)}s`})
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={110}
                    step={0.5}
                    value={loopTimeOverride ?? 0}
                    onChange={(e) => setDevLoopTimeOverride(e.target.valueAsNumber)}
                  />
                </label>
                {loopTimeOverride !== null && (
                  <button type="button" className="dev-close" style={{ width: "100%", fontSize: "11px" }} onClick={() => setDevLoopTimeOverride(null)}>
                    Live Play
                  </button>
                )}
                <div className="dev-btn-row">
                  {TREE_WONDERS.map((wonder) => (
                    <button
                      key={wonder.id}
                      type="button"
                      onClick={() => spawnWonderMature(wonder.id)}
                    >
                      100% {wonder.label.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="dev-group">
                <p className="dev-label">Garden Actions</p>
                <div className="dev-btn-row">
                  <button type="button" onClick={() => useFocusStore.setState({ session: { status: "ready" }, awaySince: null })}>
                    Finish Now
                  </button>
                  <button type="button" onClick={() => addGrownTrees(1)}>+1 Grown Tree</button>
                  <button type="button" onClick={() => addGrownTrees(5)}>+5 Trees</button>
                  <button type="button" onClick={almostDone}>10s Left</button>
                  <button type="button" onClick={witherNow}>Wither Tree ({timesWithered(focus.activeTree)}/{witherLimit})</button>
                  <button type="button" onClick={lastLife}>Last Life</button>
                  <button type="button" onClick={resetGarden}>Reset Garden</button>
                </div>
              </div>

              <div className="dev-group">
                <p className="dev-label">Birds (a night sky suits the owls)</p>
                <div className="dev-btn-row">
                  {STORIES.map((story) => (
                    <button key={story} type="button" onClick={() => inviteDevGuest({ story, guest: story === "hunt" ? "owl" : pickGuest() })}>{story}</button>
                  ))}
                </div>
                <div className="dev-btn-row">
                  {GUESTS.map(({ id }) => <button key={id} type="button" onClick={() => inviteDevGuest({ story: "sit", guest: id })}>{id}</button>)}
                </div>
              </div>

              <div className="dev-group">
                <label className="dev-scrubber">
                  <span className="dev-label">
                    Sky Time ({hourOverride === null ? `Device ${formatHour(displayHour)}` : `Override ${formatHour(displayHour)}`})
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={23.75}
                    step={0.25}
                    value={displayHour}
                    onChange={(e) => setDevHourOverride(e.target.valueAsNumber)}
                  />
                </label>
                <div className="dev-btn-row">
                  <button type="button" onClick={() => setDevHourOverride(6)}>Dawn 06:00</button>
                  <button type="button" onClick={() => setDevHourOverride(12)}>Noon 12:00</button>
                  <button type="button" onClick={() => setDevHourOverride(18)}>Sunset 18:00</button>
                  <button type="button" onClick={() => setDevHourOverride(0)}>Night 00:00</button>
                </div>
                {hourOverride !== null && (
                  <button type="button" className="dev-close" style={{ width: "100%", fontSize: "11px" }} onClick={() => setDevHourOverride(null)}>
                    Device Clock
                  </button>
                )}
              </div>

              <div className="dev-group">
                <label className="dev-scrubber">
                  <span className="dev-label">
                    Moon ({moonPhaseOverride === null ? "Real" : "Override"} &middot; {moonInfo.label} &middot; Day {moonInfo.lunarDay} &middot; {Math.round(moonInfo.illumination * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={0.99}
                    step={0.01}
                    value={Number(moonInfo.phase.toFixed(2))}
                    onChange={(e) => setDevMoonPhaseOverride(e.target.valueAsNumber)}
                  />
                </label>
                <div className="dev-btn-row">
                  <button type="button" onClick={() => setDevMoonPhaseOverride(0)}>New</button>
                  <button type="button" onClick={() => setDevMoonPhaseOverride(0.14)}>Crescent</button>
                  <button type="button" onClick={() => setDevMoonPhaseOverride(0.25)}>Quarter</button>
                  <button type="button" onClick={() => setDevMoonPhaseOverride(0.5)}>Full</button>
                  <button type="button" onClick={() => setDevMoonPhaseOverride(0.86)}>Waning</button>
                </div>
                {moonPhaseOverride !== null && (
                  <button type="button" className="dev-close" style={{ width: "100%", fontSize: "11px" }} onClick={() => setDevMoonPhaseOverride(null)}>
                    Real Date
                  </button>
                )}
              </div>

              <div className="dev-group">
                <p className="dev-label">Edition</p>
                <div className="dev-btn-row">
                  <button type="button" aria-pressed={edition !== false} onClick={() => setDevFree(false)}>Premium</button>
                  <button type="button" aria-pressed={edition === false} onClick={() => setDevFree(true)}>Free</button>
                </div>
              </div>

              <div className="dev-group">
                <p className="dev-label">Variants ({focus.activeTree.species})</p>
                <div className="dev-btn-row">
                  {activeSpeciesVariants.map((variant, vi) => (
                    <button
                      key={variant.name.en}
                      type="button"
                      disabled={Boolean(focus.session)}
                      aria-pressed={focus.activeTree.variantIndex === vi}
                      onClick={() => focus.selectVariant(focus.activeTree.species, vi)}
                    >
                      {variant.name.en}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    window.location.hash = "dev-trees";
                  }}
                >
                  Open Tree Catalog (26) &rarr;
                </button>
              </div>

              <p className="dev-meta">
                Forest trees: {focus.forest.length} &middot; Active: {Math.round(treeMinutes)}/{treeTarget}m &middot; Session: {focus.duration}m ({progressPct}%)
              </p>
            </div>
          )}
        </aside>
      )}
    </>
  );
}
