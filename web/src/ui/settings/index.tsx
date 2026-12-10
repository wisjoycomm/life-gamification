"use client";

import { useSyncExternalStore } from "react";
import { applyTheme, defaultTheme, getActiveTheme, themeCatalog } from "../../config/themes";
import { isCheatEnabled, setCheatEnabled } from "../dev/cheat-panel";
import { Button, ButtonLink, Card } from "../primitives";
import "./settings.css";

function subscribeTheme(callback: () => void) {
  window.addEventListener("lifeos:theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("lifeos:theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function subscribeCheat(callback: () => void) {
  window.addEventListener("lifeos:cheat-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("lifeos:cheat-change", callback);
    window.removeEventListener("storage", callback);
  };
}

export function SettingsScreen() {
  const active = useSyncExternalStore(subscribeTheme, getActiveTheme, () => defaultTheme);
  const cheatOn = useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false);

  return (
    <section className="paper-screen settings-screen" aria-label="Skins and Settings">
      <header className="paper-header">
        <div>
          <h1>Skins &amp; Theme</h1>
          <p className="paper-meta">Instant CSS switch &middot; Synced with Focus Garden</p>
        </div>
        <ButtonLink href="#status" className="paper-secondary">Back</ButtonLink>
      </header>

      <div className="settings-skins" role="group" aria-label="App skins">
        {themeCatalog.map((skin) => {
          const selected = active === skin.id;
          return (
            <button
              key={skin.id}
              type="button"
              className="skin-card"
              aria-pressed={selected}
              onClick={() => applyTheme(skin.id)}
            >
              <span className="skin-preview" style={{ backgroundColor: skin.swatches[0] }} aria-hidden="true">
                <span className="skin-preview-card" style={{ backgroundColor: skin.swatches[1], borderColor: skin.swatches[3] }}>
                  <span className="skin-dot" style={{ backgroundColor: skin.swatches[2] }} />
                  <span className="skin-bar" style={{ backgroundColor: skin.swatches[3] }} />
                </span>
                <span className="skin-mode" style={{ color: skin.swatches[2] }}>{skin.mode}</span>
              </span>
              <strong className="skin-name">{skin.name}</strong>
              <span className="skin-sub">{skin.subtitle}</span>
              <span className={selected ? "paper-pill paper-sage skin-status" : "paper-pill skin-status"}>
                {selected ? "Active \u2713" : "Apply"}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="paper-flow settings-links">
        <h2 className="paper-kicker">Preview &amp; Navigation</h2>
        <p className="paper-meta">Focus Garden updates its sky, foliage, and wildlife colors immediately for every skin.</p>
        <div className="paper-actions">
          <ButtonLink href="#focus">Preview in Focus Garden &rarr;</ButtonLink>
          <ButtonLink href="#status" className="paper-secondary">Back to Status</ButtonLink>
        </div>
      </Card>

      {process.env.NODE_ENV === "development" && (
        <Card className="paper-flow settings-links">
          <h2 className="paper-kicker">Dev Sandbox (Local Only)</h2>
          <p className="paper-meta">Show or hide the floating DEV button for testing stats, Rank-Up, and Focus Garden growth.</p>
          <div className="paper-actions">
            <Button className="paper-secondary" aria-pressed={cheatOn} onClick={() => setCheatEnabled(!cheatOn)}>
              {cheatOn ? "Hide Cheat Panel" : "Show Cheat Panel"}
            </Button>
          </div>
        </Card>
      )}
    </section>
  );
}

export default SettingsScreen;
