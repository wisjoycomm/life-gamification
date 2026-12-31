"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import type { LangText } from "../../core-engine/text";
import { createVault, createVaultSession, type Biometric, type Scope, type VaultSetup } from "../../vault";
import { Button, ButtonLink, Card } from "../primitives";
import {
  commitSetupAndMigratePlain,
  disableVaultStorage,
  enableVaultStorage,
  loadVaultAccountState,
  readPlainDocument,
  vaultDb,
  writePlainDocument,
  type VaultSession,
} from "./storage";
import "./screens.css";

// ponytail: device-local encrypted documents; add authenticated sync with conflict handling.
type Access = {
  accountId: string;
  session: VaultSession | null;
  epoch: number;
  unlocked: boolean;
  disabled: boolean | undefined;
  lock: () => void;
  open: (method: "password" | "biometric" | "recovery", secret?: string) => Promise<void>;
  disableVault: () => Promise<void>;
  enableVault: () => Promise<void>;
  setup: VaultSetup | null | undefined;
  biometric?: Biometric;
  recoveryPhrase: string;
  confirmRecovery: () => Promise<void>;
};
const Vault = createContext<Access | null>(null);

// Mount once above Friends and SOUL with the current signed-in account ID.
export function VaultProvider({ accountId, biometric, children }: { accountId: string; biometric?: Biometric; children: ReactNode }) {
  return <VaultAccount key={accountId} accountId={accountId} biometric={biometric}>{children}</VaultAccount>;
}

function VaultAccount({ accountId, biometric, children }: { accountId: string; biometric?: Biometric; children: ReactNode }) {
  const [session, setSession] = useState<VaultSession | null>(null);
  const [setup, setSetup] = useState<VaultSetup | null>();
  const [disabled, setDisabled] = useState<boolean>();
  const [epoch, setEpoch] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [recoveryPhrase, setRecovery] = useState("");
  const pendingSetup = useRef<VaultSetup | null>(null);
  const generation = useRef(0);
  const inFlight = useRef(false);
  useEffect(() => {
    let alive = true;
    const current = createVaultSession(() => {
      generation.current++;
      pendingSetup.current = null;
      if (!alive) return;
      setUnlocked(false);
      setRecovery("");
      setEpoch(value => value + 1);
    });
    setSession(current);
    if (accountId.trim()) void loadVaultAccountState(accountId).then(state => {
      if (!alive) return;
      setSetup(state.setup);
      setDisabled(state.disabled);
    }).catch(() => { if (alive) setSession(null); });
    return () => { alive = false; current.dispose(); };
  }, [accountId]);

  const access: Access = {
    accountId, session, epoch, unlocked, disabled, setup, biometric, recoveryPhrase,
    lock: () => session?.lock(),
    async confirmRecovery() {
      const pending = pendingSetup.current;
      if (!pending || !session || session.locked) throw new Error("Vault locked");
      try { await commitSetupAndMigratePlain(accountId, pending, session); }
      catch (error) {
        const existing = await vaultDb.setups.get(accountId);
        if (existing) { session.lock(); setSetup(existing); }
        throw error;
      }
      pendingSetup.current = null;
      setSetup(pending);
      setDisabled(false);
      setRecovery("");
    },
    async disableVault() {
      if (!accountId.trim() || inFlight.current) throw new Error("Vault unavailable");
      inFlight.current = true;
      try {
        await disableVaultStorage(accountId, session);
        pendingSetup.current = null;
        session?.lock();
        setSetup(null);
        setRecovery("");
        setUnlocked(false);
        setDisabled(true);
        setEpoch(value => value + 1);
      } finally { inFlight.current = false; }
    },
    async enableVault() {
      if (!accountId.trim() || inFlight.current) throw new Error("Vault unavailable");
      inFlight.current = true;
      try {
        await enableVaultStorage(accountId);
        setDisabled(false);
        setEpoch(value => value + 1);
      } finally { inFlight.current = false; }
    },
    async open(method, secret = "") {
      if (!session || setup === undefined || inFlight.current) throw new Error("Vault unavailable");
      inFlight.current = true;
      try {
        if (!setup && method === "password") {
          const start = generation.current;
          const created = await createVault(secret);
          if (start !== generation.current) throw new Error("Vault locked");
          await session.unlockPassword(created.setup, secret);
          if (session.locked) throw new Error("Vault locked");
          pendingSetup.current = created.setup;
          setRecovery(created.recoveryPhrase);
        } else if (setup && method === "password") await session.unlockPassword(setup, secret);
        else if (setup && method === "recovery") await session.unlockRecovery(setup, secret);
        else if (setup && biometric && method === "biometric") await session.unlockBiometric(biometric);
        else throw new Error("Unlock method unavailable");
        if (session.locked) throw new Error("Vault locked");
        setUnlocked(true);
      } finally { inFlight.current = false; }
    },
  };
  return <Vault.Provider value={access}>{children}</Vault.Provider>;
}

