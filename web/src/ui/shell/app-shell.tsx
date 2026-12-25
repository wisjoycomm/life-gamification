"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useLang } from "../../config/language";
import { readSavedTheme, setTheme } from "../../config/themes";
import { TEMPO_LABELS } from "../../core-engine/quest-generator";
import { focusingFriends, friendsOnline, startParty, takeInvite, usePartyStore } from "../../store/party";
import { cheatDayStatus, usePlanStore } from "../../store/plan";
import { keepReminder } from "../../store/reminder";
import { useStore } from "../../store/store";
import { startSyncWorker, syncLabel, useSync } from "../../store/syncWorker";
import { CheatPanel } from "../dev/cheat-panel";
import { TreeCatalog } from "../dev/tree-catalog";
import { FocusGarden } from "../focus";
import { FriendsScreen } from "../friends";
import { Onboarding } from "../onboarding";
import dynamic from "next/dynamic";
import { WeeklyPlan } from "../plan";
import { Card } from "../primitives";
import { PortfolioScreen } from "../prof";
import { RankUp } from "../rankup/rankup";
import { ChronicleReportsScreen } from "../reports";
import { SettingsScreen } from "../settings";
import { SoulScreen } from "../soul";
import { TreeCollection } from "../trees";
import { Status } from "../status/status";
import { blankProfile, blankState } from "../status/status-data";
import { useNow } from "../use-now";
import { useVault, VaultLockScreen, VaultProvider } from "../vault";
import { LOCAL_ACCOUNT } from "../vault/storage";
import { primaryViews, resolveView, secondaryViews, settingsTab, sidebarViews, viewHref, type View } from "./navigation";
import { usePaperFx } from "./use-paper-fx";
import { WorkspacePreview } from "./workspace-preview";
import "./shell.css";
import "../status/status.css";
import "../rankup/rankup.css";

const text = {
  en: {
    loadingHub: "Loading Game Hub…",
    noLocal: "Local unavailable", loadingLocal: "Loading local",
    vaultOff: "Off", vaultOpen: "Unlocked", vaultLocked: "Locked",
    hub: "Game Hub & Raid", friends: "Co-op \u00b7 Vault", friendsOpen: "Co-op & Diary", prof: "Skill Portfolio", settings: "Skins, Account, Reminder",
    slogan: "Paper Journal \u00b7 8 Stats", nav: "Main", more: "More",
    vaultShort: "Vault", tempoAndVault: "Tempo & Vault", cheatOn: "Cheat Day On", cheatOff: "Cheat Day Off", vault: "Personal Vault",
    warning: "Local data is unavailable. Showing an empty profile; progress may not be saved.",
    moreScreens: "More screens", allScreens: "All Screens", close: "Close menu",
    cheers: (name: string) => `${name} cheers for you!`, cheered: (name: string) => `You cheered for ${name}.`,
  },
  vi: {
    loadingHub: "Đang tải Game Hub…",
    noLocal: "Không đọc được dữ liệu trên máy", loadingLocal: "Đang tải dữ liệu trên máy",
    vaultOff: "Tắt", vaultOpen: "Đang mở", vaultLocked: "Đang khóa",
    hub: "Game Hub & Raid", friends: "Co-op \u00b7 Kho", friendsOpen: "Co-op & Nhật ký", prof: "Hồ sơ kỹ năng", settings: "Giao diện, Tài khoản, Nhắc việc",
    slogan: "Nhật ký giấy \u00b7 8 chỉ số", nav: "Màn hình chính", more: "Thêm",
    vaultShort: "Kho", tempoAndVault: "Nhịp độ & Kho", cheatOn: "Cheat Day: bật", cheatOff: "Cheat Day: tắt", vault: "Kho cá nhân",
    warning: "Không đọc được dữ liệu trên máy. Đang hiện hồ sơ trống; tiến trình có thể không được lưu.",
    moreScreens: "Màn hình khác", allScreens: "Tất cả màn hình", close: "Đóng menu",
    cheers: (name: string) => `${name} đang cổ vũ bạn!`, cheered: (name: string) => `Bạn đã cổ vũ ${name}.`,
  },
};

