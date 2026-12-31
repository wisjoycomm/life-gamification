"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { ACTIVITIES } from "../../core-engine/activities";
import { focusDurations, focusNoteLimit, focusRemaining, isRooted, useFocusStore, type FocusTarget } from "../../store/focus";
import { currentPlace, firstPlace, PLACE_KINDS, TREES_TO_OPEN } from "../../store/places";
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
import { Button, TextField } from "../primitives";
import { useVaultDocument } from "../vault";
import {
  COLOR_SHOWS,
  generateProceduralTree,
  growthStage,
  GROWTH_STAGES,
  isMysterySeed,
  RARITY_LABELS,
  shownRarity,
  TREE_SPECIES,
} from "./garden-pcg";
import { gardenMood } from "./garden-mood";
import { placeName, type Place } from "./garden-place";
import { DockIcon } from "./dock-icons";
import { PlacePanel } from "./place-panel";
import { TimeWheel } from "./time-wheel";
import { AirPanel } from "./air-panel";
import { createGardenAudio, type GardenAudio } from "./garden-audio";
import { mixLevels, soundsOf, weatherAt, WEATHERS } from "./weather";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
/** What the garden takes from SOUL: only how many goals are reached and how many are still open. */
const NO_GOALS: { goals?: { id: string; title: string; progress: number }[]; dreams?: { memory?: unknown }[] } = {};
const text = {
  en: {
    minutes: (count: number) => `${count}m`,
    live: (count: number) => `${count} live ${count === 1 ? "friend" : "friends"}`, stage: "Paper garden",
    collection: (count: number) => count > 0 ? `Collection \u00b7 ${count} ${count === 1 ? "tree" : "trees"}` : "Collection",
    stay: "Stay here: the tree withers after 25 seconds away.", sound: "Sound", air: (now: string) => `Weather and sounds. Now: ${now}`,
    timeLeft: (minutes: number, seconds: number) => `${minutes} minutes ${seconds} seconds remaining`,
    note: "One line about this session (optional)", complete: "Complete session", 
    chooseSeed: "Choose tree seed", chooseNextSeed: "Choose the seed for the next tree", randomSeed: "Random Seed", chooseBiome: "Choose garden biome",
    witheredTree: (tree: string) => `${tree} withered`,
    maturity: "Tree maturity progress",
    wilted: "Its minutes are safe. Start a session and it comes back to life.",
    nextStage: (minutes: number, stage: string) => `${minutes}m to the next stage: ${stage}`,
    reaches: (stage: string) => `This session takes it to: ${stage}`,
    finishes: (extra: number) => `This session finishes the tree${extra > 0 ? `. ${extra}m are left for the next seed` : ""}`,
    full: "The tree is fully grown. The rest of this session feeds the next seed.",
    nextSeed: (tree: string, minutes: number) => `Next seed: ${tree}${minutes > 0 ? `, with ${minutes}m already in it` : ""}`,
    duration: "Session duration", unit: "min", activity: "What this session is for",
    buddies: "Focusing friends", cheer: "Cheer", goal: "For your goal",
    pauseSession: "Pause", resumeSession: "Resume", start: "Start focus session", go: "Start",
    abandon: "Give up", abandonHint: "The tree withers, its minutes stay",
    abandoned: "Tree withered.",
    plantSeed: (count: number) => `Plant a Mystery Seed (${count})`, seedHint: "An Epic or Mythic form in colors no other tree has. The tree keeps its minutes.",
    seedGrows: "Your Mystery Seed is growing.",
    ready: "Time is up. Complete the session.",
    grown: (tree: string, minutes: number) => `${tree} reached 100% (${minutes}m) and joined your forest!`, seeIt: "See it in the collection", opened: (place: string) => `New place: ${place}`,
    added: (minutes: number, tree: string, grown: number, target: number) => `+${minutes}m added to ${tree} (${grown}/${target}m).`,
  },
  vi: {
    minutes: (count: number) => `${count} phút`,
    live: (count: number) => `${count} bạn online`, stage: "Khu vườn giấy",
    collection: (count: number) => count > 0 ? `Bộ sưu tập \u00b7 ${count} cây` : "Bộ sưu tập",
    stay: "Ở lại đây: rời quá 25 giây cây sẽ héo.", sound: "Âm thanh", air: (now: string) => `Thời tiết và âm thanh. Đang là: ${now}`,
    timeLeft: (minutes: number, seconds: number) => `Còn ${minutes} phút ${seconds} giây`,
    note: "Một dòng suy nghĩ (tùy chọn)", complete: "Hoàn thành phiên", 
    chooseSeed: "Chọn hạt giống", chooseNextSeed: "Chọn hạt cho cây tiếp theo", randomSeed: "Hạt ngẫu nhiên", chooseBiome: "Chọn cảnh vườn",
    witheredTree: (tree: string) => `${tree} đã héo`,
    maturity: "Tiến độ lớn của cây",
    wilted: "Số phút đã lớn vẫn còn. Bắt đầu một phiên là cây sống lại.",
    nextStage: (minutes: number, stage: string) => `Còn ${minutes} phút tới giai đoạn: ${stage}`,
    reaches: (stage: string) => `Phiên này đưa cây tới: ${stage}`,
    finishes: (extra: number) => `Phiên này đủ để cây trưởng thành${extra > 0 ? `. Dư ${extra} phút cho hạt tiếp theo` : ""}`,
    full: "Cây đã trưởng thành. Phần còn lại của phiên nuôi hạt tiếp theo.",
    nextSeed: (tree: string, minutes: number) => `Hạt tiếp theo: ${tree}${minutes > 0 ? `, đã có sẵn ${minutes} phút` : ""}`,
    duration: "Thời lượng phiên", unit: "phút", activity: "Phiên này để làm gì",
    buddies: "Bạn bè đang tập trung", cheer: "Cổ vũ", goal: "Cho mục tiêu",
    pauseSession: "Tạm dừng", resumeSession: "Tiếp tục", start: "Bắt đầu phiên tập trung", go: "Bắt đầu",
    abandon: "Bỏ cuộc", abandonHint: "Cây sẽ héo, số phút vẫn còn",
    abandoned: "Cây đã héo.",
    plantSeed: (count: number) => `Trồng Hạt giống bí ẩn (${count})`, seedHint: "Cây mang dáng Sử thi hoặc Thần thoại với màu không cây nào khác có. Số phút đã lớn được giữ nguyên.",
    seedGrows: "Hạt giống bí ẩn của bạn đang lớn.",
    ready: "Hết giờ. Bấm hoàn thành phiên.",
    grown: (tree: string, minutes: number) => `${tree} đã lớn 100% (${minutes} phút) và vào khu rừng của bạn!`, seeIt: "Xem trong bộ sưu tập", opened: (place: string) => `Mở vùng đất mới: ${place}`,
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
  const focus = useFocusStore();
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
    visit,
    sound,
    mix,
    setAir,
  } = focus;
  const engine = useStore((state) => state.engine);
  const [now, setNow] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState("");
  /** The choice of what the session is for is open. */
  const [choosing, setChoosing] = useState(false);
  const [placesOpen, setPlacesOpen] = useState(false);
  /** Land that the player looks at before buying it. */
  const [preview, setPreview] = useState<Place | null>(null);
  /** The SOUL goal that this session is for. It stays in memory: its title belongs to the vault. */
  const [goalId, setGoalId] = useState<string>();
  const [touches, setTouches] = useState(0);
  const [gardenPopupOpen, setGardenPopupOpen] = useState(false);
  const [airOpen, setAirOpen] = useState(false);
  const [shakeNonce, setShakeNonce] = useState(0);
  const [bloomNonce, setBloomNonce] = useState(0);
  const audioRef = useRef<GardenAudio | null>(null);
  const hourOverride = useSyncExternalStore(subscribeDevHour, getDevHourOverride, () => null);
  const moonPhaseOverride = useSyncExternalStore(subscribeDevMoon, getDevMoonPhaseOverride, () => null);
  const loopSpeed = useSyncExternalStore(subscribeDevLoop, getDevLoopSpeed, () => 1);
  const loopTimeOverride = useSyncExternalStore(subscribeDevLoop, getDevLoopTimeOverride, () => null);

  useEffect(() => {
    return subscribeDevShake(() => setShakeNonce((n) => n + 1));
  }, []);

  // The leaves rustle when a friend cheers.
  useEffect(() => usePartyStore.subscribe(({ cheer: next }, { cheer: before }) => {
    if (next && next !== before && !next.sent) setShakeNonce((n) => n + 1);
  }), []);

  useEffect(() => {
    const audio = audioRef.current = createGardenAudio();
    // The first tap after a visit begins also starts the sound that was on before.
    const wake = () => { if (useFocusStore.getState().sound) audio.wake(); };
    window.addEventListener("click", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("click", wake);
      window.removeEventListener("keydown", wake);
      audio.destroy();
      audioRef.current = null;
    };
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

  const shownPlace = preview ?? currentPlace(focus);
  const { biome, land } = shownPlace, weather = focus.weather === "auto" ? weatherAt(shownPlace, now) : focus.weather;
  const levels = useMemo(() => mixLevels(soundsOf({ biome, land }, weather), mix), [biome, land, weather, mix]);
  useEffect(() => { audioRef.current?.set(sound, levels, weather === "storm"); }, [sound, levels, weather]);
  const closeAir = useCallback(() => setAirOpen(false), []);
  const closePlaces = useCallback(() => { setPlacesOpen(false); setPreview(null); }, []);
  const outcome = history.at(-1);
  const withered = !session && Boolean(activeTree.withered);
  const seeds = engine?.profile.mysterySeeds ?? 0;
  const seedGrows = isMysterySeed(activeTree.seed);
  const grownDone = Boolean(justMatured && !session);
  const shownTree = grownDone && justMatured ? justMatured : activeTree;
  /** The kind of place that the newest tree has opened. */
  const opened = grownDone ? PLACE_KINDS.find(({ id }) => TREES_TO_OPEN[id] === forest.length && !focus.kept.includes(id)) : undefined;
  // The tree that has just grown up stands in front until the next session starts.
  const soul = useVaultDocument("soul_chronicle", NO_GOALS).data;
  const goalsDone = [...(soul?.goals ?? []).map((goal) => goal.progress >= 100), ...(soul?.dreams ?? []).map((dream) => Boolean(dream.memory))];
  const reached = goalsDone.filter(Boolean).length, open = goalsDone.length - reached;
  const milestones = useMemo(() => ({ reached, open }), [reached, open]);
  const openGoals = (soul?.goals ?? []).filter((goal) => goal.progress < 100).slice(0, 3);
  const chosenGoal = openGoals.find((goal) => goal.id === goalId);
  const forestBehind = useMemo(() => grownDone ? forest.slice(0, -1) : forest, [forest, grownDone]);
  const shownTreeData = useMemo(
    () => generateProceduralTree(shownTree.seed, { species: shownTree.species, variantIndex: shownTree.variantIndex }),
    [shownTree.seed, shownTree.species, shownTree.variantIndex],
  );
  const remaining = loaded ? Math.min(duration * 60_000, focusRemaining({ duration, session }, now)) : duration * 60_000;
  const seconds = Math.ceil(remaining / 1000);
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

  const activityName = ACTIVITIES.find((item) => item.id === activity)!.label[lang];
  const weatherName = WEATHERS.find(({ id }) => id === weather)!.label[lang];
  const mood = gardenMood(engine?.profile, now);
  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    complete(note);
    if (useFocusStore.getState().session) return;
    setNote("");
    setGoalId(undefined);
    setBloomNonce((n) => n + 1);
  };
  const running = session?.status === "running";
  const clockLabel = t.timeLeft(Math.floor(seconds / 60), seconds % 60);
  const toggleSession = () => { setChoosing(false); const time = Date.now(); setNow(time); toggle(time); };
  const message = withered ? t.abandoned : session?.status === "ready" ? t.ready : grownDone && justMatured ? t.grown(speciesLabel, justMatured.targetMinutes) : !session && outcome?.status === "grown" ? t.added(outcome.minutes ?? duration, speciesLabel, Math.round(activeTree.grownMinutes), activeTree.targetMinutes) : "";

  const giveUp = <Button className="focus-abandon" title={t.abandonHint} onClick={() => { abandon(Date.now()); setNote(""); }}>{t.abandon}</Button>;

  return (
    <section className="focus-garden" aria-label="Focus Garden" data-session={session?.status}>
      <h1 className="sr-only">Focus Garden</h1>
      <div className="focus-stage" aria-label={t.stage} role="region">
        <Suspense fallback={null}>
          <GardenStage
            fill
            progress={treeProgress}
            forest={forestBehind}
            seed={shownTree.seed}
            species={shownTree.species}
            preferredSpecies={preferredSpecies}
            rooted={isRooted(activeTree)}
            variantIndex={shownTree.variantIndex}
            biome={shownPlace.biome}
            land={shownPlace.land}
            covered={placesOpen || airOpen}
            withered={withered}
            running={running}
            hasSession={Boolean(session)}
            weather={weather}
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
            onOpenPlaces={() => setPlacesOpen(true)}
            onLightning={(far) => audioRef.current?.thunder(far)}
            onTouch={() => setTouches((n) => n + 1)}
            onPopupChange={setGardenPopupOpen}
          />
        </Suspense>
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
        <div className="focus-sr">
          <button type="button" aria-expanded={placesOpen} onClick={() => setPlacesOpen(true)}>{t.chooseBiome}</button>
        </div>
      </div>
      {/* The tree shows how far it is. These words are for whoever cannot see it. */}
      <progress className="sr-only" aria-label={t.maturity} value={treeProgress} max={1} />

      {placesOpen && <PlacePanel preview={preview} onPreview={setPreview} onClose={closePlaces} />}
      {airOpen && !placesOpen && <AirPanel levels={levels} onClose={closeAir} />}
      {!gardenPopupOpen && !placesOpen && !airOpen && (
        <>
          <div className="focus-corner">
            {/* Another screen counts as being away, and that withers the tree. */}
            {!running && <a className="focus-glass" href="#trees" aria-label={t.collection(forest.length)} title={t.collection(forest.length)}><DockIcon name="trees" />{forest.length > 0 && forest.length}</a>}
            {!running && online > 0 && <a className="focus-glass focus-live" href="#friends" aria-label={t.live(online)} title={t.live(online)}>{online}</a>}
            <button type="button" className="focus-glass" aria-expanded={airOpen} aria-label={t.air(weatherName)} title={t.air(weatherName)} onClick={() => { setChoosing(false); setAirOpen(true); }}>
              <DockIcon name={weather} />
            </button>
            <button type="button" className="focus-glass" aria-pressed={sound} aria-label={t.sound} title={t.sound} onClick={() => setAir({ sound: !sound })}>
              <DockIcon name={sound ? "loud" : "quiet"} />
            </button>
          </div>

          <div className="focus-notices">
            <p className="focus-toast" role="status">{message && <span key={message}>{message}</span>}</p>
            {grownDone && <a className="focus-glass" href="#trees">{t.seeIt} &rarr;</a>}
            {opened && <button type="button" className="focus-glass" onClick={() => visit(firstPlace(focus.home, opened.id))}>{t.opened(placeName(firstPlace(focus.home, opened.id))[lang])} &rarr;</button>}
            {/* Only in the first session: later the player knows it. */}
            {running && history.length === 0 && <p className="focus-bubble">{t.stay}</p>}
            {/* It fades by itself and comes back when the tree is touched or the choice changes. */}
            <p className="focus-bubble" data-fades key={`${shownTree.seed}|${stage}|${withered}|${Boolean(session)}|${touches}`}>
              <strong>{withered ? t.witheredTree(speciesLabel) : `${GROWTH_STAGES[stage].label[lang]} \u00b7 ${speciesLabel}`}</strong>
              {!withered && rarity && (
                <span className="focus-mutation-pill" data-rarity={rarity.rarity}>
                  &#10022; {RARITY_LABELS[rarity.rarity][lang]} &middot; {rarity.label[lang]}
                </span>
              )}
              <span>{seedGrows ? t.seedGrows : outlook}</span>
            </p>
          </div>

          <div className="focus-dock">
            {buddies.length > 0 && (
              <ul className="focus-buddies" aria-label={t.buddies}>
                {buddies.map((buddy) => (
                  <li key={buddy.id}>
                    <span>{buddy.name} &middot; {t.minutes(buddy.minutes)}</span>
                    <button type="button" onClick={() => cheer(buddy)}>{t.cheer}<span className="sr-only"> {buddy.name}</span></button>
                  </li>
                ))}
              </ul>
            )}
            {session ? (
              <>
                {chosenGoal && <p className="focus-for">{t.goal}: {chosenGoal.title}</p>}
                {session.status === "ready" ? (
                  <form className="focus-controls" onSubmit={finish}>
                    <TextField label={t.note} value={note} maxLength={focusNoteLimit} onChange={(event) => setNote(event.target.value)} />
                    <Button type="submit">{t.complete}</Button>
                    {giveUp}
                  </form>
                ) : (
                  <div className="focus-run">
                    {giveUp}
                    <p className="focus-clock" role="timer" aria-label={clockLabel}>{clock}</p>
                    <Button className="focus-pause" disabled={!loaded} aria-label={running ? t.pauseSession : t.resumeSession} title={running ? t.pauseSession : t.resumeSession} onClick={toggleSession}>
                      <DockIcon name={running ? "pause" : "play"} />
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <>
                {choosing && (
                  <div className="focus-targets" role="group" aria-label={t.activity}>
                    {ACTIVITIES.map((item) => (
                      <Button key={item.id} aria-pressed={activity === item.id} onClick={() => { select({ activity: item.id }); setChoosing(false); }}>
                        <DockIcon name={item.id} /> {item.label[lang]}
                      </Button>
                    ))}
                    {openGoals.map((goal) => (
                      <Button key={goal.id} className="focus-goal" aria-pressed={goalId === goal.id} onClick={() => setGoalId(goalId === goal.id ? undefined : goal.id)}>
                        &#9873; {goal.title}
                      </Button>
                    ))}
                    {seeds > 0 && <Button className="focus-seed" disabled={seedGrows} title={t.seedHint} onClick={plantMysterySeed}>{t.plantSeed(seeds)}</Button>}
                  </div>
                )}
                <div className="focus-launch">
                  <Button
                    className="focus-kind" disabled={!loaded} aria-expanded={choosing} title={activityName}
                    aria-label={`${t.activity}: ${activityName}`} data-news={(seeds > 0 && !seedGrows) || undefined} onClick={() => setChoosing(!choosing)}
                  >
                    <DockIcon name={activity} />
                  </Button>
                  <TimeWheel
                    values={focusDurations} value={duration} label={t.duration} unit={t.unit} valueText={t.minutes(duration)}
                    disabled={!loaded} onChange={(value) => select({ duration: value })}
                  />
                  <Button className="focus-start" disabled={!loaded} aria-label={t.start} onClick={toggleSession}>{t.go}</Button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default FocusGarden;
