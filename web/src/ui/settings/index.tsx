"use client";

import { useState, useSyncExternalStore } from "react";
import {
  applyOctagonConfig,
  applyOctagonSkin,
  defaultOctagonConfig,
  lineStyleCatalog,
  nodeStyleCatalog,
  OCTAGON_SKIN_EVENT,
  octagonSkinCatalog,
  radarStyleCatalog,
  readSavedOctagonConfig,
  VALUE_TIERS,
} from "../../config/octagon-skins";
import { applyTheme, defaultTheme, getActiveTheme, themeCatalog } from "../../config/themes";
import { isCheatEnabled, setCheatEnabled } from "../dev/cheat-panel";
import { Button, ButtonLink, Card } from "../primitives";
import { useVault } from "../vault";
import { AccountPanel } from "./account-panel";
import { DataPanel } from "./data-panel";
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

function subscribeOctagonSkin(callback: () => void) {
  window.addEventListener(OCTAGON_SKIN_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(OCTAGON_SKIN_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

type SettingsGroup = "themes" | "octagon" | "vault" | "data" | "account" | "dev";

const groupLabels: Record<SettingsGroup, string> = {
  themes: "Themes",
  octagon: "Octagon",
  vault: "Vault",
  data: "Data",
  account: "Account",
  dev: "Dev",
};

export function SettingsScreen({ start = "themes" }: { start?: SettingsGroup }) {
  const active = useSyncExternalStore(subscribeTheme, getActiveTheme, () => defaultTheme);
  const octagonConfig = useSyncExternalStore(subscribeOctagonSkin, readSavedOctagonConfig, () => defaultOctagonConfig);
  const activeOctagon = octagonConfig.skin;
  const cheatOn = useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false);
  const vault = useVault();
  const [group, setGroup] = useState(start);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [vaultError, setVaultError] = useState("");
  const isDarkTheme = themeCatalog.find((skin) => skin.id === active)?.mode === "dark";
  const groups: readonly SettingsGroup[] = process.env.NODE_ENV === "development"
    ? ["themes", "octagon", "vault", "data", "account", "dev"]
    : ["themes", "octagon", "vault", "data", "account"];

  async function handleEnableVault() {
    if (!vault || vaultBusy) return;
    setVaultBusy(true);
    setVaultError("");
    try {
      await vault.enableVault();
      window.location.hash = "vault";
    } catch {
      setVaultError("Could not enable Personal Vault. Try again.");
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleDisableVault() {
    if (!vault || vaultBusy) return;
    setVaultBusy(true);
    setVaultError("");
    try {
      await vault.disableVault();
      setConfirmDisable(false);
    } catch {
      setVaultError("Could not disable Personal Vault. Unlock it and try again.");
    } finally {
      setVaultBusy(false);
    }
  }

  const vaultDisabled = vault?.disabled === true;
  const vaultStatus = !vault || vault.disabled === undefined
    ? { label: "Loading", tone: "" }
    : vaultDisabled
      ? { label: "Off \u00b7 No Password", tone: "" }
      : vault.recoveryPhrase
        ? { label: "Setup In Progress", tone: "paper-indigo" }
        : !vault.setup
          ? { label: "On \u00b7 Not Set Up", tone: "" }
          : vault.unlocked
            ? { label: "On \u00b7 Unlocked", tone: "paper-sage" }
            : { label: "On \u00b7 Locked", tone: "paper-indigo" };

  return (
    <section className="paper-screen settings-screen" aria-label="Skins and Settings">
      <header className="paper-header">
        <div>
          <h1>Settings</h1>
          <p className="paper-meta">Skins, Vault, backup &amp; account</p>
        </div>
        <ButtonLink href="#status" className="paper-secondary">Back</ButtonLink>
      </header>

      <div className="settings-tabs" role="tablist" aria-label="Settings groups">
        {groups.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={group === id}
            aria-controls={`settings-panel-${id}`}
            className="settings-tab"
            onClick={() => setGroup(id)}
          >
            {groupLabels[id]}
          </button>
        ))}
      </div>

      <div
        className="settings-panel"
        role="tabpanel"
        id={`settings-panel-${group}`}
        aria-labelledby={`settings-tab-${group}`}
      >
        {group === "themes" && (
          <>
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
              <p className="paper-meta">Focus Garden and the Status Octagon adapt immediately to every theme.</p>
              <div className="paper-actions">
                <ButtonLink href="#focus">Preview in Focus Garden &rarr;</ButtonLink>
                <ButtonLink href="#status" className="paper-secondary">Back to Status</ButtonLink>
              </div>
            </Card>
          </>
        )}

        {group === "octagon" && (
          <>
            <div className="settings-skins" role="group" aria-label="Octagon skins">
              {octagonSkinCatalog.map((skin) => {
                const selected = activeOctagon === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    className="skin-card"
                    aria-pressed={selected}
                    onClick={() => applyOctagonSkin(skin.id)}
                  >
                    <span className="octagon-preview" aria-hidden="true">
                      <span className="octagon-preview-swatches">
                        {skin.swatches.map((hex, idx) => (
                          <span key={idx} className="octagon-swatch" style={{ backgroundColor: hex }} />
                        ))}
                      </span>
                      <span className="skin-mode">{skin.byTier ? "By Point" : "Mono"}</span>
                    </span>
                    <strong className="skin-name">{skin.name}</strong>
                    <span className="skin-sub">{skin.subtitle} &middot; {skin.radar} / {skin.line} / {skin.node}</span>
                    <span className={selected ? "paper-pill paper-sage skin-status" : "paper-pill skin-status"}>
                      {selected ? "Active \u2713" : "Apply"}
                    </span>
                  </button>
                );
              })}
            </div>

            <Card className="paper-flow octagon-customizer">
              <h2 className="paper-kicker">Customize Radar, Line &amp; Node</h2>
              <div className="octagon-option-row">
                <span className="octagon-option-label">Radar Frame</span>
                <div className="octagon-option-pills" role="group" aria-label="Radar frame style">
                  {radarStyleCatalog.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="octagon-pill-btn"
                      aria-pressed={octagonConfig.radar === opt.id}
                      onClick={() => applyOctagonConfig({ radar: opt.id })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="octagon-option-row">
                <span className="octagon-option-label">Line Style</span>
                <div className="octagon-option-pills" role="group" aria-label="Polygon line style">
                  {lineStyleCatalog.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="octagon-pill-btn"
                      aria-pressed={octagonConfig.line === opt.id}
                      onClick={() => applyOctagonConfig({ line: opt.id })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="octagon-option-row">
                <span className="octagon-option-label">Node Shape</span>
                <div className="octagon-option-pills" role="group" aria-label="Vertex node shape">
                  {nodeStyleCatalog.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="octagon-pill-btn"
                      aria-pressed={octagonConfig.node === opt.id}
                      onClick={() => applyOctagonConfig({ node: opt.id })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            {activeOctagon === "tier-rpg" && (
              <Card className="paper-flow octagon-legend-card">
                <h2 className="paper-kicker">Point Tier Colors (0.0 &ndash; 6.0)</h2>
                <div className="octagon-legend">
                  {VALUE_TIERS.map((tier) => {
                    const color = isDarkTheme ? tier.dark : tier.light;
                    return (
                      <span key={tier.id} className="octagon-legend-chip">
                        <span className="octagon-legend-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                        <strong>{tier.range}</strong>
                        <span>{tier.label}</span>
                      </span>
                    );
                  })}
                </div>
              </Card>
            )}

            <Card className="paper-flow settings-links">
              <h2 className="paper-kicker">Status Octagon Preview</h2>
              <p className="paper-meta">Each skin updates the PixiJS Octagon fill, perimeter glow, and breakout star flares live.</p>
              <div className="paper-actions">
                <ButtonLink href="#status">Preview on Status &rarr;</ButtonLink>
              </div>
            </Card>
          </>
        )}

        {group === "vault" && (
          <Card className="paper-flow settings-vault">
            <div className="paper-row">
              <h2 className="paper-kicker">Personal Vault (Friends &amp; SOUL)</h2>
              <span className={vaultStatus.tone ? `paper-pill ${vaultStatus.tone}` : "paper-pill"}>{vaultStatus.label}</span>
            </div>
            {!vault || vault.disabled === undefined ? (
              <p role="status" className="paper-meta">Loading vault settings&hellip;</p>
            ) : vaultDisabled ? (
              <>
                <p className="paper-meta">
                  Personal Vault lock is off. Friends and SOUL open directly without a password. Turning Vault on encrypts existing local data on this device.
                </p>
                <div className="paper-actions">
                  <Button disabled={vaultBusy} onClick={() => void handleEnableVault()}>
                    Enable Personal Vault
                  </Button>
                </div>
              </>
            ) : vault.recoveryPhrase ? (
              <>
                <p className="paper-meta">Finish saving your recovery key to activate Personal Vault encryption.</p>
                <div className="paper-actions">
                  <ButtonLink href="#vault">Finish Vault Setup</ButtonLink>
                </div>
              </>
            ) : !vault.setup ? (
              <>
                <p className="paper-meta">Personal Vault is enabled, but no password has been created yet.</p>
                <div className="paper-actions">
                  <ButtonLink href="#vault">Set Up Password</ButtonLink>
                  <Button className="paper-secondary" disabled={vaultBusy} onClick={() => void handleDisableVault()}>
                    Disable Vault
                  </Button>
                </div>
              </>
            ) : !vault.unlocked ? (
              <>
                <p className="paper-meta">
                  Unlock your Personal Vault first to disable password protection and keep your existing Friends Diary and SOUL Chronicle.
                </p>
                <div className="paper-actions">
                  <ButtonLink href="#vault">Unlock Vault</ButtonLink>
                </div>
              </>
            ) : (
              <>
                <p className="paper-meta">
                  Personal Vault is unlocked for this session and protects your Friends Diary and SOUL Chronicle with AES-256-GCM.
                </p>
                {confirmDisable ? (
                  <div className="settings-vault-confirm">
                    <p className="paper-meta">
                      Store Friends &amp; SOUL locally without a password? Existing encrypted data will be decrypted to this device.
                    </p>
                    <div className="paper-actions">
                      <Button disabled={vaultBusy} onClick={() => void handleDisableVault()}>
                        Confirm Disable
                      </Button>
                      <Button className="paper-secondary" disabled={vaultBusy} onClick={() => setConfirmDisable(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="paper-actions">
                    <Button className="paper-secondary" disabled={vaultBusy} onClick={vault.lock}>
                      Lock Now
                    </Button>
                    <Button className="paper-secondary" disabled={vaultBusy} onClick={() => { setVaultError(""); setConfirmDisable(true); }}>
                      Disable Vault
                    </Button>
                  </div>
                )}
              </>
            )}
            {vaultError && <p role="alert">{vaultError}</p>}
          </Card>
        )}

        {group === "data" && <DataPanel readableNotes={!vault?.setup} />}

        {group === "account" && <AccountPanel />}

        {group === "dev" && process.env.NODE_ENV === "development" && (
          <Card className="paper-flow settings-links">
            <h2 className="paper-kicker">Dev Sandbox (Local Only)</h2>
            <p className="paper-meta">Show or hide the floating DEV button for testing stats, Rank-Up, and Focus Garden growth.</p>
            <div className="paper-actions">
              <Button className="paper-secondary" aria-pressed={cheatOn} onClick={() => setCheatEnabled(!cheatOn)}>
                {cheatOn ? "Hide Cheat Panel" : "Show Cheat Panel"}
              </Button>
              <ButtonLink href="#dev-trees" className="paper-secondary">Open Tree Catalog &rarr;</ButtonLink>
            </div>
          </Card>
        )}
      </div>
    </section>
  );
}

export default SettingsScreen;
