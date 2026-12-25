"use client";

import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useLang } from "../../config/language";
import { focusXp } from "../../core-engine/intents";
import { focusDurations, focusNoteLimit, focusRemaining, leavingCosts, useFocusStore, type FocusTarget } from "../../store/focus";
import { cheer, usePartyStore } from "../../store/party";
import { useStore } from "../../store/store";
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
  isMysterySeed,
  RARITY_LABELS,
  TREE_SPECIES,
  type GardenBiome,
} from "./garden-pcg";
import { createGentleWindAudio, type GentleWindAudio } from "./wind-audio";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
const text = {
  en: {
    targets: { INT: "Deep Work", PROF: "Skill Practice" }, minutes: (count: number) => `${count}m`,
    limit: "Daily XP limit reached.", ceiling: (stat: FocusTarget) => `${stat} is at its ceiling: pass the Rank-Up Test to raise it.`,
    skins: "Skins", live: (count: number) => `${count} live ${count === 1 ? "friend" : "friends"}`, stage: "Paper garden",
    living: (count: number) => count > 0 ? `Living Garden \u00b7 ${count} ${count === 1 ? "tree" : "trees"}` : "Living Paper Garden",
    lock: "Strict Lock", lockHint: "The tree withers after more than 25 seconds away.", zenHint: "Tap garden \u00b7 Zen Mode",
    quit: "Quit", breeze: "Toggle breeze", wind: "Wind", muted: "Muted",
    timeLeft: (minutes: number, seconds: number) => `${minutes} minutes ${seconds} seconds remaining`, focusProgress: "Focus progress",
    note: "Write a one-line output note", complete: "Complete session", pause: "Pause", resume: "Resume", focus: "Focus",
    chooseSeed: "Choose tree seed", randomSeed: "Random Seed", chooseBiome: "Choose garden biome",
    witheredTree: (tree: string) => `${tree} withered`,
    growth: (grown: number, target: number, percent: number) => `Tree growth: ${grown}m / ${target}m (${percent}%)`, maturity: "Tree maturity progress",
    duration: "Session duration", target: "Target stat", active: "Active", select: "Select",
    reward: (xp: number, stat: FocusTarget) => `Reward: 1-line output \u00b7 +${xp} ${stat}-XP`, cap: "Full XP up to 400 per stat each day, then half up to 600",
    buddies: "Focusing friends", cheer: "Cheer", noBuddies: "Co-op: No friends focusing right now", friends: "Friends",
    pauseSession: "Pause Session", resumeSession: "Resume Session", start: "Start Focus Session",
    abandon: (costs: boolean) => `Leave / Give up \u2192 Tree withers${costs ? " & -0.1 WIS" : ""}`,
    abandoned: (wis = 0) => `Tree withered.${wis > 0 ? ` -${wis} WIS.` : ""}`,
    plantSeed: (count: number) => `Plant a Mystery Seed (${count})`, seedHint: "An Epic or Mythic form in colors no other tree has. The tree keeps its minutes.",
    seedGrows: "Your Mystery Seed is growing.",
    ready: "Time is up. Add an output note to finish.",
    grown: (tree: string, minutes: number) => `${tree} reached 100% (${minutes}m) and joined your forest!`,
    added: (minutes: number, tree: string, grown: number, target: number) => `+${minutes}m added to ${tree} (${grown}/${target}m).`,
  },
  vi: {
    targets: { INT: "Làm việc sâu", PROF: "Luyện kỹ năng" }, minutes: (count: number) => `${count} phút`,
    limit: "Đã đạt giới hạn XP hôm nay.", ceiling: (stat: FocusTarget) => `${stat} đã chạm trần: hãy đạt bài thi Rank-Up để nâng trần.`,
    skins: "Giao diện", live: (count: number) => `${count} bạn online`, stage: "Khu vườn giấy",
    living: (count: number) => count > 0 ? `Vườn của bạn \u00b7 ${count} cây` : "Khu vườn giấy",
    lock: "Khóa chặt", lockHint: "Cây sẽ héo nếu bạn rời đi quá 25 giây.", zenHint: "Chạm vào vườn \u00b7 Chế độ Zen",
    quit: "Thoát", breeze: "Bật hoặc tắt tiếng gió", wind: "Tiếng gió", muted: "Im lặng",
    timeLeft: (minutes: number, seconds: number) => `Còn ${minutes} phút ${seconds} giây`, focusProgress: "Tiến độ tập trung",
    note: "Ghi một dòng về kết quả", complete: "Hoàn thành phiên", pause: "Tạm dừng", resume: "Tiếp tục", focus: "Tập trung",
    chooseSeed: "Chọn hạt giống", randomSeed: "Hạt ngẫu nhiên", chooseBiome: "Chọn cảnh vườn",
    witheredTree: (tree: string) => `${tree} đã héo`,
    growth: (grown: number, target: number, percent: number) => `Cây đã lớn: ${grown} / ${target} phút (${percent}%)`, maturity: "Tiến độ lớn của cây",
    duration: "Thời lượng phiên", target: "Chỉ số nhận XP", active: "Đang chọn", select: "Chọn",
    reward: (xp: number, stat: FocusTarget) => `Phần thưởng: ghi 1 dòng kết quả \u00b7 +${xp} ${stat}-XP`, cap: "Đủ XP đến 400 cho mỗi chỉ số mỗi ngày, sau đó còn một nửa đến 600",
    buddies: "Bạn bè đang tập trung", cheer: "Cổ vũ", noBuddies: "Co-op: Chưa có bạn nào đang tập trung", friends: "Bạn bè",
    pauseSession: "Tạm dừng phiên", resumeSession: "Tiếp tục phiên", start: "Bắt đầu phiên tập trung",
    abandon: (costs: boolean) => `Rời đi / Bỏ cuộc \u2192 Cây héo${costs ? " & -0.1 WIS" : ""}`,
    abandoned: (wis = 0) => `Cây đã héo.${wis > 0 ? ` -${wis} WIS.` : ""}`,
    plantSeed: (count: number) => `Trồng Hạt giống bí ẩn (${count})`, seedHint: "Cây mang dáng Sử thi hoặc Thần thoại với màu không cây nào khác có. Số phút đã lớn được giữ nguyên.",
    seedGrows: "Hạt giống bí ẩn của bạn đang lớn.",
    ready: "Hết giờ. Ghi một dòng kết quả để hoàn tất.",
    grown: (tree: string, minutes: number) => `${tree} đã lớn 100% (${minutes} phút) và vào khu rừng của bạn!`,
    added: (minutes: number, tree: string, grown: number, target: number) => `Đã cộng ${minutes} phút cho ${tree} (${grown}/${target} phút).`,
  },
};

