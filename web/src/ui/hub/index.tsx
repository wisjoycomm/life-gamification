"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { useLang } from "../../config/language";
import { defaultTheme } from "../../config/themes";
import { settle as closeDays } from "../../core-engine";
import { buildSnapshot, completeRun, startRun, type GameHostSnapshot, type GameRunResult } from "../../game-hub";
import { entryMana, gameId } from "../../games/ink-dungeon/rules";
import { startFight, useRaidStore, watchRaid } from "../../store/raid";
import { useStore } from "../../store/store";
import { api, readState, sync, useSync } from "../../store/syncWorker";
import { buildChronicle } from "../reports/chronicle";
import { PaperCard } from "../reports/paper-card";
import { Button, ButtonLink, Card, StatValue } from "../primitives";
import { blankProfile } from "../status/status-data";
import { RaidCard } from "./raid-card";
import "./hub.css";

type Cartridge = (typeof import("../../games/ink-dungeon"))["default"];
type Run = { Cartridge: ComponentType<Parameters<Cartridge>[0]>; snapshot: GameHostSnapshot; startedAt: number };
type Player = { snapshot: GameHostSnapshot; tickets: number; skills: { name: string; mastery: number }[] };
const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

async function loadPlayer(): Promise<Player> {
  const state = await api("state") as { profile?: { shards?: unknown }; skills?: unknown };
  // Rusted like the hero the server sends into the dungeon.
  const { profile } = closeDays(readState(state).base, new Date().toISOString());
  const { profile: { shards } = {}, skills } = state;
  return {
    snapshot: buildSnapshot(profile, { shards: number(shards) ? shards : 0, themeId: defaultTheme, runToken: "" }),
    tickets: profile.hubTickets,
    skills: Array.isArray(skills) ? skills.filter(skill => typeof skill?.name === "string" && number(skill.mastery)) : [],
  };
}

