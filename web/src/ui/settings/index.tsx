"use client";

import { useState, useSyncExternalStore } from "react";
import { useLang } from "../../config/language";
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
import { AiPanel } from "./ai-panel";
import { DataPanel } from "./data-panel";
import { LanguageSwitch } from "./language-switch";
import { ReminderPanel } from "./reminder-panel";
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

type SettingsGroup = "themes" | "octagon" | "vault" | "data" | "account" | "reminder" | "ai" | "dev";

const text = {
  en: {
    screen: "Skins and Settings", title: "Settings", subtitle: "Skins, Vault, backup, account, reminder & AI", back: "Back", tabs: "Settings groups",
    groups: { themes: "Themes", octagon: "Octagon", vault: "Vault", data: "Data", account: "Account", reminder: "Reminder", ai: "AI", dev: "Dev" },
    appSkins: "App skins", light: "light", dark: "dark", active: "Active \u2713", apply: "Apply",
    preview: "Preview & Navigation", themeHint: "Focus Garden and the Status Octagon adapt immediately to every theme.",
    previewFocus: "Preview in Focus Garden", backToStatus: "Back to Status",
    octagonSkins: "Octagon skins", byPoint: "By Point", mono: "Mono",
    customize: "Customize Radar, Line & Node",
    radar: "Radar Frame", radarStyle: "Radar frame style", line: "Line Style", lineStyle: "Polygon line style", node: "Node Shape", nodeStyle: "Vertex node shape",
    tiers: "Point Tier Colors (0.0 \u2013 6.0)",
    octagonPreview: "Status Octagon Preview", octagonHint: "Each skin updates the PixiJS Octagon fill, perimeter glow, and breakout star flares live.", previewStatus: "Preview on Status",
    vaultTitle: "Personal Vault (Friends & SOUL)", vaultLoading: "Loading vault settings\u2026",
    vaultStatus: {
      loading: "Loading", off: "Off \u00b7 No Password", setup: "Setup In Progress", notSetUp: "On \u00b7 Not Set Up",
      unlocked: "On \u00b7 Unlocked", locked: "On \u00b7 Locked",
    },
    offHint: "Personal Vault lock is off. Friends and SOUL open directly without a password. Turning Vault on encrypts existing local data on this device.", enable: "Enable Personal Vault",
    finishHint: "Finish saving your recovery key to activate Personal Vault encryption.", finish: "Finish Vault Setup",
    noPassword: "Personal Vault is enabled, but no password has been created yet.", setPassword: "Set Up Password", disable: "Disable Vault",
    lockedHint: "Unlock your Personal Vault first to disable password protection and keep your existing Friends Diary and SOUL Chronicle.", unlock: "Unlock Vault",
    openHint: "Personal Vault is unlocked for this session and protects your Friends Diary and SOUL Chronicle with AES-256-GCM.", lock: "Lock Now",
    confirmHint: "Store Friends & SOUL locally without a password? Existing encrypted data will be decrypted to this device.", confirm: "Confirm Disable", cancel: "Cancel",
    vaultErrors: { enable: "Could not enable Personal Vault. Try again.", disable: "Could not disable Personal Vault. Unlock it and try again." },
  },
  vi: {
    screen: "Giao diện và Cài đặt", title: "Cài đặt", subtitle: "Giao diện, kho, sao lưu, tài khoản, nhắc việc & AI", back: "Quay lại", tabs: "Nhóm cài đặt",
    groups: { themes: "Giao diện", octagon: "Bát giác", vault: "Kho", data: "Dữ liệu", account: "Tài khoản", reminder: "Nhắc việc", ai: "AI", dev: "Dev" },
    appSkins: "Giao diện của app", light: "sáng", dark: "tối", active: "Đang dùng \u2713", apply: "Áp dụng",
    preview: "Xem thử", themeHint: "Focus Garden và Bát giác ở Trạng thái đổi màu ngay theo giao diện.",
    previewFocus: "Xem trong Focus Garden", backToStatus: "Về Trạng thái",
    octagonSkins: "Kiểu Bát giác", byPoint: "Theo điểm", mono: "Một màu",
    customize: "Tùy chỉnh khung, nét & đỉnh",
    radar: "Khung radar", radarStyle: "Kiểu khung radar", line: "Kiểu nét", lineStyle: "Kiểu nét đa giác", node: "Hình đỉnh", nodeStyle: "Hình dạng ở các đỉnh",
    tiers: "Màu theo bậc điểm (0.0 \u2013 6.0)",
    octagonPreview: "Xem thử Bát giác", octagonHint: "Mỗi kiểu đổi ngay màu nền, viền sáng và tia sao bứt phá của Bát giác.", previewStatus: "Xem ở Trạng thái",
    vaultTitle: "Kho cá nhân (Bạn bè & SOUL)", vaultLoading: "Đang tải cài đặt kho\u2026",
    vaultStatus: {
      loading: "Đang tải", off: "Tắt \u00b7 Không mật khẩu", setup: "Đang thiết lập", notSetUp: "Bật \u00b7 Chưa thiết lập",
      unlocked: "Bật \u00b7 Đang mở", locked: "Bật \u00b7 Đang khóa",
    },
    offHint: "Khóa Kho cá nhân đang tắt. Bạn bè và SOUL mở thẳng, không cần mật khẩu. Bật kho sẽ mã hóa dữ liệu đang có trên máy này.", enable: "Bật Kho cá nhân",
    finishHint: "Hãy lưu xong khóa khôi phục để bật mã hóa cho Kho cá nhân.", finish: "Hoàn tất thiết lập kho",
    noPassword: "Kho cá nhân đã bật nhưng chưa có mật khẩu.", setPassword: "Tạo mật khẩu", disable: "Tắt kho",
    lockedHint: "Hãy mở khóa Kho cá nhân trước. Khi đó bạn có thể tắt mật khẩu mà vẫn giữ Nhật ký quan hệ và Nhật ký SOUL.", unlock: "Mở khóa kho",
    openHint: "Kho cá nhân đang mở trong phiên này và bảo vệ Nhật ký quan hệ, Nhật ký SOUL bằng AES-256-GCM.", lock: "Khóa ngay",
    confirmHint: "Lưu Bạn bè & SOUL trên máy mà không có mật khẩu? Dữ liệu đang mã hóa sẽ được giải mã trên máy này.", confirm: "Xác nhận tắt", cancel: "Hủy",
    vaultErrors: { enable: "Không bật được Kho cá nhân. Hãy thử lại.", disable: "Không tắt được Kho cá nhân. Hãy mở khóa rồi thử lại." },
  },
};