/** Keeps the screen on. A phone that turns it off hides the page, and that withers the tree. */
function useScreenOn(running: boolean) {
  useEffect(() => {
    if (!running) return;
    let lock: WakeLockSentinel | undefined, over = false;
    const ask = () => {
      if (document.hidden) return;
      // Not every browser has it, and one that saves battery can refuse.
      navigator.wakeLock?.request("screen").then((next) => { if (over) void next.release(); else lock = next; }, () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask); // The browser ends the lock when the page is hidden.
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [running]);
}

export type FocusBuddy = { id: string; name: string; minutes: number; target?: FocusTarget };

/** `buddies` are friends in a session right now, `online` counts all friends who have the app open. */
export function FocusGarden({ buddies = [], online = 0 }: { buddies?: readonly FocusBuddy[]; online?: number }) {
  const lang = useLang();
  const t = text[lang];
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
    plantMysterySeed,
    toggle,
    observe,
    abandon,
    complete,
  } = useFocusStore();
  const engine = useStore((state) => state.engine);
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

  // The leaves rustle when a friend cheers.
  useEffect(() => usePartyStore.subscribe(({ cheer: next }, { cheer: before }) => {
    if (next && next !== before && !next.sent) setShakeNonce((n) => n + 1);
  }), []);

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

  useScreenOn(loaded && session?.status === "running");

  const outcome = history.at(-1);
  const reward = outcome?.status === "grown" ? outcome.reward : undefined;
  const rewardNote = outcome?.status !== "grown" || !reward ? ""
    : `${reward.xp > 0 ? ` +${reward.xp} ${outcome.target}-XP.` : ` ${t.limit}`}${reward.locked ? ` ${t.ceiling(outcome.target)}` : ""}`;
  const withered = !session && outcome?.status === "withered" && !previewFresh;
  const costs = leavingCosts(engine, now);
  const seeds = engine?.profile.mysterySeeds ?? 0;
  const seedGrows = isMysterySeed(activeTree.seed);
  const grownDone = Boolean(justMatured && !session && !previewFresh);
  const shownTree = grownDone && justMatured ? justMatured : activeTree;
  const grown = forest.length;
  const grownSeeds = useMemo(() => forest.map((tree) => tree.seed), [forest]);
  const grownSpecies = useMemo(() => forest.map((tree) => tree.species), [forest]);
  const shownTreeData = useMemo(
    () => generateProceduralTree(shownTree.seed, { species: shownTree.species, variantIndex: shownTree.variantIndex }),
    [shownTree.seed, shownTree.species, shownTree.variantIndex],
  );
  const speciesLabel = shownTreeData.variantName[lang];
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
  const stageLabel = growthStageLabel(treeProgress, Boolean(session), grownDone)[lang];

  return (
    <section className="focus-garden" aria-label="Focus Garden">
      <header className="focus-header">
        <h1>Focus Garden</h1>
        <div className="focus-header-actions">
          <a className="focus-skin-link" href="#settings">{t.skins}</a>
          <a className="focus-live" href="#friends" data-empty={online === 0 || undefined}>{t.live(online)}</a>
        </div>
      </header>

      <Card className="focus-stage" data-zen={zenMode || undefined} aria-label={t.stage} role="region">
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
                  <span>{t.living(grown)}</span>
                </div>
                <span title={t.lockHint}>{t.lock}</span>
              </div>
              <span className="focus-zen-hint">{t.zenHint}</span>
            </>
          )
        ) : (
          <>
            <div className="focus-zen-top">
              <button type="button" className="focus-glass-btn" onClick={exitZen}>
                {t.quit}
              </button>
              <button
                type="button"
                className="focus-glass-btn"
                aria-pressed={windEnabled}
                onClick={() => { void toggleWind(); }}
                aria-label={t.breeze}
              >
                &#8779; {windEnabled ? t.wind : t.muted}
              </button>
            </div>
            <div className="focus-zen-hud">
              <p className="focus-zen-clock" role="timer" aria-label={t.timeLeft(Math.floor(seconds / 60), seconds % 60)}>{clock}</p>
              <progress className="focus-progress focus-zen-progress" aria-label={t.focusProgress} value={progress} max={1} />
              {session?.status === "ready" ? (
                <form className="focus-controls" onSubmit={(event) => {
                  event.preventDefault();
                  complete(note);
                  if (!useFocusStore.getState().session) {
                    setNote("");
                    setPreviewFresh(false);
                  }
                }}>
                  <TextField label={t.note} value={note} maxLength={focusNoteLimit} required onChange={(event) => setNote(event.target.value)} />
                  <Button type="submit" disabled={!note.trim()}>{t.complete}</Button>
                </form>
              ) : (
                <div className="focus-zen-actions">
                  <Button disabled={!loaded} onClick={() => { const time = Date.now(); setPreviewFresh(false); setNow(time); toggle(time); }}>
                    {session?.status === "running" ? t.pause : session?.status === "paused" ? t.resume : t.focus}
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        {!session && (
          <div className="focus-sr" role="group" aria-label={t.chooseSeed}>
            <button type="button" aria-pressed={preferredSpecies === "auto"} onClick={() => { setPreviewFresh(true); selectSpecies("auto"); }}>{t.randomSeed}</button>
            {TREE_SPECIES.map((item) => (
              <button key={item.id} type="button" aria-pressed={preferredSpecies === item.id} onClick={() => { setPreviewFresh(true); selectSpecies(item.id); }}>
                {item.label[lang]} ({t.minutes(item.growthMinutes)})
              </button>
            ))}
          </div>
        )}
        {!zenMode && (
          <div className="focus-sr" role="group" aria-label={t.chooseBiome}>
            {GARDEN_BIOMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
                {item.label[lang]}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card className="focus-timer">
        <p className="focus-mode">
          {withered ? t.witheredTree(speciesLabel) : `${stageLabel} \u00b7 ${speciesLabel}`} &middot; {t.targets[target]}
          {!withered && shownTreeData.rarity && (
            <span className="focus-mutation-pill" data-rarity={shownTreeData.rarity}>
              &#10022; {RARITY_LABELS[shownTreeData.rarity][lang]} &middot; {shownTreeData.rarityLabel?.[lang]}
            </span>
          )}
        </p>
        <p className="focus-clock" role="timer" aria-label={t.timeLeft(Math.floor(seconds / 60), seconds % 60)}>{clock}</p>
        <progress className="focus-progress" aria-label={t.focusProgress} value={progress} max={1} />
        <div className="focus-tree-growth">
          <span>{t.growth(Math.round(liveTreeMinutes), shownTree.targetMinutes, treePct)}</span>
          <progress className="focus-tree-bar" aria-label={t.maturity} value={treeProgress} max={1} />
        </div>
        <div className="focus-durations" role="group" aria-label={t.duration}>
          {focusDurations.map((value) => (
            <Button key={value} disabled={!loaded || !!session} aria-pressed={duration === value} onClick={() => select({ duration: value })}>
              {t.minutes(value)}
            </Button>
          ))}
        </div>
        {!zenMode && (
          <div className="focus-sr" role="group" aria-label={t.chooseBiome}>
            {GARDEN_BIOMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
                {item.label[lang]}
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="focus-targets" role="group" aria-label={t.target}>
        {(["INT", "PROF"] as const).map((value) => (
          <Button key={value} disabled={!loaded || !!session} aria-pressed={target === value} onClick={() => select({ target: value })}>
            <span>{value} &middot; {t.targets[value]}</span>
            <span className="focus-target-mark">{target === value ? `${t.active} \u2713` : t.select}</span>
          </Button>
        ))}
      </div>

      {(seeds > 0 || seedGrows) && (
        <div className="focus-seed">
          {seeds > 0 && <Button disabled={!loaded || !!session || seedGrows} onClick={() => { setPreviewFresh(true); plantMysterySeed(); }}>{t.plantSeed(seeds)}</Button>}
          <p>{seedGrows ? t.seedGrows : t.seedHint}</p>
        </div>
      )}

      <Card className="focus-rewards">
        <p>{t.reward(focusXp[duration], target)}</p>
        <p>{t.cap}</p>
        {!zenMode && (
          <div className="focus-sr" role="group" aria-label={t.chooseBiome}>
            {GARDEN_BIOMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={biome === item.id} onClick={() => chooseBiome(item.id)}>
                {item.label[lang]}
              </button>
            ))}
          </div>
        )}
      </Card>

      {buddies.length > 0 ? (
        <ul className="focus-buddies" aria-label={t.buddies}>
          {buddies.map((buddy) => (
            <li key={buddy.id}>
              <span>{buddy.name} &middot; {t.minutes(buddy.minutes)} ({buddy.target ?? "Co-op"})</span>
              <button type="button" onClick={() => cheer(buddy)}>{t.cheer}<span className="sr-only"> {buddy.name}</span></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="focus-coop-note">
          {t.noBuddies} &middot; <a href="#friends">{t.friends} &rarr;</a>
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
          <TextField label={t.note} value={note} maxLength={focusNoteLimit} required onChange={(event) => setNote(event.target.value)} />
          <Button type="submit" disabled={!note.trim()}>{t.complete}</Button>
        </form>
      ) : (
        <div className="focus-controls">
          <Button disabled={!loaded} onClick={() => { const time = Date.now(); setPreviewFresh(false); setNow(time); toggle(time); }}>
            {session?.status === "running" ? t.pauseSession : session?.status === "paused" ? t.resumeSession : t.start}
          </Button>
        </div>
      )}
      {session ? <Button className="focus-abandon" onClick={() => { setPreviewFresh(false); abandon(Date.now()); setNote(""); }}>
        {t.abandon(costs)}
      </Button> : <p className="focus-abandon-hint">{t.abandon(costs)}</p>}
      <p className="focus-feedback" role="status">{withered ? t.abandoned(outcome.wisLost) : session?.status === "ready" ? t.ready : grownDone && justMatured ? t.grown(speciesLabel, justMatured.targetMinutes) + rewardNote : !session && outcome?.status === "grown" ? t.added(outcome.minutes ?? duration, speciesLabel, Math.round(activeTree.grownMinutes), activeTree.targetMinutes) + rewardNote : ""}</p>
    </section>
  );
}

export default FocusGarden;