export const useVault = () => useContext(Vault);

const text = {
  en: {
    title: "Personal Vault", off: "Vault off", sessionLocked: "Session-locked vault",
    offHint: "Personal Vault lock is turned off. Your CHA Relationship Diary and SOUL Chronicle open directly without a password.",
    hint: "Protects your CHA Relationship Diary and SOUL Chronicle (Way of Life, Goals, Bucket List).",
    keepKey: "Save this recovery key somewhere safe. It will only be shown once.", keptKey: "I saved my recovery key",
    openFriends: "Open Friends Diary", openSoul: "Open SOUL Chronicle", openSettings: "Open Settings",
    enable: "Enable Personal Vault", lock: "Lock Vault",
    biometric: "Unlock with Face ID / Fingerprint", noBiometric: "Biometric unlock is not enrolled on this device.",
    loading: "Loading vault...", unavailable: "Vault storage is unavailable.",
    recoveryKey: "Recovery key", password: "Or enter vault password", newPassword: "Create a vault password",
    unlock: "Unlock", create: "Create", usePassword: "Use vault password", useRecovery: "Use recovery key",
    skip: "Skip Vault (Use without password)", skipHint: "Store Friends & SOUL locally without a password. You can turn Vault on anytime in Settings.",
    offNotes: ["Stored locally on this device (unencrypted)", "Enable Personal Vault anytime in Settings"],
    notes: ["WebAuthn + AES-256-GCM encryption", "Key lives in RAM only \u2014 wiped on exit"],
    errors: {
      create: "Could not create the vault. Try again.",
      unlock: "Could not unlock. Check your credentials and try again.",
      finish: "Could not finish creating the vault. Try again.",
      skip: "Could not skip the vault. Try again.",
      enable: "Could not enable the vault. Try again.",
    },
  },
  vi: {
    title: "Kho cá nhân", off: "Kho đang tắt", sessionLocked: "Kho khóa theo phiên",
    offHint: "Khóa Kho cá nhân đang tắt. Nhật ký quan hệ CHA và Nhật ký SOUL mở thẳng, không cần mật khẩu.",
    hint: "Bảo vệ Nhật ký quan hệ CHA và Nhật ký SOUL (nguyên tắc sống, mục tiêu, Bucket List).",
    keepKey: "Hãy cất khóa khôi phục này ở nơi an toàn. Khóa chỉ hiện một lần.", keptKey: "Tôi đã cất khóa khôi phục",
    openFriends: "Mở nhật ký bạn bè", openSoul: "Mở Nhật ký SOUL", openSettings: "Mở Cài đặt",
    enable: "Bật Kho cá nhân", lock: "Khóa kho",
    biometric: "Mở khóa bằng Face ID / Vân tay", noBiometric: "Máy này chưa đăng ký mở khóa bằng sinh trắc học.",
    loading: "Đang tải kho...", unavailable: "Không dùng được bộ nhớ của kho.",
    recoveryKey: "Khóa khôi phục", password: "Hoặc nhập mật khẩu kho", newPassword: "Tạo mật khẩu kho",
    unlock: "Mở khóa", create: "Tạo", usePassword: "Dùng mật khẩu kho", useRecovery: "Dùng khóa khôi phục",
    skip: "Bỏ qua kho (dùng không mật khẩu)", skipHint: "Lưu Bạn bè & SOUL trên máy mà không có mật khẩu. Bạn có thể bật kho bất cứ lúc nào trong Cài đặt.",
    offNotes: ["Lưu trên máy này (không mã hóa)", "Bật Kho cá nhân bất cứ lúc nào trong Cài đặt"],
    notes: ["Mã hóa WebAuthn + AES-256-GCM", "Khóa chỉ nằm trong RAM, bị xóa khi thoát"],
    errors: {
      create: "Không tạo được kho. Hãy thử lại.",
      unlock: "Không mở khóa được. Hãy kiểm tra lại mật khẩu hoặc khóa rồi thử lại.",
      finish: "Chưa tạo xong kho. Hãy thử lại.",
      skip: "Không bỏ qua kho được. Hãy thử lại.",
      enable: "Không bật được kho. Hãy thử lại.",
    },
  },
};