export function SettingsScreen({ start = "themes" }: { start?: SettingsGroup }) {
  const lang = useLang();
  const t = text[lang];
  const active = useSyncExternalStore(subscribeTheme, getActiveTheme, () => defaultTheme);
  const octagonConfig = useSyncExternalStore(subscribeOctagonSkin, readSavedOctagonConfig, () => defaultOctagonConfig);
  const activeOctagon = octagonConfig.skin;
  const cheatOn = useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false);
  const vault = useVault();
  const [group, setGroup] = useState(start);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [vaultError, setVaultError] = useState<"enable" | "disable">();
  const isDarkTheme = themeCatalog.find((skin) => skin.id === active)?.mode === "dark";
  const groups: readonly SettingsGroup[] = process.env.NODE_ENV === "development"
    ? ["themes", "octagon", "vault", "data", "account", "reminder", "ai", "dev"]
    : ["themes", "octagon", "vault", "data", "account", "reminder", "ai"];

  async function handleEnableVault() {
    if (!vault || vaultBusy) return;
    setVaultBusy(true);
    setVaultError(undefined);
    try {
      await vault.enableVault();
      window.location.hash = "vault";
    } catch {
      setVaultError("enable");
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleDisableVault() {
    if (!vault || vaultBusy) return;
    setVaultBusy(true);
    setVaultError(undefined);
    try {
      await vault.disableVault();
      setConfirmDisable(false);
    } catch {
      setVaultError("disable");
    } finally {
      setVaultBusy(false);
    }
  }

  const vaultDisabled = vault?.disabled === true;
  const vaultStatus = !vault || vault.disabled === undefined
    ? { label: t.vaultStatus.loading, tone: "" }
    : vaultDisabled
      ? { label: t.vaultStatus.off, tone: "" }
      : vault.recoveryPhrase
        ? { label: t.vaultStatus.setup, tone: "paper-indigo" }
        : !vault.setup
          ? { label: t.vaultStatus.notSetUp, tone: "" }
          : vault.unlocked
            ? { label: t.vaultStatus.unlocked, tone: "paper-sage" }
            : { label: t.vaultStatus.locked, tone: "paper-indigo" };

  return (
    <section className="paper-screen settings-screen" aria-label={t.screen}>
      <header className="paper-header">
        <div>
          <h1>{t.title}</h1>
          <p className="paper-meta">{t.subtitle}</p>
        </div>
        <ButtonLink href="#status" className="paper-secondary">{t.back}</ButtonLink>
      </header>

      <LanguageSwitch />

      <div className="settings-tabs" role="tablist" aria-label={t.tabs}>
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
            {t.groups[id]}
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
            <div className="settings-skins" role="group" aria-label={t.appSkins}>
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
                      <span className="skin-mode" style={{ color: skin.swatches[2] }}>{t[skin.mode]}</span>
                    </span>
                    <strong className="skin-name">{skin.name[lang]}</strong>
                    <span className="skin-sub">{skin.subtitle[lang]}</span>
                    <span className={selected ? "paper-pill paper-sage skin-status" : "paper-pill skin-status"}>
                      {selected ? t.active : t.apply}
                    </span>
                  </button>
                );
              })}
            </div>

            <Card className="paper-flow settings-links">
              <h2 className="paper-kicker">{t.preview}</h2>
              <p className="paper-meta">{t.themeHint}</p>
              <div className="paper-actions">
                <ButtonLink href="#focus">{t.previewFocus} &rarr;</ButtonLink>
                <ButtonLink href="#status" className="paper-secondary">{t.backToStatus}</ButtonLink>
              </div>
            </Card>
          </>
        )}

        {group === "octagon" && (
          <>
            <div className="settings-skins" role="group" aria-label={t.octagonSkins}>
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
                      <span className="skin-mode">{skin.byTier ? t.byPoint : t.mono}</span>
                    </span>
                    <strong className="skin-name">{skin.name[lang]}</strong>
                    <span className="skin-sub">{skin.subtitle[lang]} &middot; {[
                      radarStyleCatalog.find(({ id }) => id === skin.radar),
                      lineStyleCatalog.find(({ id }) => id === skin.line),
                      nodeStyleCatalog.find(({ id }) => id === skin.node),
                    ].map((style) => style?.label[lang].toLowerCase()).join(" / ")}</span>
                    <span className={selected ? "paper-pill paper-sage skin-status" : "paper-pill skin-status"}>
                      {selected ? t.active : t.apply}
                    </span>
                  </button>
                );
              })}
            </div>

            <Card className="paper-flow octagon-customizer">
              <h2 className="paper-kicker">{t.customize}</h2>
              <div className="octagon-option-row">
                <span className="octagon-option-label">{t.radar}</span>
                <div className="octagon-option-pills" role="group" aria-label={t.radarStyle}>
                  {radarStyleCatalog.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="octagon-pill-btn"
                      aria-pressed={octagonConfig.radar === opt.id}
                      onClick={() => applyOctagonConfig({ radar: opt.id })}
                    >
                      {opt.label[lang]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="octagon-option-row">
                <span className="octagon-option-label">{t.line}</span>
                <div className="octagon-option-pills" role="group" aria-label={t.lineStyle}>
                  {lineStyleCatalog.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="octagon-pill-btn"
                      aria-pressed={octagonConfig.line === opt.id}
                      onClick={() => applyOctagonConfig({ line: opt.id })}
                    >
                      {opt.label[lang]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="octagon-option-row">
                <span className="octagon-option-label">{t.node}</span>
                <div className="octagon-option-pills" role="group" aria-label={t.nodeStyle}>
                  {nodeStyleCatalog.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="octagon-pill-btn"
                      aria-pressed={octagonConfig.node === opt.id}
                      onClick={() => applyOctagonConfig({ node: opt.id })}
                    >
                      {opt.label[lang]}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            {activeOctagon === "tier-rpg" && (
              <Card className="paper-flow octagon-legend-card">
                <h2 className="paper-kicker">{t.tiers}</h2>
                <div className="octagon-legend">
                  {VALUE_TIERS.map((tier) => {
                    const color = isDarkTheme ? tier.dark : tier.light;
                    return (
                      <span key={tier.id} className="octagon-legend-chip">
                        <span className="octagon-legend-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                        <strong>{tier.range}</strong>
                        <span>{tier.label[lang]}</span>
                      </span>
                    );
                  })}
                </div>
              </Card>
            )}

            <Card className="paper-flow settings-links">
              <h2 className="paper-kicker">{t.octagonPreview}</h2>
              <p className="paper-meta">{t.octagonHint}</p>
              <div className="paper-actions">
                <ButtonLink href="#status">{t.previewStatus} &rarr;</ButtonLink>
              </div>
            </Card>
          </>
        )}

        {group === "vault" && (
          <Card className="paper-flow settings-vault">
            <div className="paper-row">
              <h2 className="paper-kicker">{t.vaultTitle}</h2>
              <span className={vaultStatus.tone ? `paper-pill ${vaultStatus.tone}` : "paper-pill"}>{vaultStatus.label}</span>
            </div>
            {!vault || vault.disabled === undefined ? (
              <p role="status" className="paper-meta">{t.vaultLoading}</p>
            ) : vaultDisabled ? (
              <>
                <p className="paper-meta">{t.offHint}</p>
                <div className="paper-actions">
                  <Button disabled={vaultBusy} onClick={() => void handleEnableVault()}>
                    {t.enable}
                  </Button>
                </div>
              </>
            ) : vault.recoveryPhrase ? (
              <>
                <p className="paper-meta">{t.finishHint}</p>
                <div className="paper-actions">
                  <ButtonLink href="#vault">{t.finish}</ButtonLink>
                </div>
              </>
            ) : !vault.setup ? (
              <>
                <p className="paper-meta">{t.noPassword}</p>
                <div className="paper-actions">
                  <ButtonLink href="#vault">{t.setPassword}</ButtonLink>
                  <Button className="paper-secondary" disabled={vaultBusy} onClick={() => void handleDisableVault()}>
                    {t.disable}
                  </Button>
                </div>
              </>
            ) : !vault.unlocked ? (
              <>
                <p className="paper-meta">{t.lockedHint}</p>
                <div className="paper-actions">
                  <ButtonLink href="#vault">{t.unlock}</ButtonLink>
                </div>
              </>
            ) : (
              <>
                <p className="paper-meta">{t.openHint}</p>
                {confirmDisable ? (
                  <div className="settings-vault-confirm">
                    <p className="paper-meta">{t.confirmHint}</p>
                    <div className="paper-actions">
                      <Button disabled={vaultBusy} onClick={() => void handleDisableVault()}>
                        {t.confirm}
                      </Button>
                      <Button className="paper-secondary" disabled={vaultBusy} onClick={() => setConfirmDisable(false)}>
                        {t.cancel}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="paper-actions">
                    <Button className="paper-secondary" disabled={vaultBusy} onClick={vault.lock}>
                      {t.lock}
                    </Button>
                    <Button className="paper-secondary" disabled={vaultBusy} onClick={() => { setVaultError(undefined); setConfirmDisable(true); }}>
                      {t.disable}
                    </Button>
                  </div>
                )}
              </>
            )}
            {vaultError && <p role="alert">{t.vaultErrors[vaultError]}</p>}
          </Card>
        )}

        {group === "data" && <DataPanel readableNotes={!vault?.setup} />}

        {group === "account" && <AccountPanel />}

        {group === "reminder" && <ReminderPanel />}

        {group === "ai" && <AiPanel />}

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
