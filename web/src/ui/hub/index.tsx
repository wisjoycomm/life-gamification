"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { defaultTheme } from "../../config/themes";
import { STAT_KEYS, type Profile } from "../../core-engine";
import { buildSnapshot, completeRun, startRun, type GameHostSnapshot, type GameRunResult } from "../../game-hub";
import { entryMana, gameId } from "../../games/ink-dungeon/rules";
import { useStore } from "../../store/store";
import { Button, Card, StatValue } from "../primitives";
import { primaryViews, sidebarViews, viewHref } from "../shell/navigation";
import { starterProfile } from "../status/status-data";
import "./hub.css";

type Cartridge = (typeof import("../../games/ink-dungeon"))["default"];
type Run = { Cartridge: ComponentType<Parameters<Cartridge>[0]>; snapshot: GameHostSnapshot; startedAt: number };
type Player = { snapshot: GameHostSnapshot; skills: { name: string; mastery: number }[]; tempo: string };
type Monthly = { focusMinutes: number; questsCompleted: number; runsCompleted: number };
const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

async function loadPlayer(signal?: AbortSignal): Promise<Player> {
  const response = await fetch("/api/v1/state", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Player state unavailable");
  const { profile, skills, weeklyPlan } = await response.json() as {
    profile?: Profile & { shards?: number }; skills?: unknown; weeklyPlan?: { tempoMode?: string };
  };
  if (!number(profile?.level) || !number(profile?.mana) || !STAT_KEYS.every(key => number(profile.stats?.[key]?.value))) {
    throw new Error("Invalid player state");
  }
  return {
    snapshot: buildSnapshot(profile, { shards: number(profile.shards) ? profile.shards : 0, themeId: defaultTheme, runToken: "" }),
    tempo: weeklyPlan?.tempoMode === "sprint" ? "Sprint" : weeklyPlan?.tempoMode === "recovery" ? "Recovery" : "Normal",
    skills: Array.isArray(skills) ? skills.filter(skill => typeof skill?.name === "string" && number(skill.mastery)) : [],
  };
}

function Navigation({ desktop = false }: { desktop?: boolean }) {
  return <nav aria-label={desktop ? "LifeOS views" : "LifeOS tabs"} className={desktop ? "hub-side-nav" : "hub-tabs"}>
    {(desktop ? sidebarViews : primaryViews).map(([view, label]) => (
      <a key={view} aria-current={view === "hub" ? "page" : undefined} href={viewHref(view)}>
        {label}{desktop && (view === "friends" || view === "soul") ? " \u00b7 Vault" : ""}
      </a>
    ))}
  </nav>;
}

function Portfolio({ player, monthly }: { player?: Player; monthly?: Monthly }) {
  return <Card className="hub-portfolio">
    <header><h2>PROF Skill Portfolio</h2>{player && <span className="hub-pill indigo">PROF · {player.snapshot.stats.PROF}</span>}</header>
    {player?.skills.length ? [...player.skills].sort((a, b) => b.mastery - a.mastery).slice(0, 3).map(skill => (
      <Card className="hub-skill" key={skill.name + skill.mastery}><strong>{skill.name}</strong><p>Mastery · {skill.mastery}</p></Card>
    )) : <p className="hub-empty">{player ? "No skills logged yet." : "Portfolio unavailable."}</p>}
    <h2 className="hub-paper-title">Monthly Paper Card</h2>
    <Card className="hub-paper">
      <p className="hub-kicker">{new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date())}{player && ` · LV.${player.snapshot.playerLevel}`}</p>
      {monthly ? <p>{monthly.focusMinutes} focus minutes<br />{monthly.questsCompleted} quests completed<br />{monthly.runsCompleted} cartridge runs</p>
        : <p>Monthly activity unavailable.</p>}
      {player && <p className="hub-axis-list">{STAT_KEYS.map(key => <span key={key}>{key} {player.snapshot.stats[key]}</span>)}</p>}
      <p className="hub-private">Private Vault hidden</p>
      <p className="hub-empty">Available: Weekly · Monthly · Yearly</p>
    </Card>
    {/* ponytail: The PNG action belongs to Reports (T-18); enable it when that exporter is wired. */}
    <Button disabled>Export Shareable Card (PNG)</Button>
  </Card>;
}

