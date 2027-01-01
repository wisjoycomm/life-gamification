"use client";

import { cheats } from "../../config/cheats";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useLang } from "../../config/language";
import { initialState, newProfile } from "../../core-engine";
import { TEMPO_LABELS } from "../../core-engine/quest-generator";
import { isApp, startApp } from "../../platform";
import { focusingFriends, friendsOnline, startParty, takeInvite, usePartyStore } from "../../store/party";
import { usePlanStore } from "../../store/plan";
import { keepReminder } from "../../store/reminder";
import { useStore } from "../../store/store";
import { startSyncWorker, syncLabel, useSync } from "../../store/syncWorker";
import { CheatPanel } from "../dev/cheat-panel";
import { TreeCatalog } from "../dev/tree-catalog";
import { FocusGarden } from "../focus";
import { FriendsScreen } from "../friends";
import dynamic from "next/dynamic";
import { WeeklyPlan } from "../plan";
import { PortfolioScreen } from "../prof";
import { RankUp } from "../rankup/rankup";
import { ChronicleReportsScreen } from "../reports";
import { PremiumScreen } from "../premium";
import { SettingsScreen } from "../settings";
import { SoulScreen } from "../soul";
import { TreeCollection } from "../trees";
import { Status } from "../status/status";
import { blankProfile, blankState } from "../status/status-data";
import { useNow } from "../use-now";
import { useVault, VaultLockScreen, VaultProvider } from "../vault";
import { LOCAL_ACCOUNT } from "../vault/storage";
import { resolveView, settingsPage, tabOf, tabs, viewHref, type View } from "./navigation";
import { usePaperFx } from "./use-paper-fx";
import { WorkspacePreview } from "./workspace-preview";
import "./shell.css";
import "../status/status.css";
import "../rankup/rankup.css";

const text = {
  en: {
    loadingHub: "Loading Game Hub…",
    noLocal: "Local unavailable", loadingLocal: "Loading local",
    nav: "Main", stopped: "sync stopped",
    warning: "Local data is unavailable. Showing an empty profile; progress may not be saved.",
    cheers: (name: string) => `${name} cheers for you!`, cheered: (name: string) => `You cheered for ${name}.`,
  },
  vi: {
    loadingHub: "Đang tải Game Hub…",
    noLocal: "Không đọc được dữ liệu trên máy", loadingLocal: "Đang tải dữ liệu trên máy",
    nav: "Màn hình chính", stopped: "đồng bộ đã dừng",
    warning: "Không đọc được dữ liệu trên máy. Đang hiện hồ sơ trống; tiến trình có thể không được lưu.",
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
  const [starting, setStarting] = useState(isApp);
  useEffect(() => { void startApp().catch(() => {}).finally(() => setStarting(false)); }, []);
  // The script in <head> hides the page until its texts are in the player's language (config/language.ts).
  useEffect(() => { delete document.documentElement.dataset.untranslated; }, []);
  if (starting) return null; // The phone app first puts back what the phone has thrown away.
  // ponytail: one vault per device, whoever is signed in; use the account ID here when vaults sync.
  return <VaultProvider accountId={LOCAL_ACCOUNT}><Shell /></VaultProvider>;
}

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
  const main = useRef<HTMLElement>(null);
  const previous = useRef(view);
  useEffect(() => {
    let mounted = true;
    if (!useStore.getState().engine) void load(blankProfile).catch(() => { if (mounted) setUnavailable(true); });
    return () => { mounted = false; };
  }, [load]);
  useEffect(() => {
    // A new player goes straight into the garden. Memory is updated first, so play goes on even if this write fails; the next action saves again.
    if (fresh) void useStore.getState().setEngine(initialState(newProfile(new Date().toISOString()))).catch(() => {});
  }, [fresh]);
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
    if (previous.current !== view) {
      previous.current = view;
      main.current?.focus();
      window.scrollTo(0, 0);
    }
  }, [view]);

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
  const screens = {
    status: <Status profile={profile} before={saved?.profile} name={plan?.playerName} local={local} tempo={tempo} vaultDisabled={vaultDisabled} />,
    plan: <WeeklyPlan />,
    // It can find a session that was left for too long at once, and then it needs the character.
    focus: (ready || unavailable) && <FocusGarden buddies={buddies} online={friendsOnline(party)} />,
    trees: <TreeCollection hash={hash} />,
    hub: <GameHub />,
    friends: <FriendsScreen focusingFriends={buddies.map(({ name }) => name)} coopStreak={party?.streak} />,
    premium: <PremiumScreen />,
    vault: <VaultLockScreen />,
    soul: <SoulScreen />,
    prof: <PortfolioScreen />,
    reports: <ChronicleReportsScreen />,
    rankup: <RankUp profile={profile} />,
    settings: <SettingsScreen page={settingsPage(hash)} />,
  } satisfies Record<View, ReactNode>;
  const devPanel = cheats ? <CheatPanel /> : null;
  if (cheats && hash === "dev-trees") return <><TreeCatalog />{devPanel}</>;
  return (
    <div className="app-shell" data-view={view} data-vault-locked={!vaultOpen || undefined}>
      <nav className="shell-nav" aria-label={t.nav}>
        {tabs.map(([key, label]) => (
          <a key={key} href={viewHref(key)} aria-current={view === key ? "page" : tabOf[view] === key ? "true" : undefined}
            aria-label={key === "settings" && syncStopped ? `${label[lang]}, ${t.stopped}` : undefined} data-news={(key === "settings" && syncStopped) || undefined}>
            <span aria-hidden="true" />{label[lang]}
          </a>
        ))}
      </nav>
      <main className={view === "status" ? "shell-main shell-workspace" : "shell-main"} tabIndex={-1} ref={main}>
        {unavailable && !engine && <p className="shell-warning" role="alert">{t.warning}</p>}
        {screens[view]}
        {view === "status" && <WorkspacePreview engine={state} now={now} buddies={buddies} />}
      </main>
      <p className="shell-toast" role="status">{cheer && t[cheer.sent ? "cheered" : "cheers"](cheer.name)}</p>
      {devPanel}
    </div>
  );
}
