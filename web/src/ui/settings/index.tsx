"use client";

import { cheats } from "../../config/cheats";
import { useState, useSyncExternalStore } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import { isCheatEnabled, setCheatEnabled } from "../dev/cheat-panel";
import { Button, ButtonLink, Card } from "../primitives";
import { useVault } from "../vault";
import { AccountPanel } from "./account-panel";
import { AiPanel } from "./ai-panel";
import { DataPanel } from "./data-panel";
import { LanguageSwitch } from "./language-switch";
import { ReminderPanel } from "./reminder-panel";
import "./settings.css";

function subscribeCheat(callback: () => void) {
  window.addEventListener("lifeos:cheat-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("lifeos:cheat-change", callback);
    window.removeEventListener("storage", callback);
  };
}

type SettingsGroup = "vault" | "data" | "account" | "reminder" | "ai" | "dev";

const text = {
  en: {
    screen: "Settings", title: "Settings", subtitle: "Vault, backup, account, reminder & AI", appSubtitle: "Vault & backup", plan: "Weekly plan", friends: "Friends", more: "More screens", tabs: "Settings groups",
    groups: { vault: "Vault", data: "Data", account: "Account", reminder: "Reminder", ai: "AI", dev: "Dev" },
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
    screen: "Cài đặt", title: "Cài đặt", subtitle: "Kho, sao lưu, tài khoản, nhắc việc & AI", appSubtitle: "Kho & sao lưu", plan: "Kế hoạch tuần", friends: "Bạn bè", more: "Màn hình khác", tabs: "Nhóm cài đặt",
    groups: { vault: "Kho", data: "Dữ liệu", account: "Tài khoản", reminder: "Nhắc việc", ai: "AI", dev: "Dev" },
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

export function SettingsScreen({ start = "data" }: { start?: SettingsGroup }) {
  const lang = useLang();
  const t = text[lang];
  const cheatOn = useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false);
  const vault = useVault();
  const [vaultBusy, setVaultBusy] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [vaultError, setVaultError] = useState<"enable" | "disable">();
  // The phone app has no account yet (.docs/mobile-app.md, stage 4), and the other groups need one.
  const groups: readonly SettingsGroup[] = isApp ? (cheats ? ["data", "vault", "dev"] : ["data", "vault"]) : cheats
    ? ["data", "account", "vault", "reminder", "ai", "dev"]
    : ["data", "account", "vault", "reminder", "ai"];
  const [group, setGroup] = useState(groups.includes(start) ? start : "data");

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
          <p className="paper-meta">{isApp ? t.appSubtitle : t.subtitle}</p>
        </div>
      </header>

      <nav className="settings-screens" aria-label={t.more}>
        <ButtonLink href="#plan" className="paper-secondary">{t.plan}</ButtonLink>
        <ButtonLink href="#friends" className="paper-secondary">{t.friends}</ButtonLink>
      </nav>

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

        {group === "dev" && cheats && (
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
