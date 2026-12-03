"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { cheatDayStatus, usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";
import { FocusGarden } from "../focus";
import { FriendsScreen } from "../friends";
import dynamic from "next/dynamic";
import { WeeklyPlan } from "../plan";
import { ButtonLink, Card } from "../primitives";
import { PortfolioScreen } from "../prof";
import { RankUp } from "../rankup/rankup";
import { ChronicleReportsScreen } from "../reports";
import { SoulScreen } from "../soul";
import { Status } from "../status/status";
import { starterProfile } from "../status/status-data";
import { useVault, VaultLockScreen, VaultProvider } from "../vault";
import { primaryViews, resolveView, secondaryViews, sidebarViews, viewHref, type View } from "./navigation";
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
  // ponytail: One device-local profile; use the authenticated account ID when the shell supports account switching.
  return <VaultProvider accountId="local"><Shell /></VaultProvider>;
}

const openRankUp = () => { window.location.hash = "rankup"; };

function Shell() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const view = resolveView(hash);
  const engine = useStore((store) => store.engine);
  const load = useStore((store) => store.load);
  const plan = usePlanStore((store) => store.plan);
  const loadPlan = usePlanStore((store) => store.load);
  const vault = useVault();
  const [unavailable, setUnavailable] = useState(false);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(view);
  useEffect(() => {
    let mounted = true;
    if (!useStore.getState().engine) void load(starterProfile).catch(() => { if (mounted) setUnavailable(true); });
    return () => { mounted = false; };
  }, [load]);
  useEffect(() => { void loadPlan(); }, [loadPlan]);
  useEffect(() => {
    if (previous.current !== view) {
      previous.current = view;
      main.current?.focus();
      window.scrollTo(0, 0);
    }
  }, [view]);

  const profile = engine?.profile ?? starterProfile;
  const local = engine ? "Local ready" : unavailable ? "Local unavailable" : "Loading local";
  const tempo = plan?.tempo === "sprint" ? "Sprint" : plan?.tempo === "recovery" ? "Recovery" : "Normal";
  const vaultOpen = vault?.unlocked && !vault.recoveryPhrase;
  const screens = {
    status: <><Status profile={profile} local={local} />
      <nav className="shell-more mobile-only" aria-label="More views">
        <ButtonLink href={viewHref("vault")} className="paper-button">Personal Vault</ButtonLink>
        {secondaryViews.filter(([key]) => key !== "reports").map(([key, label]) => (
          <ButtonLink key={key} href={viewHref(key)} className="paper-button">{label}</ButtonLink>
        ))}
      </nav>
      <WorkspacePreview /></>,
    plan: <WeeklyPlan onRankUpTest={openRankUp} />,
    focus: <FocusGarden />,
    friends: <FriendsScreen />,
    vault: <VaultLockScreen />,
    soul: <SoulScreen />,
    prof: <PortfolioScreen />,
    reports: <ChronicleReportsScreen />,
    rankup: <RankUp profile={profile} />,
    settings: <Card className="shell-placeholder"><h1>Settings</h1><p>This view is not available yet.</p><ButtonLink href="#status">Back to Status</ButtonLink></Card>,
  } satisfies Record<Exclude<View, "hub">, ReactNode>;
  if (view === "hub") return <GameHub />;
  return (
    <div className="app-shell" data-view={view}>
      <aside className="shell-sidebar">
        <header className="shell-brand"><p>LifeOS RPG</p><span className="paper-kicker">Paper Journal &middot; 8 Stats</span></header>
        <nav className="shell-nav" aria-label="Main">
          {sidebarViews.map(([key, label], index) => (
            <a key={key} href={viewHref(key)} aria-current={view === key ? "page" : undefined} data-parent-view={key === "status" && (view === "soul" || view === "prof" || view === "reports") || undefined} className={index >= primaryViews.length ? "desktop-only" : undefined}>
              <span aria-hidden="true" />{label}{(key === "friends" || key === "soul") && <small className="desktop-only"> &middot; Vault</small>}
            </a>
          ))}
        </nav>
        <Card className="shell-footer">
          <p className="paper-kicker">Tempo &amp; Vault</p>
          <p className="paper-pill">{tempo} &middot; Cheat Day {plan && cheatDayStatus(plan, new Date()) === "active" ? "On" : "Off"}</p>
          <p className="status-local" role="status">&#9679; {local}</p>
          <a href={viewHref("vault")} aria-current={view === "vault" ? "page" : undefined}>Personal Vault: {vaultOpen ? "Unlocked" : "Locked"}</a>
        </Card>
      </aside>
      <main className={view === "status" ? "shell-main shell-workspace" : "shell-main"} tabIndex={-1} ref={main}>
        {unavailable && !engine && <p className="shell-warning" role="alert">Local data is unavailable. Showing the sample profile.</p>}
        {screens[view]}
      </main>
    </div>
  );
}
