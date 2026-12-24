"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { readSavedTheme, setTheme } from "../../config/themes";
import { cheatDayStatus, usePlanStore } from "../../store/plan";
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
import { Status } from "../status/status";
import { blankProfile } from "../status/status-data";
import { useVault, VaultLockScreen, VaultProvider } from "../vault";
import { LOCAL_ACCOUNT } from "../vault/storage";
import { primaryViews, resolveView, sidebarViews, viewHref, type View } from "./navigation";
import { usePaperFx } from "./use-paper-fx";
import { WorkspacePreview } from "./workspace-preview";
import "./shell.css";
import "../status/status.css";
import "../rankup/rankup.css";

const GameHub = dynamic(() => import("../hub"), { loading: () => <p role="status">Loading Game Hub…</p> });

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function AppShell() {
  usePaperFx();
  // ponytail: one vault per device, whoever is signed in; use the account ID here when vaults sync.
  return <VaultProvider accountId={LOCAL_ACCOUNT}><Shell /></VaultProvider>;
}

const openRankUp = () => { window.location.hash = "rankup"; };

function Shell() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const view = resolveView(hash);
  const engine = useStore((store) => store.engine);
  const ready = engine !== null;
  const fresh = useStore((store) => store.fresh);
  const waiting = useStore((store) => store.pending.length);
  const syncState = useSync((state) => syncLabel(state, waiting));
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

  const profile = engine?.profile ?? blankProfile;
  const local = (
    <a href="/#account" data-stopped={syncStopped || undefined}>
      &#9679; {engine ? syncState : unavailable ? "Local unavailable" : "Loading local"}
    </a>
  );
  const tempo = plan?.tempo === "sprint" ? "Sprint" : plan?.tempo === "recovery" ? "Recovery" : "Normal";
  const vaultDisabled = vault?.disabled === true;
  const vaultOpen = vaultDisabled || Boolean(vault?.unlocked && !vault.recoveryPhrase);
  const vaultLabel = vaultDisabled ? "Off" : vaultOpen ? "Unlocked" : "Locked";
  const isMoreView = view === "hub" || view === "friends" || view === "prof" || view === "settings";
  const moreItems: readonly { key: View; title: string; subtitle: string }[] = [
    { key: "hub", title: "Hub", subtitle: "Game Hub & Raid" },
    { key: "friends", title: "Friends", subtitle: vaultDisabled ? "Co-op & Diary" : "Co-op \u00b7 Vault" },
    { key: "prof", title: "PROF", subtitle: "Skill Portfolio" },
    { key: "settings", title: "Settings", subtitle: "Skins, Vault, Account" },
  ];
  const screens = {
    status: <Status profile={profile} name={plan?.playerName} local={local} tempo={tempo} vaultOpen={vaultOpen} vaultDisabled={vaultDisabled} />,
    plan: <WeeklyPlan onRankUpTest={openRankUp} />,
    focus: <FocusGarden />,
    hub: <GameHub />,
    friends: <FriendsScreen />,
    vault: <VaultLockScreen />,
    soul: <SoulScreen />,
    prof: <PortfolioScreen />,
    reports: <ChronicleReportsScreen />,
    rankup: <RankUp profile={profile} />,
    settings: <SettingsScreen key={hash} start={hash === "account" ? "account" : "themes"} />,
  } satisfies Record<View, ReactNode>;
  const devPanel = process.env.NODE_ENV === "development" ? <CheatPanel /> : null;
  if (process.env.NODE_ENV === "development" && hash === "dev-trees") return <><TreeCatalog />{devPanel}</>;
  if (fresh) return <Onboarding />;
  return (
    <div className="app-shell" data-view={view} data-vault-locked={!vaultOpen || undefined}>
      <aside className="shell-sidebar">
        <header className="shell-brand"><p>LifeOS RPG</p><span className="paper-kicker">Paper Journal &middot; 8 Stats</span></header>
        <nav className="shell-nav" aria-label="Main">
          {sidebarViews.map(([key, label]) => (
            <a key={key} href={viewHref(key)} aria-current={view === key ? "page" : undefined} className={primaryViews.some(([tab]) => tab === key) ? undefined : "desktop-only"}>
              <span aria-hidden="true" />{label}{(key === "friends" || key === "soul") && !vaultDisabled && <small className="desktop-only"> &middot; Vault</small>}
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
            <span aria-hidden="true" className="shell-more-dots" />More
          </button>
        </nav>
        <Card className="shell-footer">
          <p className="paper-kicker">Tempo &amp; Vault</p>
          <p className="paper-pill">{tempo} &middot; Cheat Day {plan && cheatDayStatus(plan, new Date()) === "active" ? "On" : "Off"}</p>
          <p className="status-local" role="status">{local}</p>
          <a href={viewHref("vault")} aria-current={view === "vault" ? "page" : undefined}>Personal Vault: {vaultLabel}</a>
        </Card>
      </aside>
      <main className={view === "status" ? "shell-main shell-workspace" : "shell-main"} tabIndex={-1} ref={main}>
        {unavailable && !engine && <p className="shell-warning" role="alert">Local data is unavailable. Showing an empty profile; progress may not be saved.</p>}
        {screens[view]}
        {view === "status" && <WorkspacePreview profile={profile} />}
      </main>
      {moreOpen && (
        <>
          <div className="shell-sheet-backdrop mobile-only" onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div id="mobile-more-sheet" className="shell-sheet mobile-only" role="dialog" aria-label="More screens">
            <div className="shell-sheet-head">
              <span className="paper-kicker">All Screens</span>
              <button type="button" className="shell-sheet-close" aria-label="Close menu" onClick={() => setMoreOpen(false)}>&times;</button>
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
      {devPanel}
    </div>
  );
}
