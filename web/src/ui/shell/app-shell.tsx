"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useStore } from "../../store/store";
import { ButtonLink, Card } from "../primitives";
import { RankUp } from "../rankup/rankup";
import { Status } from "../status/status";
import { starterProfile } from "../status/status-data";
import { WorkspacePreview } from "./workspace-preview";
import "./shell.css";
import "../status/status.css";
import "../rankup/rankup.css";

const views = [
  ["status", "Status"], ["plan", "Plan"], ["focus", "Focus"], ["hub", "Hub"], ["friends", "Friends"],
  ["soul", "SOUL \u00b7 Vault"], ["prof", "PROF"], ["reports", "Reports"], ["settings", "Settings"],
] as const;

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function AppShell() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const selected = views.find(([key]) => key === hash);
  const view = hash === "rankup" ? hash : selected?.[0] ?? "status";
  const engine = useStore((store) => store.engine);
  const load = useStore((store) => store.load);
  const [unavailable, setUnavailable] = useState(false);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(view);
  useEffect(() => {
    let mounted = true;
    if (!useStore.getState().engine) void load(starterProfile).catch(() => { if (mounted) setUnavailable(true); });
    return () => { mounted = false; };
  }, [load]);
  useEffect(() => {
    if (previous.current !== view) {
      previous.current = view;
      main.current?.focus();
      window.scrollTo(0, 0);
    }
  }, [view]);

  const profile = engine?.profile ?? starterProfile;
  const local = engine ? "Local ready" : unavailable ? "Local unavailable" : "Loading local";
  return (
    <div className="app-shell">
      <aside className="shell-sidebar">
        <header className="shell-brand"><p>LifeOS RPG</p><span className="paper-kicker">Paper Journal &middot; 8 Stats</span></header>
        <nav className="shell-nav" aria-label="Main">
          {views.map(([key, label], index) => (
            <a key={key} href={`#${key}`} aria-current={view === key ? "page" : undefined} className={index > 4 ? "desktop-only" : undefined}>
              <span aria-hidden="true" />{label}{key === "friends" && <small className="desktop-only"> &middot; Vault</small>}
            </a>
          ))}
        </nav>
        <Card className="shell-footer">
          <p className="paper-kicker">Tempo &amp; Vault</p>
          <p className="paper-pill">Normal &middot; Cheat Day Off</p>
          <p className="status-local" role="status">&#9679; {local}</p>
          <p>Personal Vault: Locked</p>
        </Card>
      </aside>
      <main className={view === "status" ? "shell-main shell-workspace" : "shell-main"} tabIndex={-1} ref={main}>
        {unavailable && !engine && <p className="shell-warning" role="alert">Local data is unavailable. Showing the sample profile.</p>}
        {view === "status" ? <><Status profile={profile} local={local} /><WorkspacePreview /></>
          : view === "rankup" ? <RankUp profile={profile} />
          : <Card className="shell-placeholder"><h1>{selected?.[1]}</h1><p>This view is not available yet.</p><ButtonLink href="#status">Back to Status</ButtonLink></Card>}
      </main>
    </div>
  );
}
