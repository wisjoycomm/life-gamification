import { useState } from "react";
import { useLang } from "../../config/language";
import { Button, ButtonLink, Card } from "../primitives";
import { useVault } from "../vault";

const text = {
  en: {
    vaultTitle: "Password", vaultLoading: "Loading vault settings\u2026",
    vaultStatus: {
      loading: "\u2026", off: "Off", setup: "Not finished", notSetUp: "No password",
      unlocked: "Open", locked: "Locked",
    },
    offHint: "A password for your notes in Friends and SOUL. Without it, anyone with this device can read them. Turning it on encrypts what is already here.", enable: "Turn on",
    finishHint: "Finish saving your recovery key to activate Personal Vault encryption.", finish: "Finish setup",
    noPassword: "A password keeps your notes in Friends and SOUL for your eyes only. You have not made one yet.", setPassword: "Set up password", skip: "Go without one", disable: "Turn off",
    lockedHint: "Unlock the Vault before you turn it off. Your notes stay as they are.", unlock: "Unlock",
    openHint: "Your notes in Friends and SOUL are encrypted (AES-256-GCM). The Vault is open until you lock it.", lock: "Lock now",
    confirmHint: "Store Friends & SOUL locally without a password? Existing encrypted data will be decrypted to this device.", confirm: "Turn off", cancel: "Cancel",
    vaultErrors: { enable: "Could not enable Personal Vault. Try again.", disable: "Could not disable Personal Vault. Unlock it and try again." },
  },
  vi: {
    vaultTitle: "Khóa bằng mật khẩu", vaultLoading: "Đang tải cài đặt kho\u2026",
    vaultStatus: {
      loading: "\u2026", off: "Tắt", setup: "Chưa xong", notSetUp: "Chưa có mật khẩu",
      unlocked: "Đang mở", locked: "Đang khóa",
    },
    offHint: "Mật khẩu cho ghi chú trong Bạn bè và SOUL. Không có nó, ai cầm máy này cũng đọc được. Khi bật, ghi chú đang có sẽ được mã hóa.", enable: "Bật",
    finishHint: "Hãy lưu xong khóa khôi phục để bật mã hóa cho Kho cá nhân.", finish: "Hoàn tất",
    noPassword: "Mật khẩu giữ ghi chú trong Bạn bè và SOUL cho riêng bạn. Bạn chưa tạo mật khẩu.", setPassword: "Tạo mật khẩu", skip: "Không dùng mật khẩu", disable: "Tắt",
    lockedHint: "Hãy mở khóa kho trước khi tắt. Ghi chú của bạn vẫn giữ nguyên.", unlock: "Mở khóa",
    openHint: "Ghi chú trong Bạn bè và SOUL được mã hóa (AES-256-GCM). Kho đang mở cho đến khi bạn khóa lại.", lock: "Khóa ngay",
    confirmHint: "Lưu Bạn bè & SOUL trên máy mà không có mật khẩu? Dữ liệu đang mã hóa sẽ được giải mã trên máy này.", confirm: "Tắt mật khẩu", cancel: "Hủy",
    vaultErrors: { enable: "Không bật được Kho cá nhân. Hãy thử lại.", disable: "Không tắt được Kho cá nhân. Hãy mở khóa rồi thử lại." },
  },
};

/** Off, on and open, or on and locked. */
export function useVaultStatus() {
  const t = text[useLang()].vaultStatus;
  const vault = useVault();
  if (!vault || vault.disabled === undefined) return { label: t.loading, tone: "" };
  if (vault.disabled) return { label: t.off, tone: "" };
  if (vault.recoveryPhrase) return { label: t.setup, tone: "paper-indigo" };
  if (!vault.setup) return { label: t.notSetUp, tone: "" };
  return vault.unlocked ? { label: t.unlocked, tone: "paper-sage" } : { label: t.locked, tone: "paper-indigo" };
}

export function PrivacyPanel() {
  const t = text[useLang()];
  const vault = useVault();
  const status = useVaultStatus();
  const [vaultBusy, setVaultBusy] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [vaultError, setVaultError] = useState<"enable" | "disable">();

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

  return (
    <Card className="paper-flow">
      <div className="paper-row">
        <h2 className="settings-label">{t.vaultTitle}</h2>
        <span className={`paper-pill ${status.tone}`}>{status.label}</span>
      </div>
      {!vault || vault.disabled === undefined ? (
        <p role="status" className="paper-meta">{t.vaultLoading}</p>
      ) : vault.disabled ? (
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
              {t.skip}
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
  );
}
