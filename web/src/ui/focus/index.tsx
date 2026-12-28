"use client";

import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { ACTIVITIES } from "../../core-engine/activities";
import { focusDurations, focusNoteLimit, focusRemaining, isRooted, useFocusStore, type FocusTarget } from "../../store/focus";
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
import { useVaultDocument } from "../vault";
import {
  COLOR_SHOWS,
  GARDEN_BIOMES,
  generateProceduralTree,
  growthStage,
  GROWTH_STAGES,
  isMysterySeed,
  RARITY_LABELS,
  shownRarity,
  TREE_SPECIES,
  type GardenBiome,
} from "./garden-pcg";
import { gardenMood } from "./garden-mood";
import { saveBiome, savedBiome } from "./saved-biome";
import { createGentleWindAudio, type GentleWindAudio } from "./wind-audio";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
/** What the garden takes from SOUL: only how many goals are reached and how many are still open. */
const NO_GOALS: { goals?: { progress: number }[]; dreams?: { memory?: unknown }[] } = {};
const text = {
  en: {
    minutes: (count: number) => `${count}m`,
    live: (count: number) => `${count} live ${count === 1 ? "friend" : "friends"}`, stage: "Paper garden",
    collection: (count: number) => count > 0 ? `Collection \u00b7 ${count} ${count === 1 ? "tree" : "trees"}` : "Collection",
    lock: "Strict Lock", lockHint: "The tree withers after more than 25 seconds away.", zenHint: "Tap garden \u00b7 Zen Mode",
    quit: "Quit", breeze: "Toggle breeze", wind: "Wind", muted: "Muted",
    timeLeft: (minutes: number, seconds: number) => `${minutes} minutes ${seconds} seconds remaining`, focusProgress: "Focus progress",
    note: "One line about this session (optional)", complete: "Complete session", pause: "Pause", resume: "Resume", focus: "Focus",
    chooseSeed: "Choose tree seed", chooseNextSeed: "Choose the seed for the next tree", randomSeed: "Random Seed", chooseBiome: "Choose garden biome",
    witheredTree: (tree: string) => `${tree} withered`,
    growth: (grown: number, target: number, percent: number) => `Tree growth: ${grown}m / ${target}m (${percent}%)`, maturity: "Tree maturity progress",
    wilted: "Its minutes are safe. Start a session and it comes back to life.",
    nextStage: (minutes: number, stage: string) => `${minutes}m to the next stage: ${stage}`,
    reaches: (stage: string) => `This session takes it to: ${stage}`,
    finishes: (extra: number) => `This session finishes the tree${extra > 0 ? `. ${extra}m are left for the next seed` : ""}`,
    full: "The tree is fully grown. The rest of this session feeds the next seed.",
    nextSeed: (tree: string, minutes: number) => `Next seed: ${tree}${minutes > 0 ? `, with ${minutes}m already in it` : ""}`,
    duration: "Session duration", activity: "What this session is for",
    buddies: "Focusing friends", cheer: "Cheer", noBuddies: "Co-op: No friends focusing right now", friends: "Friends",
    pauseSession: "Pause Session", resumeSession: "Resume Session", start: "Start Focus Session",
    abandon: "Leave / Give up \u2192 Tree withers",
    abandoned: "Tree withered.",
    plantSeed: (count: number) => `Plant a Mystery Seed (${count})`, seedHint: "An Epic or Mythic form in colors no other tree has. The tree keeps its minutes.",
    seedGrows: "Your Mystery Seed is growing.",
    ready: "Time is up. Complete the session.",
    grown: (tree: string, minutes: number) => `${tree} reached 100% (${minutes}m) and joined your forest!`, seeIt: "See it in the collection",
    added: (minutes: number, tree: string, grown: number, target: number) => `+${minutes}m added to ${tree} (${grown}/${target}m).`,
  },
  vi: {
    minutes: (count: number) => `${count} phút`,
    live: (count: number) => `${count} bạn online`, stage: "Khu vườn giấy",
    collection: (count: number) => count > 0 ? `Bộ sưu tập \u00b7 ${count} cây` : "Bộ sưu tập",
    lock: "Khóa chặt", lockHint: "Cây sẽ héo nếu bạn rời đi quá 25 giây.", zenHint: "Chạm vào vườn \u00b7 Chế độ Zen",
    quit: "Thoát", breeze: "Bật hoặc tắt tiếng gió", wind: "Tiếng gió", muted: "Im lặng",
    timeLeft: (minutes: number, seconds: number) => `Còn ${minutes} phút ${seconds} giây`, focusProgress: "Tiến độ tập trung",
    note: "Một dòng suy nghĩ (tùy chọn)", complete: "Hoàn thành phiên", pause: "Tạm dừng", resume: "Tiếp tục", focus: "Tập trung",
    chooseSeed: "Chọn hạt giống", chooseNextSeed: "Chọn hạt cho cây tiếp theo", randomSeed: "Hạt ngẫu nhiên", chooseBiome: "Chọn cảnh vườn",
    witheredTree: (tree: string) => `${tree} đã héo`,
    growth: (grown: number, target: number, percent: number) => `Cây đã lớn: ${grown} / ${target} phút (${percent}%)`, maturity: "Tiến độ lớn của cây",
    wilted: "Số phút đã lớn vẫn còn. Bắt đầu một phiên là cây sống lại.",
    nextStage: (minutes: number, stage: string) => `Còn ${minutes} phút tới giai đoạn: ${stage}`,
    reaches: (stage: string) => `Phiên này đưa cây tới: ${stage}`,
    finishes: (extra: number) => `Phiên này đủ để cây trưởng thành${extra > 0 ? `. Dư ${extra} phút cho hạt tiếp theo` : ""}`,
    full: "Cây đã trưởng thành. Phần còn lại của phiên nuôi hạt tiếp theo.",
    nextSeed: (tree: string, minutes: number) => `Hạt tiếp theo: ${tree}${minutes > 0 ? `, đã có sẵn ${minutes} phút` : ""}`,
    duration: "Thời lượng phiên", activity: "Phiên này để làm gì",
    buddies: "Bạn bè đang tập trung", cheer: "Cổ vũ", noBuddies: "Co-op: Chưa có bạn nào đang tập trung", friends: "Bạn bè",
    pauseSession: "Tạm dừng phiên", resumeSession: "Tiếp tục phiên", start: "Bắt đầu phiên tập trung",
    abandon: "Rời đi / Bỏ cuộc \u2192 Cây héo",
    abandoned: "Cây đã héo.",
    plantSeed: (count: number) => `Trồng Hạt giống bí ẩn (${count})`, seedHint: "Cây mang dáng Sử thi hoặc Thần thoại với màu không cây nào khác có. Số phút đã lớn được giữ nguyên.",
    seedGrows: "Hạt giống bí ẩn của bạn đang lớn.",
    ready: "Hết giờ. Bấm hoàn thành phiên.",
    grown: (tree: string, minutes: number) => `${tree} đã lớn 100% (${minutes} phút) và vào khu rừng của bạn!`, seeIt: "Xem trong bộ sưu tập",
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
    activity,
    target,
    session,
    history,
    preferredSpecies,
    activeTree,
    forest,
    justMatured,
    select,
    selectSpecies,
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
  const [zenMode, setZenMode] = useState(false);
  const [gardenPopupOpen, setGardenPopupOpen] = useState(false);
  const [windEnabled, setWindEnabled] = useState(false);
  const [shakeNonce, setShakeNonce] = useState(0);
  const [bloomNonce, setBloomNonce] = useState(0);
  const windAudioRef = useRef<GentleWindAudio | null>(null);
  const hourOverride = useSyncExternalStore(subscribeDevHour, getDevHourOverride, () => null);
  const moonPhaseOverride = useSyncExternalStore(subscribeDevMoon, getDevMoonPhaseOverride, () => null);
  const loopSpeed = useSyncExternalStore(subscribeDevLoop, getDevLoopSpeed, () => 1);
  const loopTimeOverride = useSyncExternalStore(subscribeDevLoop, getDevLoopTimeOverride, () => null);
  const chooseBiome = (next: GardenBiome) => {
    setBiome(next);
    saveBiome(next);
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

  useEffect(() => setBiome(savedBiome()), []);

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
  const withered = !session && Boolean(activeTree.withered);
  const seeds = engine?.profile.mysterySeeds ?? 0;
  const seedGrows = isMysterySeed(activeTree.seed);
  const grownDone = Boolean(justMatured && !session);
  const shownTree = grownDone && justMatured ? justMatured : activeTree;
  // The tree that has just grown up stands in front until the next session starts.
  const soul = useVaultDocument("soul_chronicle", NO_GOALS).data;
  const goalsDone = [...(soul?.goals ?? []).map((goal) => goal.progress >= 100), ...(soul?.dreams ?? []).map((dream) => Boolean(dream.memory))];
  const reached = goalsDone.filter(Boolean).length, open = goalsDone.length - reached;
  const milestones = useMemo(() => ({ reached, open }), [reached, open]);
  const forestBehind = useMemo(() => grownDone ? forest.slice(0, -1) : forest, [forest, grownDone]);
  const shownTreeData = useMemo(
    () => generateProceduralTree(shownTree.seed, { species: shownTree.species, variantIndex: shownTree.variantIndex }),
    [shownTree.seed, shownTree.species, shownTree.variantIndex],
  );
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
  const stage = growthStage(treeProgress), nextStage = GROWTH_STAGES[stage + 1];
  const speciesLabel = (treeProgress < COLOR_SHOWS ? shownTreeData.label : shownTreeData.variantName)[lang];
  const rarity = shownRarity(shownTreeData, treeProgress);
  const speciesName = (id: string) => TREE_SPECIES.find((item) => item.id === id)!.label[lang];
  // Where the tree is going: during a session from the minutes that passed, before one from the length that is chosen.
  const minutesAfter = shownTree.grownMinutes + duration, stageAfter = growthStage(minutesAfter / shownTree.targetMinutes);
  const outlook = withered ? t.wilted
    : grownDone ? t.nextSeed(speciesName(activeTree.species), activeTree.grownMinutes)
    : !nextStage ? t.full
    : !session && minutesAfter >= shownTree.targetMinutes ? t.finishes(minutesAfter - shownTree.targetMinutes)
    : !session && stageAfter > stage ? t.reaches(GROWTH_STAGES[stageAfter].label[lang])
    : t.nextStage(Math.ceil(nextStage.from * shownTree.targetMinutes - liveTreeMinutes), nextStage.label[lang]);

  const mood = gardenMood(engine?.profile, now);
  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    complete(note);
    if (useFocusStore.getState().session) return;
    setNote("");
    setBloomNonce((n) => n + 1);
    // The answer of the garden must be in view.
    event.currentTarget.closest("section.focus-garden")?.scrollIntoView();
  };

  return (
    <section className="focus-garden" aria-label="Focus Garden">
      <header className="focus-header">
        <h1>Focus Garden</h1>
        <div className="focus-header-actions">
          <a className="focus-live" href="#friends" data-empty={online === 0 || undefined}>{t.live(online)}</a>
        </div>
      </header>

      <Card className="focus-stage" data-zen={zenMode || undefined} aria-label={t.stage} role="region">
        <Suspense fallback={null}>
          <GardenStage
            progress={treeProgress}
            forest={forestBehind}
            seed={shownTree.seed}
            species={shownTree.species}
            preferredSpecies={preferredSpecies}
            rooted={isRooted(activeTree)}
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
            milestones={milestones}
            lanterns={mood.lanterns}
            lush={mood.lush}
            fog={mood.fog}
            bloomNonce={bloomNonce}
            onSelectSpecies={selectSpecies}
            onSelectBiome={chooseBiome}
            onEnterZen={enterZen}
            onPopupChange={setGardenPopupOpen}
          />
        </Suspense>

        {!zenMode ? (
          !gardenPopupOpen && (
            <>
              <div className="focus-badges">
                {/* Another screen counts as being away, and that withers the tree. */}
                {session?.status === "running" ? <span>{t.collection(forest.length)}</span> : <a href="#trees">{t.collection(forest.length)} &rarr;</a>}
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
                <form className="focus-controls" onSubmit={finish}>
                  <TextField label={t.note} value={note} maxLength={focusNoteLimit} onChange={(event) => setNote(event.target.value)} />
                  <Button type="submit">{t.complete}</Button>
                </form>
              ) : (
                <div className="focus-zen-actions">
                  <Button disabled={!loaded} onClick={() => { const time = Date.now(); setNow(time); toggle(time); }}>
                    {session?.status === "running" ? t.pause : session?.status === "paused" ? t.resume : t.focus}
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        {!session && (
          <div className="focus-sr" role="group" aria-label={isRooted(activeTree) ? t.chooseNextSeed : t.chooseSeed}>
            <button type="button" aria-pressed={preferredSpecies === "auto"} onClick={() => selectSpecies("auto")}>{t.randomSeed}</button>
            {TREE_SPECIES.map((item) => (
              <button key={item.id} type="button" aria-pressed={preferredSpecies === item.id} onClick={() => selectSpecies(item.id)}>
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
          {withered ? t.witheredTree(speciesLabel) : `${GROWTH_STAGES[stage].label[lang]} \u00b7 ${speciesLabel}`} &middot; {ACTIVITIES.find((item) => item.id === activity)!.label[lang]}
          {!withered && rarity && (
            <span className="focus-mutation-pill" data-rarity={rarity.rarity}>
              &#10022; {RARITY_LABELS[rarity.rarity][lang]} &middot; {rarity.label[lang]}
            </span>
          )}
        </p>
        <p className="focus-clock" role="timer" aria-label={t.timeLeft(Math.floor(seconds / 60), seconds % 60)}>{clock}</p>
        <progress className="focus-progress" aria-label={t.focusProgress} value={progress} max={1} />
        <div className="focus-tree-growth">
          <span>{t.growth(Math.floor(liveTreeMinutes), shownTree.targetMinutes, Math.floor(treeProgress * 100))}</span>
          <div className="focus-tree-track">
            <progress className="focus-tree-bar" aria-label={t.maturity} value={treeProgress} max={1} />
            {GROWTH_STAGES.slice(1, -1).map(({ id, from }) => <i key={id} style={{ insetInlineStart: `${from * 100}%` }} />)}
          </div>
          <span>{outlook}</span>
        </div>
        <div className="focus-durations" role="group" aria-label={t.duration}>
          {focusDurations.map((value) => (
            <Button key={value} disabled={!loaded || !!session} aria-pressed={duration === value} onClick={() => select({ duration: value })}>
              {t.minutes(value)}
            </Button>
          ))}
        </div>
      </Card>

      <div className="focus-targets" role="group" aria-label={t.activity}>
        {ACTIVITIES.map((item) => (
          <Button key={item.id} disabled={!loaded || !!session} aria-pressed={activity === item.id} onClick={() => select({ activity: item.id })}>
            {item.label[lang]}{activity === item.id && <span aria-hidden="true">&#10003;</span>}
          </Button>
        ))}
      </div>

      {(seeds > 0 || seedGrows) && (
        <div className="focus-seed">
          {seeds > 0 && <Button disabled={!loaded || !!session || seedGrows} onClick={plantMysterySeed}>{t.plantSeed(seeds)}</Button>}
          <p>{seedGrows ? t.seedGrows : t.seedHint}</p>
        </div>
      )}

      {buddies.length > 0 ? (
        <ul className="focus-buddies" aria-label={t.buddies}>
          {buddies.map((buddy) => (
            <li key={buddy.id}>
              <span>{buddy.name} &middot; {t.minutes(buddy.minutes)}</span>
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
        <form className="focus-controls" onSubmit={finish}>
          <TextField label={t.note} value={note} maxLength={focusNoteLimit} onChange={(event) => setNote(event.target.value)} />
          <Button type="submit">{t.complete}</Button>
        </form>
      ) : (
        <div className="focus-controls">
          <Button disabled={!loaded} onClick={() => { const time = Date.now(); setNow(time); toggle(time); }}>
            {session?.status === "running" ? t.pauseSession : session?.status === "paused" ? t.resumeSession : t.start}
          </Button>
        </div>
      )}
      {session ? <Button className="focus-abandon" onClick={() => { abandon(Date.now()); setNote(""); }}>
        {t.abandon}
      </Button> : <p className="focus-abandon-hint">{t.abandon}</p>}
      <p className="focus-feedback" role="status">{withered ? t.abandoned : session?.status === "ready" ? t.ready : grownDone && justMatured ? t.grown(speciesLabel, justMatured.targetMinutes) : !session && outcome?.status === "grown" ? t.added(outcome.minutes ?? duration, speciesLabel, Math.round(activeTree.grownMinutes), activeTree.targetMinutes) : ""}</p>
      {grownDone && <p className="focus-coop-note"><a href="#trees">{t.seeIt} &rarr;</a></p>}
    </section>
  );
}

export default FocusGarden;