function LoadingHub() {
  return <p role="status">{text[useLang()].loadingHub}</p>;
}
const GameHub = dynamic(() => import("../hub"), { loading: LoadingHub });

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function AppShell() {
  usePaperFx();
  // The script in <head> hides the page until its texts are in the player's language (config/language.ts).
  useEffect(() => { delete document.documentElement.dataset.untranslated; }, []);
  // ponytail: one vault per device, whoever is signed in; use the account ID here when vaults sync.
  return <VaultProvider accountId={LOCAL_ACCOUNT}><Shell /></VaultProvider>;
}

const openRankUp = () => { window.location.hash = "rankup"; };

function Shell() {
  const lang = useLang();
  const t = text[lang];
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const view = resolveView(hash);
  const { engine, saved, look } = useStore();
  const ready = engine !== null;
  const fresh = useStore((store) => store.fresh);
  const waiting = useStore((store) => store.pending.length);
  const syncState = useSync((state) => syncLabel(state, waiting, lang));
  const syncStopped = useSync(({ link, problem }) => link !== null && (!link.signedIn || problem !== null));
  const load = useStore((store) => store.load);
  const plan = usePlanStore((store) => store.plan);
  const loadPlan = usePlanStore((store) => store.load);
  const vault = useVault();
  const [unavailable, setUnavailable] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(view);
  useEffect(() => {
    setTheme(readSavedTheme());
    let mounted = true;
    if (!useStore.getState().engine) void load(blankProfile).catch(() => { if (mounted) setUnavailable(true); });
    return () => { mounted = false; };
  }, [load]);
  useEffect(() => { void loadPlan(); }, [loadPlan]);
  useEffect(() => ready ? startSyncWorker() : undefined, [ready]);
  const account = useSync(({ link }) => link?.signedIn ? link.account.id : null);
  useEffect(() => account ? startParty() : undefined, [account]);
  useEffect(() => { void keepReminder(lang, account !== null).catch(() => {}); }, [lang, account]);
  useEffect(takeInvite, [hash]);
  const { party, cheer } = usePartyStore();
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => usePartyStore.setState({ cheer: null }), 6000);
    return () => clearTimeout(timer);
  }, [cheer]);
  const now = useNow();
  useEffect(() => look(), [look, now]); // A day can end while the page is open.
  useEffect(() => {
    setMoreOpen(false);
    if (previous.current !== view) {
      previous.current = view;
      main.current?.focus();
      window.scrollTo(0, 0);
    }
  }, [view]);
  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);

  const state = engine ?? blankState;
  const { profile } = state;
  const local = (
    <a href="/#account" data-stopped={syncStopped || undefined}>
      &#9679; {engine ? syncState : unavailable ? t.noLocal : t.loadingLocal}
    </a>
  );
  const tempo = TEMPO_LABELS[profile.tempoMode][lang];
  const buddies = focusingFriends(party, now.getTime());
  const vaultDisabled = vault?.disabled === true;
  const vaultOpen = vaultDisabled || Boolean(vault?.unlocked && !vault.recoveryPhrase);
  const vaultLabel = vaultDisabled ? t.vaultOff : vaultOpen ? t.vaultOpen : t.vaultLocked;
  const isMoreView = view === "hub" || view === "friends" || view === "prof" || view === "settings";
  const moreItems = secondaryViews.flatMap(([key, label]) => key === "reports" ? [] : [{
    key, title: label[lang], subtitle: key === "friends" && vaultDisabled ? t.friendsOpen : t[key],
  }]);
  const screens = {
    status: <Status profile={profile} before={saved?.profile} name={plan?.playerName} local={local} tempo={tempo} vaultDisabled={vaultDisabled} />,
    plan: <WeeklyPlan onRankUpTest={openRankUp} />,
    // It can find a session that was left for too long at once, and then it needs the character.
    focus: (ready || unavailable) && <FocusGarden buddies={buddies} online={friendsOnline(party)} />,
    trees: <TreeCollection />,
    hub: <GameHub />,
    friends: <FriendsScreen focusingFriends={buddies.map(({ name }) => name)} coopStreak={party?.streak} />,
    vault: <VaultLockScreen />,
    soul: <SoulScreen />,
    prof: <PortfolioScreen />,
    reports: <ChronicleReportsScreen />,
    rankup: <RankUp profile={profile} />,
    settings: <SettingsScreen key={hash} start={settingsTab(hash)} />,
  } satisfies Record<View, ReactNode>;
  const devPanel = process.env.NODE_ENV === "development" ? <CheatPanel /> : null;
  if (process.env.NODE_ENV === "development" && hash === "dev-trees") return <><TreeCatalog />{devPanel}</>;
  if (fresh) return <Onboarding />;
  return (
    <div className="app-shell" data-view={view} data-vault-locked={!vaultOpen || undefined}>
      <aside className="shell-sidebar">
        <header className="shell-brand"><p>LifeOS RPG</p><span className="paper-kicker">{t.slogan}</span></header>
        <nav className="shell-nav" aria-label={t.nav}>
          {sidebarViews.map(([key, label]) => (
            <a key={key} href={viewHref(key)} aria-current={view === key ? "page" : view === "trees" && key === "focus" ? "true" : undefined} className={primaryViews.some(([tab]) => tab === key) ? undefined : "desktop-only"}>
              <span aria-hidden="true" />{label[lang]}{(key === "friends" || key === "soul") && !vaultDisabled && <small className="desktop-only"> &middot; {t.vaultShort}</small>}
            </a>
          ))}
          <button
            type="button"
            className="shell-more-btn mobile-only"
            aria-expanded={moreOpen}
            aria-controls="mobile-more-sheet"
            data-active={isMoreView || moreOpen || undefined}
            onClick={() => setMoreOpen((open) => !open)}
          >
            <span aria-hidden="true" className="shell-more-dots" />{t.more}
          </button>
        </nav>
        <Card className="shell-footer">
          <p className="paper-kicker">{t.tempoAndVault}</p>
          <p className="paper-pill">{tempo} &middot; {plan && cheatDayStatus(plan, now) === "active" ? t.cheatOn : t.cheatOff}</p>
          <p className="status-local" role="status">{local}</p>
          <a href={viewHref("vault")} aria-current={view === "vault" ? "page" : undefined}>{t.vault}: {vaultLabel}</a>
        </Card>
      </aside>
      <main className={view === "status" ? "shell-main shell-workspace" : "shell-main"} tabIndex={-1} ref={main}>
        {unavailable && !engine && <p className="shell-warning" role="alert">{t.warning}</p>}
        {screens[view]}
        {view === "status" && <WorkspacePreview engine={state} now={now} buddies={buddies} />}
      </main>
      {moreOpen && (
        <>
          <div className="shell-sheet-backdrop mobile-only" onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div id="mobile-more-sheet" className="shell-sheet mobile-only" role="dialog" aria-label={t.moreScreens}>
            <div className="shell-sheet-head">
              <span className="paper-kicker">{t.allScreens}</span>
              <button type="button" className="shell-sheet-close" aria-label={t.close} onClick={() => setMoreOpen(false)}>&times;</button>
            </div>
            <div className="shell-sheet-grid">
              {moreItems.map(({ key, title, subtitle }) => (
                <a key={key} href={viewHref(key)} aria-current={view === key ? "page" : undefined} onClick={() => setMoreOpen(false)}>
                  <strong>{title}</strong>
                  <span>{subtitle}</span>
                </a>
              ))}
            </div>
          </div>
        </>
      )}
      <p className="shell-toast" role="status">{cheer && t[cheer.sent ? "cheered" : "cheers"](cheer.name)}</p>
      {devPanel}
    </div>
  );
}