const tones = ["sage", "", "indigo", "custom"];
// Each card: tag, name, description and detail, all with a short form (phone) and then a wide form (desktop).
const text = {
  en: {
    cards: [
      ["PIXIJS", "PIXIJS MODULE", "Ink Dungeon", "Ink Dungeon (1–2 min)", "1–2m · 8-Stat Checks", "D&D checks across all eight stats.", `${entryMana} Mana → Shards`],
      ["PIXIJS", "PIXIJS MODULE", "Camp Garden", "Camp Garden Builder", "Arrange Focus Trees", "Place trees from Focus & SOUL Bucket List relics.", "& SOUL Relics", "Party friends can visit your paper camp."],
      ["BENCHMARK", "BENCHMARK TEST", "Logic Trial", "Logic & Memory Trial", "Cognitive / IQ check", "Procedural Raven Matrix & Working Memory.", "for INT Rank-Up", "Cooldown 30d. Used for INT Rank-Up."],
      ["CUSTOM SDK", "LIFEOS GAME SDK", "+ Your Game", "+ Register Custom Game", "Plug PixiJS module", "Build your own Unity, Godot or PixiJS games.", "or Sandboxed iframe", "Reads 8 stats via SDK. Rewards via runToken."],
    ],
    messages: {
      offline: "Live stats unavailable. Check your connection to play Ink Dungeon.",
      notStarted: "Could not start Ink Dungeon. The server may be offline or another run is active.",
      abandoned: "Ink Dungeon run abandoned.", recorded: "Ink Dungeon result recorded.",
      notConfirmed: "The server did not confirm this run. Retry sending the same result.",
    },
    signIn: <>Ink Dungeon runs on the server. <a href="/#account">Sign in</a> to play.</>,
    loadingStats: "Loading SDK stats…", contacting: "Contacting the game server…", noMana: "Not enough Mana to start Ink Dungeon.",
    ticket: (count: number) => `A Hub Ticket pays for your next Ink Dungeon run. You have ${count}.`, retry: "Retry sending result",
    sdkStats: "SDK Stats", available: "Available",
    games: "MY MINI-GAMES (LIFEOS GAME SDK)", gamesWide: "MY GAME HUB (ROBLOX-STYLE · PLUG PIXIJS OR SANDBOXED IFRAME)",
    steam: "STEAM BRIDGE (PHASE 2)", steamWide: "STEAM INTEGRATION BRIDGE (PHASE 2 · SERVER OPENID 2.0)",
    steamTitle: "Connect Steam Account", steamTitleWide: "Connect Steam Library, Achievements & Weekly Playtime Guard",
    steamHint: <>• Showcase Steam Achievements in Hub<br />• Weekly Playtime Guard feeds WIS discipline</>,
    steamHintWide: "Keep weekly Steam playtime within your committed WIS budget · Showcase favorite achievements in Hub.",
    linkSteam: "Link Steam (Coming Soon)",
    portfolio: "PROF Skill Portfolio", mastery: "Mastery",
    signInForSkills: "Sign in to see your skills.", loadingSkills: "Loading skills...", noSkills: "No skills logged yet.", noPortfolio: "Portfolio unavailable.",
    paperCard: "Monthly Paper Card", noReport: "Monthly activity unavailable.", export: "Export PNG in Reports",
  },
  vi: {
    cards: [
      ["PIXIJS", "MODULE PIXIJS", "Ink Dungeon", "Ink Dungeon (1–2 phút)", "1–2 phút · Thử 8 chỉ số", "Tung xúc xắc D&D cho cả 8 chỉ số.", `${entryMana} Mana → Shard`],
      ["PIXIJS", "MODULE PIXIJS", "Vườn trại", "Xây vườn trại", "Sắp xếp cây Focus", "Đặt cây từ Focus và kỷ vật Bucket List của SOUL.", "& kỷ vật SOUL", "Bạn trong nhóm có thể ghé thăm trại giấy của bạn."],
      ["KIỂM TRA", "BÀI KIỂM TRA", "Thử thách logic", "Thử thách logic & trí nhớ", "Đo tư duy / IQ", "Ma trận Raven tự sinh và trí nhớ làm việc.", "cho Rank-Up INT", "Chờ 30 ngày giữa hai lần. Dùng cho Rank-Up INT."],
      ["SDK RIÊNG", "LIFEOS GAME SDK", "+ Game của bạn", "+ Đăng ký game riêng", "Gắn module PixiJS", "Tự làm game bằng Unity, Godot hoặc PixiJS.", "hoặc iframe cách ly", "Đọc 8 chỉ số qua SDK. Nhận thưởng qua runToken."],
    ],
    messages: {
      offline: "Chưa lấy được chỉ số từ máy chủ. Hãy kiểm tra kết nối để chơi Ink Dungeon.",
      notStarted: "Không bắt đầu được Ink Dungeon. Có thể máy chủ đang tắt hoặc bạn đang có một lượt chơi khác.",
      abandoned: "Đã bỏ lượt chơi Ink Dungeon.", recorded: "Đã ghi kết quả Ink Dungeon.",
      notConfirmed: "Máy chủ chưa xác nhận lượt chơi này. Hãy gửi lại kết quả.",
    },
    signIn: <>Ink Dungeon chạy trên máy chủ. <a href="/#account">Đăng nhập</a> để chơi.</>,
    loadingStats: "Đang tải chỉ số SDK…", contacting: "Đang kết nối máy chủ game…", noMana: "Không đủ Mana để bắt đầu Ink Dungeon.",
    ticket: (count: number) => `Lượt Ink Dungeon tới sẽ trả bằng một Vé Hub. Bạn đang có ${count}.`, retry: "Gửi lại kết quả",
    sdkStats: "Chỉ số SDK", available: "đang có",
    games: "MINI-GAME CỦA TÔI (LIFEOS GAME SDK)", gamesWide: "GAME HUB CỦA TÔI (KIỂU ROBLOX · GẮN PIXIJS HOẶC IFRAME CÁCH LY)",
    steam: "CẦU NỐI STEAM (GIAI ĐOẠN 2)", steamWide: "CẦU NỐI STEAM (GIAI ĐOẠN 2 · SERVER OPENID 2.0)",
    steamTitle: "Kết nối tài khoản Steam", steamTitleWide: "Kết nối thư viện Steam, thành tích & giới hạn giờ chơi tuần",
    steamHint: <>• Khoe thành tích Steam trong Hub<br />• Giới hạn giờ chơi tuần giúp rèn kỷ luật WIS</>,
    steamHintWide: "Giữ giờ chơi Steam mỗi tuần trong mức WIS đã cam kết · Khoe thành tích yêu thích trong Hub.",
    linkSteam: "Liên kết Steam (Sắp có)",
    portfolio: "Hồ sơ kỹ năng PROF", mastery: "Thành thạo",
    signInForSkills: "Đăng nhập để xem kỹ năng của bạn.", loadingSkills: "Đang tải kỹ năng...", noSkills: "Chưa ghi kỹ năng nào.", noPortfolio: "Chưa xem được hồ sơ.",
    paperCard: "Thẻ giấy tháng này", noReport: "Chưa có hoạt động của tháng này.", export: "Xuất PNG trong Báo cáo",
  },
};