const cards = [
  ["PIXIJS", "PIXIJS MODULE", "Ink Dungeon", "Ink Dungeon (1–2 min)", "1–2m · 8-Stat Checks", "D&D checks across all eight stats.", `${entryMana} Mana → Shards`, "sage"],
  ["PIXIJS", "PIXIJS MODULE", "Camp Garden", "Camp Garden Builder", "Arrange Focus Trees", "Place trees from Focus & SOUL Bucket List relics.", "& SOUL Relics", "", "Party friends can visit your paper camp."],
  ["BENCHMARK", "BENCHMARK TEST", "Logic Trial", "Logic & Memory Trial", "Cognitive / IQ check", "Procedural Raven Matrix & Working Memory.", "for INT Rank-Up", "indigo", "Cooldown 30d. Used for INT Rank-Up."],
  ["CUSTOM SDK", "LIFEOS GAME SDK", "+ Your Game", "+ Register Custom Game", "Plug PixiJS module", "Build your own Unity, Godot or PixiJS games.", "or Sandboxed iframe", "custom", "Reads 8 stats via SDK. Rewards via runToken."],
];

export default function GameHub() {
  const engine = useStore((state) => state.engine);
  const [player, setPlayer] = useState<Player>();
  const [monthly, setMonthly] = useState<Monthly>();
  const [run, setRun] = useState<Run>();
  const [pending, setPending] = useState<GameRunResult>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const locked = useRef(false);
  const launch = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void loadPlayer(signal).then(setPlayer).catch(() => {
      if (!signal.aborted) setMessage("Live stats unavailable. Sign in or check your connection to play Ink Dungeon.");
    }).finally(() => { if (!signal.aborted) setLoading(false); });
    void fetch("/api/v1/reports?period=monthly", { signal }).then(async response => {
      if (!response.ok) return;
      const data = await response.json() as Monthly | null;
      if (number(data?.focusMinutes) && number(data?.questsCompleted) && number(data?.runsCompleted)) setMonthly(data);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!run && restoreFocus.current) {
      restoreFocus.current = false;
      (launch.current?.disabled ? main.current : launch.current)?.focus();
    }
  }, [run]);

  async function launchDungeon() {
    if (!player || player.snapshot.mana < entryMana || locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { default: Cartridge } = await import("../../games/ink-dungeon");
      const runToken = await startRun(gameId);
      const startedAt = performance.now();
      const snapshot = { ...player.snapshot, runToken, mana: player.snapshot.mana - entryMana,
        themeId: document.documentElement.dataset.theme ?? defaultTheme };
      setPlayer({ ...player, snapshot: { ...snapshot, runToken: "" } });
      setRun({ Cartridge, snapshot, startedAt });
    } catch {
      setMessage("Could not start Ink Dungeon. The server may be offline or another run is active.");
      void loadPlayer().then(setPlayer).catch(() => {});
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function settle(result: GameRunResult) {
    if (locked.current || !run || result.runToken !== run.snapshot.runToken || result.gameId !== gameId) return;
    locked.current = true;
    setPending(result);
    setBusy(true);
    setMessage("");
    try {
      await completeRun(result);
      setPending(undefined);
      restoreFocus.current = true;
      setRun(undefined);
      setMessage(result.outcome === "abort" ? "Ink Dungeon run abandoned." : "Ink Dungeon result recorded.");
      void loadPlayer().then(setPlayer).catch(() => {});
    } catch {
      setMessage("The server did not confirm this run. Retry sending the same result.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  const displaySnapshot = player?.snapshot ?? buildSnapshot(engine?.profile ?? starterProfile, { shards: 0, themeId: defaultTheme, runToken: "" });
  const combat = displaySnapshot.combatStats;
  const mana = `${displaySnapshot.mana} Mana`;
  const stats = `HP ${combat.hp} · ATK ${combat.physAtk} · CRIT ${combat.critPct}%`;
  const noticeText = message || (loading ? "Loading SDK stats…" : busy ? "Contacting the game server…" : !run && player && player.snapshot.mana < entryMana ? "Not enough Mana to start Ink Dungeon." : "");
  const noticeBlock = <>
    <p className="hub-notice" role="status">{noticeText}</p>
    {pending && !busy && <Button onClick={() => settle(pending)}>Retry sending result</Button>}
  </>;

  return <div className="hub-shell">
    <aside className="hub-sidebar">
      <header><strong>LifeOS RPG</strong><p>Paper Journal · 8 Stats</p></header>
      <Navigation desktop />
      <Card className="hub-tempo"><p className="hub-kicker">TEMPO &amp; VAULT</p><span className="hub-pill">{player?.tempo ?? "Tempo unavailable"}</span><p>Private Vault not accessed</p></Card>
    </aside>
    <main className="hub-main" ref={main} tabIndex={-1} aria-label="Game Hub">
      {run ? <><run.Cartridge snapshot={run.snapshot} startedAt={run.startedAt} busy={busy || !!pending} onResult={settle} />{noticeBlock}</> : <>
        <header className="hub-mobile-header"><h1>Game Hub</h1><span className="hub-pill indigo">{mana}</span></header>
        <Card className="hub-sdk"><StatValue>SDK Stats: {stats} · SOUL ULT —</StatValue></Card>
        <section className="hub-raid" aria-label="Weekly Co-op Boss Raid">
          <span className="hub-pill raid-tag"><span className="hub-mobile">FEATURED CO-OP RAID</span><span className="hub-desktop">FEATURED CO-OP CARTRIDGE · PIXIJS LAYER 2</span></span>
          <span className="hub-pill raid-mana hub-desktop">{mana}{player && " Available"}</span>
          <h2><span className="hub-mobile">Chronos Wyrm · Lv.10</span><span className="hub-desktop">Weekly Raid · Chronos Wyrm (Lv.10)</span></h2>
          <progress aria-label="Raid preview: Chronos Wyrm health" value={68400} max={100000} />
          <p className="raid-meta"><span className="hub-mobile">68,400 / 100k HP · Preview</span><span className="hub-desktop">68,400 / 100,000 HP · Powered by 8 Real-Life Stats ({stats})</span></p>
          <svg className="raid-art" viewBox="0 0 150 138" aria-hidden="true"><path className="raid-diamond" d="M75 4 138 67 75 130 12 67Z"/><path className="raid-slash" d="M2 96 56 60 61 71 147 20" /></svg>
          <span className="hub-pill raid-crit hub-desktop">-1,420 CRIT</span>
          <Button disabled title="Co-op raid is not available yet"><span className="hub-mobile">Play · 20 Mana</span><span className="hub-desktop">Launch Raid (20 Mana)</span></Button>
        </section>
        <section className="hub-games" aria-labelledby="hub-games-title">
          <h2 id="hub-games-title" className="hub-kicker"><span className="hub-mobile">MY MINI-GAMES (LIFEOS GAME SDK)</span><span className="hub-desktop">MY GAME HUB (ROBLOX-STYLE · PLUG PIXIJS OR SANDBOXED IFRAME)</span></h2>
          {noticeBlock}
          <div className="hub-grid">
            {cards.map(([tag, wideTag, name, wideName, desc, wideDesc, detail, tone, wideDetail], i) => {
              const content = <><span className={`hub-pill ${tone}`}><span className="hub-mobile">{tag}</span><span className="hub-desktop">{wideTag}</span></span>
                <strong><span className="hub-mobile">{name}</span><span className="hub-desktop">{wideName}</span></strong>
                <span className="hub-game-description"><span className="hub-mobile">{desc}</span><span className="hub-desktop">{wideDesc}</span><br /><span className="hub-mobile">{detail}</span><span className="hub-desktop">{wideDetail ?? detail}</span></span></>;
              return i === 0 ? <button key={name} type="button" ref={launch} className="hub-game" disabled={busy || !player || player.snapshot.mana < entryMana} onClick={launchDungeon}>{content}</button>
                : <Card key={name} className={`hub-game ${tone === "custom" ? "hub-custom-game" : ""}`}>{content}</Card>;
            })}
          </div>
        </section>
        <Card className="hub-steam">
          <h2 className="hub-kicker"><span className="hub-mobile">STEAM BRIDGE (PHASE 2)</span><span className="hub-desktop">STEAM INTEGRATION BRIDGE (PHASE 2 · SERVER OPENID 2.0)</span></h2>
          <span className="hub-pill hub-mobile">OpenID</span>
          <h3><span className="hub-mobile">Connect Steam Account</span><span className="hub-desktop">Connect Steam Library, Achievements &amp; Weekly Playtime Guard</span></h3>
          <p><span className="hub-mobile">• Showcase Steam Achievements in Hub<br />• Weekly Playtime Guard feeds WIS discipline</span><span className="hub-desktop">Keep weekly Steam playtime within your committed WIS budget · Showcase favorite achievements in Hub.</span></p>
          <Button disabled>Link Steam (Coming Soon)</Button>
        </Card>
      </>}
    </main>
    <Portfolio player={player} monthly={monthly} />
    <Navigation />
  </div>;
}
