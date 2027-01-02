"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { ACTIVITIES } from "../../core-engine/activities";
import { focusChoices, focusNoteLimit, focusRemaining, isRooted, canCancel, deathCostsWis, holdLeft, holdLimitMs, nearestChoice, sightAt, timesWithered, treeIn, useFocusStore, witherLimit, wiltAt, type FocusTarget } from "../../store/focus";
import { currentPlace, firstPlace, PLACE_KINDS, TREES_TO_OPEN } from "../../store/places";
import { usePremium } from "../use-premium";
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
import { Introduction, type Scene } from "../onboarding";
import { blankChronicle } from "../soul/chronicle";
import { useVaultDocument } from "../vault";
import {
  COLOR_SHOWS,
  generateProceduralTree,
  growthStage,
  GROWTH_STAGES,
  isMysterySeed,
  RARITY_LABELS,
  shownRarity,
  growsIn,
  TREE_SPECIES,
} from "./garden-pcg";
import { gardenMood } from "./garden-mood";
import { placeName, type Place } from "./garden-place";
import { DockIcon } from "./dock-icons";
import { PlacePanel } from "./place-panel";
import { SeedPanel } from "./seed-panel";
import { TimeWheel } from "./time-wheel";
import { AirPanel } from "./air-panel";
import { createGardenAudio, type GardenAudio } from "./garden-audio";
import { sightRarity, weatherAt } from "./climate";
import { isNightly, mixLevels, soundsOf, WEATHERS } from "./weather";
import "./focus.css";