export function VaultGate({ children, embedded = false }: { children: ReactNode; embedded?: boolean }) {
  const vault = useVault();
  return vault && !vault.recoveryPhrase && (vault.disabled === true || vault.unlocked)
    ? <div key={vault.epoch}>{children}</div>
    : <VaultLockScreen embedded={embedded} />;
}

export function VaultLockScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const t = text[useLang()];
  const vault = useVault();
  const passwordId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof text.en.errors>();
  const [recovery, setRecovery] = useState(false);
  const setup = vault?.setup;
  const disabled = vault?.disabled;
  const ready = !!vault?.session && setup !== undefined && disabled !== undefined;
  async function unlock(method: Parameters<Access["open"]>[0], secret?: string) {
    if (!vault || busy) return;
    setBusy(true);
    setError(undefined);
    try { await vault.open(method, secret); }
    catch { setError(setup ? "unlock" : "create"); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const secret = String(new FormData(event.currentTarget).get("secret") ?? "");
    event.currentTarget.reset();
    void unlock(recovery ? "recovery" : "password", secret);
  }
  async function confirmRecovery() {
    if (!vault || busy) return;
    setBusy(true);
    setError(undefined);
    try { await vault.confirmRecovery(); }
    catch { setError("finish"); }
    finally { setBusy(false); }
  }
  async function skipVault() {
    if (!vault || busy || setup) return;
    setBusy(true);
    setError(undefined);
    try { await vault.disableVault(); }
    catch { setError("skip"); }
    finally { setBusy(false); }
  }
  async function turnOnVault() {
    if (!vault || busy) return;
    setBusy(true);
    setError(undefined);
    try { await vault.enableVault(); }
    catch { setError("enable"); }
    finally { setBusy(false); }
  }
  const card = (
    <Card className="paper-lock-card">
      <p className="paper-badge indigo">{disabled ? t.off : t.sessionLocked}</p>
      <svg width="68" height="76" viewBox="0 0 68 76" aria-hidden="true" className="paper-lock-icon">
        <rect x="9" y="2" width="50" height="51" rx="22" fill="none" stroke="currentColor" strokeWidth="3" />
        <rect y="26" width="68" height="50" rx="10" fill="currentColor" />
        <circle cx="34" cy="51" r="6" fill="var(--bg-card)" />
      </svg>
      {embedded ? <h2>{t.title}</h2> : <h1>{t.title}</h1>}
      <p className="paper-lock-description">{disabled ? t.offHint : t.hint}</p>
      {vault?.recoveryPhrase ? <div className="paper-form">
        <p>{t.keepKey}</p>
        <code className="paper-note">{vault.recoveryPhrase}</code>
        <Button disabled={busy} onClick={() => void confirmRecovery()}>{t.keptKey}</Button>
      </div> : disabled ? <div className="paper-form paper-vault-links">
        <ButtonLink href="#friends" className="paper-secondary">{t.openFriends} &rarr;</ButtonLink>
        <ButtonLink href="#soul" className="paper-secondary">{t.openSoul} &rarr;</ButtonLink>
        <ButtonLink href="#settings" className="paper-secondary">{t.openSettings} &rarr;</ButtonLink>
        <Button disabled={busy} onClick={() => void turnOnVault()}>{t.enable}</Button>
      </div> : vault?.unlocked ? <div className="paper-form paper-vault-links">
        <ButtonLink href="#soul" className="paper-secondary">{t.openSoul} &rarr;</ButtonLink>
        <ButtonLink href="#friends" className="paper-secondary">{t.openFriends} &rarr;</ButtonLink>
        <Button onClick={vault.lock}>{t.lock}</Button>
      </div> : <>
        {/* Needs a passkey, which belongs to the address of a website. */}
        {!isApp && <><Button className="paper-biometric" disabled={!ready || !setup || !vault?.biometric || busy} onClick={() => void unlock("biometric")}>
          {t.biometric}
        </Button>
        {!vault?.biometric && <p className="paper-meta">{t.noBiometric}</p>}</>}
        {!ready ? <p role="status">{vault?.session && vault.accountId.trim() ? t.loading : t.unavailable}</p> :
          <form className="paper-form paper-lock-password" onSubmit={submit}>
            <label htmlFor={passwordId}>{recovery ? t.recoveryKey : setup ? t.password : t.newPassword}</label>
            <div className="paper-lock-input-row">
              <input id={passwordId} key={String(recovery)} name="secret" type="password" className="ui-input"
                placeholder={recovery ? `${t.recoveryKey}...` : "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"}
                required disabled={busy}
                autoComplete={!setup ? "new-password" : recovery ? "off" : "current-password"} />
              <Button type="submit" className="paper-secondary" disabled={busy}>{setup ? t.unlock : t.create}</Button>
            </div>
            {setup && <Button className="paper-secondary paper-recovery-button" disabled={busy} onClick={() => setRecovery(value => !value)}>
              {recovery ? t.usePassword : t.useRecovery}
            </Button>}
          </form>}
        {ready && !setup && <div className="paper-lock-skip">
          <Button className="paper-secondary" disabled={busy} onClick={() => void skipVault()}>
            {t.skip}
          </Button>
          <p className="paper-meta">{t.skipHint}</p>
        </div>}
      </>}
      {error && <p role="alert">{t.errors[error]}</p>}
      <div className="paper-note paper-lock-secnote">
        {(disabled ? t.offNotes : t.notes).map(note => <p key={note}>&bull; {isApp ? note.replace("WebAuthn + ", "") : note}</p>)}
      </div>
    </Card>
  );
  if (embedded) return <div className="paper-lock-inline" role="group" aria-label={t.title}>{card}</div>;
  return <section className="paper-screen paper-lock" aria-label={t.title}>{card}</section>;
}