export default function GameHub() {
  const lang = useLang();
  const t = text[lang];
  const engine = useStore((state) => state.engine);
  const signedIn = useSync((state) => state.link?.signedIn === true);
  const [player, setPlayer] = useState<Player>();
  const [run, setRun] = useState<Run>();
  const [raid, setRaid] = useState<{ Game: ComponentType<{ onLeave: () => void }> }>();
  const [pending, setPending] = useState<GameRunResult>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<keyof typeof text.en.messages>();
  const [loading, setLoading] = useState(true);
  const locked = useRef(false);
  const launch = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!signedIn) return;
    let left = false;
    void loadPlayer().then((next) => { if (!left) setPlayer(next); }, () => { if (!left) setMessage("offline"); })
      .finally(() => { if (!left) setLoading(false); });
    return () => { left = true; setPlayer(undefined); setLoading(true); setMessage(undefined); };
  }, [signedIn]);

  useEffect(() => signedIn ? watchRaid() : undefined, [signedIn]);
  const leaveRaid = useCallback(() => {
    main.current?.focus();
    setRaid(undefined);
  }, []);
  async function launchRaid() {
    try {
      const [{ default: Game }, started] = await Promise.all([import("../../games/chronos-wyrm"), startFight()]);
      if (started) setRaid({ Game });
    } catch { // The game could not be downloaded.
      useRaidStore.setState({ failed: true });
    }
  }

  useEffect(() => {
    if (!run && restoreFocus.current) {
      restoreFocus.current = false;
      (launch.current?.disabled ? main.current : launch.current)?.focus();
    }
  }, [run]);

  // The server takes a Hub Ticket first, else Mana.
  const canPlay = player !== undefined && (player.tickets > 0 || player.snapshot.mana >= entryMana);
  async function launchDungeon() {
    if (!canPlay || locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      const { default: Cartridge } = await import("../../games/ink-dungeon");
      const runToken = await startRun(gameId);
      const startedAt = performance.now();
      const ticket = player.tickets > 0;
      const snapshot = { ...player.snapshot, runToken, mana: player.snapshot.mana - (ticket ? 0 : entryMana),
        themeId: document.documentElement.dataset.theme ?? defaultTheme };
      setPlayer({ ...player, tickets: player.tickets - Number(ticket), snapshot: { ...snapshot, runToken: "" } });
      setRun({ Cartridge, snapshot, startedAt });
      void sync(true); // The server took the ticket or the Mana.
    } catch {
      setMessage("notStarted");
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
    setMessage(undefined);
    try {
      await completeRun(result);
      setPending(undefined);
      restoreFocus.current = true;
      setRun(undefined);
      setMessage(result.outcome === "abort" ? "abandoned" : "recorded");
      void loadPlayer().then(setPlayer).catch(() => {});
      void sync(true);
    } catch {
      setMessage("notConfirmed");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  const displaySnapshot = player?.snapshot ?? buildSnapshot(engine?.profile ?? blankProfile, { shards: 0, themeId: defaultTheme, runToken: "" });
  const monthly = engine && buildChronicle(engine, "Monthly", new Date(), lang);
  const combat = displaySnapshot.combatStats;
  const mana = `${displaySnapshot.mana} Mana`;
  const stats = `HP ${combat.hp} · ATK ${combat.physAtk} · CRIT ${combat.critPct}%`;
  const noticeText = !signedIn ? t.signIn : message ? t.messages[message] : loading ? t.loadingStats : busy ? t.contacting : !run && player && !canPlay ? t.noMana : !run && player && player.tickets > 0 ? t.ticket(player.tickets) : "";
  const noticeBlock = <>
    <p className="hub-notice" role="status">{noticeText}</p>
    {pending && !busy && <Button onClick={() => settle(pending)}>{t.retry}</Button>}
  </>;

  return <div className="hub-view">
    <div className="hub-content" ref={main} tabIndex={-1} aria-label="Game Hub">
      {run ? <><run.Cartridge snapshot={run.snapshot} startedAt={run.startedAt} busy={busy || !!pending} onResult={settle} />{noticeBlock}</>
      : raid && signedIn ? <raid.Game onLeave={leaveRaid} /> : <>
        <header className="hub-mobile-header"><h1>Game Hub</h1><span className="hub-pill indigo">{mana}</span></header>
        <Card className="hub-sdk"><StatValue>{t.sdkStats}: {stats} · SOUL ULT +{combat.ultimatePct}%</StatValue></Card>
        <RaidCard stats={`${stats} · ULT +${combat.ultimatePct}%`} onFight={() => void launchRaid()} />
        <section className="hub-games" aria-labelledby="hub-games-title">
          <header>
            <h2 id="hub-games-title" className="hub-kicker"><span className="hub-mobile">{t.games}</span><span className="hub-desktop">{t.gamesWide}</span></h2>
            <span className="hub-pill indigo hub-desktop">{mana}{player && ` ${t.available}`}</span>
          </header>
          {noticeBlock}
          <div className="hub-grid">
            {t.cards.map(([tag, wideTag, name, wideName, desc, wideDesc, detail, wideDetail], i) => {
              const tone = tones[i];
              const content = <><span className={`hub-pill ${tone}`}><span className="hub-mobile">{tag}</span><span className="hub-desktop">{wideTag}</span></span>
                <strong><span className="hub-mobile">{name}</span><span className="hub-desktop">{wideName}</span></strong>
                <span className="hub-game-description"><span className="hub-mobile">{desc}</span><span className="hub-desktop">{wideDesc}</span><br /><span className="hub-mobile">{detail}</span><span className="hub-desktop">{wideDetail ?? detail}</span></span></>;
              return i === 0 ? <button key={i} type="button" ref={launch} className="hub-game" disabled={busy || !canPlay} onClick={launchDungeon}>{content}</button>
                : <Card key={i} className={`hub-game ${tone === "custom" ? "hub-custom-game" : ""}`}>{content}</Card>;
            })}
          </div>
        </section>
        <Card className="hub-steam">
          <h2 className="hub-kicker"><span className="hub-mobile">{t.steam}</span><span className="hub-desktop">{t.steamWide}</span></h2>
          <span className="hub-pill hub-mobile">OpenID</span>
          <h3><span className="hub-mobile">{t.steamTitle}</span><span className="hub-desktop">{t.steamTitleWide}</span></h3>
          <p><span className="hub-mobile">{t.steamHint}</span><span className="hub-desktop">{t.steamHintWide}</span></p>
          <Button disabled>{t.linkSteam}</Button>
        </Card>
      </>}
    </div>
    <Card className="hub-portfolio">
      <header><h2><a href="#prof">{t.portfolio}</a></h2><span className="hub-pill indigo">PROF &middot; {displaySnapshot.stats.PROF}</span></header>
      <div className="hub-skills">
        {player?.skills.length ? player.skills.toSorted((a, b) => b.mastery - a.mastery).slice(0, 3).map((skill, index) => (
          <Card className="hub-skill" key={index}><strong>{skill.name}</strong><p>{t.mastery} &middot; {skill.mastery}</p></Card>
        )) : <p>{!signedIn ? t.signInForSkills : loading ? t.loadingSkills : player ? t.noSkills : t.noPortfolio}</p>}
      </div>
      <h2 className="hub-paper-title">{t.paperCard}</h2>
      <div className="hub-paper">{monthly ? <PaperCard report={monthly} cardRef={null} /> : t.noReport}</div>
      <ButtonLink href="#reports">{t.export}</ButtonLink>
    </Card>
  </div>;
}