const GardenStage = lazy(() => import("./GardenStage"));
const NewCard = lazy(() => import("../trees/new-card"));
const text = {
  en: {
    minutes: (count: number) => `${count}m`,
    live: (count: number) => `${count} live ${count === 1 ? "friend" : "friends"}`, stage: "Paper garden",
    collection: (count: number) => count > 0 ? `Collection \u00b7 ${count} ${count === 1 ? "tree" : "trees"}` : "Collection",
    firstSeed: "Focus, and it grows",
    stay: "25s away and the tree withers", sound: "Sound", air: (now: string) => `Weather and sounds. Now: ${now}`,
    timeLeft: (minutes: number, seconds: number) => `${minutes} minutes ${seconds} seconds remaining`,
    note: "One line about this session (optional)", complete: "Complete session", 
    places: "Places", seeds: "Seeds", garden: "Garden",
    witheredTree: (tree: string) => `${tree} withered`,
    maturity: "Tree maturity progress",
    wilted: (times: number) => `Withered ${times}/${witherLimit} \u00b7 start to revive it`, lastTime: "If it withers again, it dies", healed: "One withering is healed",
    deadTree: (tree: string) => `${tree} (dead)`, died: (wis: boolean) => `Kept in your collection${wis ? " \u00b7 \u22120.1 WIS" : ""}`, seedDied: "It was only a seed. Nothing is lost", reviving: "Slowly coming back",
    nextStage: (minutes: number, stage: string) => `${stage} in ${minutes}m`,
    reaches: (stage: string) => `This session: ${stage}`,
    full: "Feeding the next seed",
    nextSeed: (tree: string) => `Next: ${tree}`,
    duration: "Session duration", unit: "min", activity: "What this session is for",
    buddies: "Focusing friends", cheer: "Cheer", goal: "For your goal",
    withering: "The tree is withering", dying: "The tree is dying", replant: "New tree", replantAnyway: "Plant anyway",
    loses: (minutes: number, wis: boolean) => `This tree dies: \u2212${minutes}m${wis ? ", \u22120.1 WIS" : ""}`, swaps: "Another seed. Only this session is lost",
    holdRule: (seconds: number) => `The tree is withering. Resume within ${seconds} seconds to keep this session.`, resumeSession: "Resume", start: "Start focus session", go: "Start",
    abandon: "Give up", abandonHint: "The tree withers slowly, you can still change your mind", cancel: "Cancel", cancelHint: "The session has only begun. Nothing is lost",
    abandoned: "Tree withered.",
    seedGrows: "Mystery Seed",
    ready: "Time is up. Complete the session.",
    grown: (tree: string, minutes: number) => `${tree} reached 100% (${minutes}m) and joined your forest!`, newPlace: "New place", timeUp: "Time is up", gained: (minutes: number) => `+${minutes}m`,
    added: (minutes: number, tree: string, grown: number, target: number) => `+${minutes}m added to ${tree} (${grown}/${target}m).`,
  },
  vi: {
    minutes: (count: number) => `${count} phút`,
    live: (count: number) => `${count} bạn online`, stage: "Khu vườn giấy",
    collection: (count: number) => count > 0 ? `Bộ sưu tập \u00b7 ${count} cây` : "Bộ sưu tập",
    firstSeed: "Tập trung để cây lớn",
    stay: "Rời 25 giây là cây héo", sound: "Âm thanh", air: (now: string) => `Thời tiết và âm thanh. Đang là: ${now}`,
    timeLeft: (minutes: number, seconds: number) => `Còn ${minutes} phút ${seconds} giây`,
    note: "Một dòng suy nghĩ (tùy chọn)", complete: "Hoàn thành phiên", 
    places: "Vùng đất", seeds: "Hạt giống", garden: "Khu vườn",
    witheredTree: (tree: string) => `${tree} đã héo`,
    maturity: "Tiến độ lớn của cây",
    wilted: (times: number) => `Héo ${times}/${witherLimit} lần \u00b7 bắt đầu để cứu cây`, lastTime: "Héo lần nữa là cây chết", healed: "Đã xóa một lần héo",
    deadTree: (tree: string) => `${tree} (đã chết)`, died: (wis: boolean) => `Đã lưu vào bộ sưu tập${wis ? " \u00b7 \u22120,1 WIS" : ""}`, seedDied: "Mới là hạt, không mất gì", reviving: "Đang hồi lại dần",
    nextStage: (minutes: number, stage: string) => `Còn ${minutes}p: ${stage}`,
    reaches: (stage: string) => `Phiên này: ${stage}`,
    full: "Đang nuôi hạt sau",
    nextSeed: (tree: string) => `Tiếp theo: ${tree}`,
    duration: "Thời lượng phiên", unit: "phút", activity: "Phiên này để làm gì",
    buddies: "Bạn bè đang tập trung", cheer: "Cổ vũ", goal: "Cho mục tiêu",
    withering: "Cây đang héo dần", dying: "Cây đang chết dần", replant: "Trồng cây mới", replantAnyway: "Vẫn trồng mới",
    loses: (minutes: number, wis: boolean) => `Cây này sẽ chết: \u2212${minutes} phút${wis ? ", \u22120,1 WIS" : ""}`, swaps: "Đổi hạt khác, chỉ mất phiên này",
    holdRule: (seconds: number) => `Cây đang héo dần. Tiếp tục trong ${seconds} giây để giữ phiên này.`, resumeSession: "Tiếp tục", start: "Bắt đầu phiên tập trung", go: "Bắt đầu",
    abandon: "Bỏ cuộc", abandonHint: "Cây héo dần, bạn vẫn kịp đổi ý", cancel: "Hủy", cancelHint: "Phiên vừa bắt đầu, chưa mất gì",
    abandoned: "Cây đã héo.",
    seedGrows: "Hạt bí ẩn",
    ready: "Hết giờ. Bấm hoàn thành phiên.",
    grown: (tree: string, minutes: number) => `${tree} đã lớn 100% (${minutes} phút) và vào khu rừng của bạn!`, newPlace: "Đất mới", timeUp: "Hết giờ", gained: (minutes: number) => `+${minutes}p`,
    added: (minutes: number, tree: string, grown: number, target: number) => `Đã cộng ${minutes} phút cho ${tree} (${grown}/${target} phút).`,
  },
};