const documentErrors = {
  readPlain: { en: "Could not read the local document.", vi: "Không đọc được tài liệu trên máy." },
  read: { en: "Could not read the encrypted document.", vi: "Không đọc được tài liệu đã mã hóa." },
  conflict: {
    en: "This document changed in another tab. Reopen this screen before saving again.",
    vi: "Tài liệu này đã thay đổi ở một tab khác. Hãy mở lại màn hình này trước khi lưu tiếp.",
  },
  savePlain: { en: "Could not save the local document. Try again.", vi: "Chưa lưu được tài liệu trên máy. Hãy thử lại." },
  save: { en: "Could not save the encrypted document. Try again.", vi: "Chưa lưu được tài liệu đã mã hóa. Hãy thử lại." },
};

// Use only inside VaultGate: lock unmounts the document, including unsaved form inputs.
export function useVaultDocument<T>(scope: Scope, initial: T) {
  const vault = useVault();
  const session = vault?.session;
  const accountId = vault?.accountId;
  const disabled = vault?.disabled === true;
  const [data, setData] = useState<T>();
  const revision = useRef<{ iv?: string } | null>(null);
  const [error, setError] = useState<LangText>();
  const [saving, setSaving] = useState(false);
  const active = useRef(false);
  const writing = useRef(false);
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    if (!accountId || (!disabled && !session)) return;
    void (async () => {
      try {
        if (disabled) {
          const result = await readPlainDocument(accountId, scope, initial);
          if (!cancelled) {
            revision.current = { iv: result.rev };
            setData(result.data);
          }
          return;
        }
        if (!session) return;
        const entry = await vaultDb.entries.get([accountId, scope]);
        const next = entry ? JSON.parse(await session.decrypt(scope, entry)) as T : initial;
        if (!cancelled && !session.locked) {
          revision.current = { iv: entry?.ivB64 };
          setData(next);
        }
      } catch { if (!cancelled) setError(disabled ? documentErrors.readPlain : documentErrors.read); }
    })();
    return () => { active.current = false; cancelled = true; revision.current = null; };
  }, [accountId, disabled, initial, scope, session]);

  async function save(nextData: T) {
    const record = revision.current;
    if (!accountId || !record || writing.current || !active.current) return false;
    if (!disabled && (!session || session.locked)) return false;
    writing.current = true;
    setSaving(true);
    setError(undefined);
    const key: [string, Scope] = [accountId, scope];
    try {
      if (disabled) {
        const nextRev = await writePlainDocument(accountId, scope, nextData, record.iv);
        if (!active.current) return false;
        revision.current = { iv: nextRev };
        setData(nextData);
        return true;
      }
      if (!session) return false;
      const envelope = await session.encrypt(scope, JSON.stringify(nextData));
      if (!active.current || session.locked) return false;
      await vaultDb.transaction("rw", vaultDb.entries, async () => {
        if ((await vaultDb.entries.get(key))?.ivB64 !== record.iv) throw new Error("Conflict");
        await vaultDb.entries.put(envelope, key);
      });
      if (!active.current || session.locked) return false;
      revision.current = { iv: envelope.ivB64 };
      setData(nextData);
      return true;
    } catch (reason) {
      if (active.current && (disabled || !session?.locked)) setError(reason instanceof Error && reason.message === "Conflict"
        ? documentErrors.conflict : disabled ? documentErrors.savePlain : documentErrors.save);
      return false;
    } finally {
      writing.current = false;
      if (active.current) setSaving(false);
    }
  }
  return { data, error, saving, save };
}