/** A tree that was left for another one dries up in front of the player before the new seed takes its place. */
const farewellMs = 14_000;
/** So much of a dead tree's drying shows while the player can still save it. */
const dyingHusk = 0.35;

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
    activeTree,
    forest,
    justMatured,
    justDied,
    introduced,
    select,
    toggle,
    observe,
    abandon,
    replant,
    hold,
    complete,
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
  /** Another tree was asked for while this one withers, and the player has seen what that costs. */
  const [leaving, setLeaving] = useState(false);
  /** Land that the player looks at before buying it. */
  const [preview, setPreview] = useState<Place | null>(null);
  /** The SOUL goal that this session is for. It stays in memory: its title belongs to the vault. */
  const [goalId, setGoalId] = useState<string>();
  const [touches, setTouches] = useState(0);
  /** The panel that lies over the dock. */
  const [panel, setPanel] = useState<"seeds" | "places" | "air" | null>(null);
  /** How many trees there were when the player last looked at the places. */
  const [placesSeenAt, setPlacesSeenAt] = useState(-1);
  const openedFrom = useRef<typeof panel>(null);
  useEffect(() => {
    // Whoever uses the keyboard goes on from the button that opened the panel.
    if (!panel && openedFrom.current) document.querySelector<HTMLElement>(`[data-opens="${openedFrom.current}"]`)?.focus({ preventScroll: true });
    openedFrom.current = panel;
  }, [panel]);
  useEffect(() => {
    // An older version offered other lengths. A session that runs with one keeps it to its end.
    if (loaded && !session && !focusChoices.includes(duration)) select({ duration: nearestChoice(duration) });
  }, [loaded, session, duration, select]);
  const [shakeNonce, setShakeNonce] = useState(0);
  const [newCard, setNewCard] = useState(false);
  const [bloomNonce, setBloomNonce] = useState(0);
  const [flagNonce, setFlagNonce] = useState(0), plantFlag = useCallback(() => setFlagNonce((n) => n + 1), []);
  /** The film after the first session. */
  const [scene, setScene] = useState<Scene | null>(null);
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
    if (!loaded || !session || session.status === "ready") return;
    const interval = window.setInterval(() => {
      const time = Date.now();
      observe(time, document.hidden);
      setNow(time);
    }, 250);
    return () => window.clearInterval(interval);
  }, [loaded, session, observe]);

  useScreenOn(loaded && (session?.status === "running" || session?.status === "paused"));

  const premium = usePremium(), shownPlace = preview ?? currentPlace(focus, premium);
  const { biome, land } = shownPlace, hour = hourOverride ?? new Date(now).getHours(), night = hour < 5 || hour >= 20;
  // Only Premium chooses the weather and the sounds. What someone else saved waits without doing anything.
  const ownMix = premium ? mix : null;
  const sight = sightAt(focus, now), weather = preview && sight.wild ? weatherAt(preview, now) : sight.weather;
  /** What this session has found in the sky. */
  const find = session && sight.wild ? sightRarity(biome, weather) : null;
  /** Chosen by day, the northern lights and falling stars bring their night along. */
  const gardenHour = isNightly(weather) && !night ? 22.5 : hourOverride;
  const levels = useMemo(() => mixLevels(soundsOf({ biome, land }, weather), ownMix), [biome, land, weather, ownMix]);
  useEffect(() => { audioRef.current?.set(sound, levels, weather === "storm"); }, [sound, levels, weather]);
  const closePanel = useCallback(() => { setPanel(null); setPreview(null); }, []);
  const outcome = history.at(-1);
  const withered = !session && Boolean(activeTree.withered);
  /** Nothing has happened here yet: the garden shows only what a first session needs. */
  const newcomer = loaded && !premium && !session && history.length === 0 && forest.length === 0 && !isRooted(activeTree);
  const introducing = loaded && !session && !introduced && history.some(({ status }) => status === "grown");
  const farewell = session?.status === "running" && justDied !== null && now - justDied.completedAt < farewellMs;
  const died = !session || farewell ? justDied : null;
  const lastLife = timesWithered(activeTree) === witherLimit - 1;
  /** A look at a place where the tree of this garden cannot grow shows the one that waits there. */
  const elsewhere = preview && !growsIn(activeTree.species, biome) ? treeIn(focus, biome) : null;
  const wilt = elsewhere ? Number(Boolean(elsewhere.withered)) : died ? 1 : wiltAt(focus, now);
  const husk = elsewhere ? 0 : died ? 1 : lastLife && session?.status === "paused" ? dyingHusk * wilt : 0;
  const seeds = engine?.profile.mysterySeeds ?? 0;
  const seedGrows = isMysterySeed(activeTree.seed);
  const grownDone = Boolean(justMatured && !session);
  const shownTree = elsewhere ?? (grownDone && justMatured ? justMatured : died ?? activeTree);
  /** The kind of place that the newest tree has opened. */
  const opened = grownDone && placesSeenAt !== forest.length ? PLACE_KINDS.find(({ id }) => TREES_TO_OPEN[id] === forest.length && !focus.kept.includes(id)) : undefined;
  // The tree that has just grown up stands in front until the next session starts.
  // The picture takes only how many goals of SOUL are reached and how many are still open.
  const soulDocument = useVaultDocument("soul_chronicle", blankChronicle), soul = soulDocument.data;
  const goalsDone = [...(soul?.goals ?? []).map((goal) => goal.progress >= 100), ...(soul?.dreams ?? []).map((dream) => Boolean(dream.memory))];
  const reached = goalsDone.filter(Boolean).length, open = goalsDone.length - reached;
  const milestones = useMemo(() => ({ reached, open }), [reached, open]);
  const openGoals = (soul?.goals ?? []).filter((goal) => goal.progress < 100).slice(0, 3);
  const chosenGoal = openGoals.find((goal) => goal.id === goalId);
  // Behind the garden stand the trees that can grow there, and the older ones that grew up there before the region had a tree of its own.
  const forestBehind = useMemo(() => (grownDone ? forest.slice(0, -1) : forest).filter(({ species, sessions }) => growsIn(species, biome) || sessions?.at(-1)?.sight?.place.biome === biome), [forest, grownDone, biome]);
  const shownTreeData = useMemo(
    () => generateProceduralTree(shownTree.seed, { species: shownTree.species, variantIndex: shownTree.variantIndex }),
    [shownTree.seed, shownTree.species, shownTree.variantIndex],
  );
  const remaining = loaded ? Math.min(duration * 60_000, focusRemaining({ duration, session }, now)) : duration * 60_000;
  const seconds = Math.ceil(remaining / 1000);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  const sessionElapsedMinutes = session && !died ? (duration * 60_000 - remaining) / 60_000 : 0;
  const liveTreeMinutes = grownDone
    ? shownTree.targetMinutes
    : Math.min(shownTree.targetMinutes, shownTree.grownMinutes + sessionElapsedMinutes);
  const treeProgress = shownTree.targetMinutes > 0
    ? Math.min(1, Math.max(0, liveTreeMinutes / shownTree.targetMinutes))
    : 0;
  // A tree that withers keeps its size, though the minutes of its session are lost. While it recovers it slowly takes its true one.
  const stood = (elsewhere ?? died ?? activeTree).stood ?? 0, pictured = grownDone ? treeProgress : treeProgress + Math.max(0, Math.min(1, stood / shownTree.targetMinutes) - treeProgress) * wilt;
  const stage = growthStage(treeProgress), nextStage = GROWTH_STAGES[stage + 1];
  const speciesLabel = (treeProgress < COLOR_SHOWS ? shownTreeData.label : shownTreeData.variantName)[lang];
  const rarity = shownRarity(shownTreeData, treeProgress);
  const speciesName = (id: string) => TREE_SPECIES.find((item) => item.id === id)!.label[lang];
  // Where the tree is going: during a session from the minutes that passed, before one from the length that is chosen.
  const minutesAfter = shownTree.grownMinutes + duration, stageAfter = growthStage(minutesAfter / shownTree.targetMinutes);
  const afterDeath = died ? isRooted(died) ? t.died(died.wis) : t.seedDied : "";
  const outlook = died ? afterDeath
    : withered ? t.wilted(timesWithered(activeTree))
    : session && lastLife ? t.lastTime
    : wilt > 0 ? t.reviving
    : grownDone ? t.nextSeed(speciesName(activeTree.species))
    : !nextStage ? t.full
    : !session && minutesAfter >= shownTree.targetMinutes ? t.reaches(GROWTH_STAGES[GROWTH_STAGES.length - 1].label[lang])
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
    if (useFocusStore.getState().justMatured) setNewCard(true);
  };
  const running = session?.status === "running", paused = session?.status === "paused";
  const holdSeconds = Math.ceil(holdLeft(session, now) / 1000);
  const clockLabel = t.timeLeft(Math.floor(seconds / 60), seconds % 60);
  /** What another seed costs: this tree and the minutes it has from earlier sessions. */
  const cost = !isRooted(activeTree) ? t.swaps : t.loses(Math.round(activeTree.grownMinutes), leaving && deathCostsWis(now));
  const plantAnother = () => {
    if (!leaving) return setLeaving(true);
    setLeaving(false);
    const time = Date.now();
    setNow(time);
    replant(time);
  };
  const toggleSession = () => { setChoosing(false); setLeaving(false); const time = Date.now(); setNow(time); toggle(time); };
  const message = died ? `${t.deadTree(speciesLabel)}. ${afterDeath}` : withered ? t.abandoned : paused ? leaving ? cost : t.holdRule(Math.ceil((holdLimitMs - (session.held ?? 0)) / 1000)) : session?.status === "ready" ? t.ready : grownDone && justMatured ? t.grown(speciesLabel, justMatured.targetMinutes) : !session && outcome?.status === "grown" ? t.added(outcome.minutes ?? duration, speciesLabel, Math.round(activeTree.grownMinutes), activeTree.targetMinutes) : "";

  // One short line under the name of the tree, whatever happens. Only in the first session does it say what leaving does.
  const firstTime = running && history.length === 0;
  const fed = activeTree.sessions?.at(-1);
  const gained = !session && !withered && !grownDone && !died && fed && now - fed.at < 60_000 ? `${t.gained(fed.minutes)} \u00b7 ` : "";
  const line = session?.status === "ready" ? t.timeUp : paused ? leaving ? cost : lastLife ? t.dying : t.withering : firstTime ? t.stay : newcomer ? "" : seedGrows && !died ? t.seedGrows : gained + (gained && activeTree.healed === 0 ? t.healed : outlook);

  /** In the first seconds it only cancels the session. Then the first press lets the tree wither slowly, so that the player can still go on. The second one ends it now. */
  const leave = () => {
    const time = Date.now();
    setLeaving(false);
    setNow(time);
    (running ? hold : abandon)(time);
    if (!running) setNote("");
  };
  const cancels = canCancel(focus, now);
  const giveUp = <Button className="focus-abandon" title={cancels ? t.cancelHint : lastLife ? t.lastTime : t.abandonHint} onClick={leave}>{cancels ? t.cancel : t.abandon}</Button>;

  const placesLabel = opened ? `${t.places}. ${t.newPlace}: ${placeName(firstPlace(focus.home, opened.id))[lang]}` : t.places;
  const soundButton = <button type="button" className="focus-tool" aria-pressed={sound} aria-label={t.sound} title={t.sound} onClick={() => setAir({ sound: !sound })}><DockIcon name={sound ? "loud" : "quiet"} /></button>;
  const airButton = premium && (
    <button type="button" className="focus-tool" data-opens="air" aria-expanded={false} aria-label={t.air(weatherName)} title={t.air(weatherName)} onClick={() => setPanel("air")}>
      <DockIcon name={weather} />
    </button>
  );

  return (
    <section className="focus-garden" aria-label="Focus Garden" data-session={session?.status}>
      <h1 className="sr-only">Focus Garden</h1>
      <div className="focus-stage" aria-label={t.stage} role="region">
        <Suspense fallback={null}>
          <GardenStage
            fill
            progress={scene?.grown ? 1 : pictured}
            forest={forestBehind}
            seed={shownTree.seed}
            species={shownTree.species}
            rooted={isRooted(activeTree)}
            variantIndex={shownTree.variantIndex}
            biome={shownPlace.biome}
            land={shownPlace.land}
            wilt={wilt}
            husk={husk}
            running={running}
            hasSession={Boolean(session)}
            film={scene !== null}
            weather={scene ? "clear" : weather}
            target={target}
            hourOverride={scene?.hour ?? gardenHour}
            moonPhaseOverride={moonPhaseOverride}
            loopSpeed={loopSpeed}
            loopTimeOverride={loopTimeOverride}
            shakeNonce={shakeNonce}
            milestones={milestones}
            lanterns={mood.lanterns}
            lush={mood.lush}
            fog={mood.fog}
            bloomNonce={bloomNonce}
            flagNonce={flagNonce}
            onLightning={(far) => audioRef.current?.thunder(far)}
            onTouch={() => setTouches((n) => n + 1)}
          />
        </Suspense>
      </div>
      {/* The tree shows how far it is. These words are for whoever cannot see it. */}
      <progress className="sr-only" aria-label={t.maturity} value={treeProgress} max={1} />

      {panel === "seeds" && <SeedPanel onClose={closePanel} />}
      {panel === "places" && <PlacePanel preview={preview} onPreview={setPreview} onClose={closePanel} />}
      {panel === "air" && <AirPanel levels={levels} onClose={closePanel} />}
      {!panel && (
        <>
          {/* On top there are only words. Everything that can be pressed is below, near the thumb. */}
          <div className="focus-notices" hidden={Boolean(scene)}>
            <p className="sr-only" role="status">{message}{find && !died && ` ${RARITY_LABELS[find][lang]}: ${weatherName}.`}</p>
            {/* During a session it fades, so that only the garden is left. A touch brings it back. */}
            <p className="focus-bubble" data-fades={(running && !firstTime && !farewell) || undefined} key={`${shownTree.seed}|${stage}|${withered}|${Boolean(session)}|${find && weather}|${touches}`}>
              <strong>{newcomer ? t.firstSeed : died ? t.deadTree(speciesLabel) : withered ? t.witheredTree(speciesLabel) : `${GROWTH_STAGES[stage].label[lang]} \u00b7 ${speciesLabel}`}</strong>
              {find && !died && <span className="focus-mutation-pill" data-rarity={find}>&#10022; {RARITY_LABELS[find][lang]} &middot; {weatherName}</span>}
              {!withered && !died && rarity && (
                <span className="focus-mutation-pill" data-rarity={rarity.rarity}>
                  &#10022; {RARITY_LABELS[rarity.rarity][lang]} &middot; {rarity.label[lang]}
                </span>
              )}
              {line && <span>{line}</span>}
            </p>
          </div>

          {introducing ? <Introduction soul={soulDocument} onScene={setScene} onFlag={plantFlag} /> : <div className="focus-dock" data-first={newcomer || undefined}>
            {/* Another screen counts as being away, and that withers the tree. So a running session has only its own line, and so has the moment of giving up. */}
            {!running && !paused && !newcomer && (
              <div className="focus-tools" role="group" aria-label={t.garden}>
                <a href="#trees" data-news={grownDone || Boolean(died && isRooted(died)) || undefined} aria-label={t.collection(forest.length)} title={t.collection(forest.length)}><DockIcon name="trees" />{forest.length > 0 && forest.length}</a>
                {online > 0 && <a className="focus-live" href="#friends" aria-label={t.live(online)} title={t.live(online)}>{online}</a>}
                {premium && !session && (
                  <button type="button" data-opens="seeds" data-news={(seeds > 0 && !seedGrows) || undefined} aria-expanded={false} aria-label={t.seeds} title={t.seeds} onClick={() => setPanel("seeds")}>
                    <DockIcon name="seed" />
                  </button>
                )}
                {!session && <button type="button" data-opens="places" data-news={Boolean(opened) || undefined} aria-expanded={false} aria-label={placesLabel} title={placesLabel} onClick={() => { setPlacesSeenAt(forest.length); setPanel("places"); }}><DockIcon name="place" /></button>}
                {airButton}
                {soundButton}
              </div>
            )}
            {session ? (
              <>
                {chosenGoal && <p className="focus-for">{t.goal}: {chosenGoal.title}</p>}
                {session.status === "ready" ? (
                  <form className="focus-controls" onSubmit={finish}>
                    <TextField label={t.note} value={note} maxLength={focusNoteLimit} onChange={(event) => setNote(event.target.value)} />
                    <Button type="submit">{t.complete}</Button>
                  </form>
                ) : (
                  <div className="focus-run">
                    {giveUp}
                    <p className="focus-clock" role="timer" aria-label={clockLabel}>{clock}</p>
                    <div className="focus-run-end">
                    {airButton || soundButton}
                    </div>
                    {/* The tree withers while the player decides: go on with it, or leave it for another one. */}
                    {paused && (
                      <div className="focus-choice">
                        <Button className="focus-replant" data-sure={leaving || undefined} onClick={plantAnother}>{leaving ? t.replantAnyway : t.replant}</Button>
                        <Button className="focus-resume" autoFocus onClick={toggleSession}><DockIcon name="play" />{t.resumeSession} <span className="focus-left">{holdSeconds}s</span></Button>
                      </div>
                    )}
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
                  </div>
                )}
                <div className="focus-launch">
                  <Button
                    className="focus-kind" disabled={!loaded} aria-expanded={choosing} title={activityName}
                    aria-label={`${t.activity}: ${activityName}`} onClick={() => setChoosing(!choosing)}
                  >
                    <DockIcon name={activity} />
                  </Button>
                  <TimeWheel
                    values={focusChoices} value={duration} label={t.duration} unit={t.unit} valueText={t.minutes(duration)}
                    disabled={!loaded} onChange={(value) => select({ duration: value })}
                  />
                  <Button className="focus-start" disabled={!loaded} aria-label={t.start} onClick={toggleSession}>{t.go}</Button>
                </div>
              </>
            )}
          </div>}
        </>
      )}
      {newCard && justMatured && <Suspense fallback={null}><NewCard onClose={() => setNewCard(false)} /></Suspense>}
    </section>
  );
}

export default FocusGarden;
