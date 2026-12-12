"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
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

export function VaultGate({ children, embedded = false }: { children: ReactNode; embedded?: boolean }) {
  const vault = useVault();
  return vault && !vault.recoveryPhrase && (vault.disabled === true || vault.unlocked)
    ? <div key={vault.epoch}>{children}</div>
    : <VaultLockScreen embedded={embedded} />;
}

export function VaultLockScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const vault = useVault();
  const passwordId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);
  const setup = vault?.setup;
  const disabled = vault?.disabled;
  const ready = !!vault?.session && setup !== undefined && disabled !== undefined;
  async function unlock(method: Parameters<Access["open"]>[0], secret?: string) {
    if (!vault || busy) return;
    setBusy(true);
    setError("");
    try { await vault.open(method, secret); }
    catch { setError(!setup ? "Could not create the vault. Try again." : "Could not unlock. Check your credentials and try again."); }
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
    setError("");
    try { await vault.confirmRecovery(); }
    catch { setError("Could not finish creating the vault. Try again."); }
    finally { setBusy(false); }
  }
  async function skipVault() {
    if (!vault || busy || setup) return;
    setBusy(true);
    setError("");
    try { await vault.disableVault(); }
    catch { setError("Could not skip the vault. Try again."); }
    finally { setBusy(false); }
  }
  async function turnOnVault() {
    if (!vault || busy) return;
    setBusy(true);
    setError("");
    try { await vault.enableVault(); }
    catch { setError("Could not enable the vault. Try again."); }
    finally { setBusy(false); }
  }
  const card = (
    <Card className="paper-lock-card">
      <p className="paper-badge indigo">{disabled ? "Vault off" : "Session-locked vault"}</p>
      <svg width="68" height="76" viewBox="0 0 68 76" aria-hidden="true" className="paper-lock-icon">
        <rect x="9" y="2" width="50" height="51" rx="22" fill="none" stroke="currentColor" strokeWidth="3" />
        <rect y="26" width="68" height="50" rx="10" fill="currentColor" />
        <circle cx="34" cy="51" r="6" fill="var(--bg-card)" />
      </svg>
      {embedded ? <h2>Personal Vault</h2> : <h1>Personal Vault</h1>}
      <p className="paper-lock-description">
        {disabled
          ? "Personal Vault lock is turned off. Your CHA Relationship Diary and SOUL Chronicle open directly without a password."
          : "Protects your CHA Relationship Diary and SOUL Chronicle (Way of Life, Goals, Bucket List)."}
      </p>
      {vault?.recoveryPhrase ? <div className="paper-form">
        <p>Save this recovery key somewhere safe. It will only be shown once.</p>
        <code className="paper-note">{vault.recoveryPhrase}</code>
        <Button disabled={busy} onClick={() => void confirmRecovery()}>I saved my recovery key</Button>
      </div> : disabled ? <div className="paper-form paper-vault-links">
        <ButtonLink href="#friends" className="paper-secondary">Open Friends Diary &rarr;</ButtonLink>
        <ButtonLink href="#soul" className="paper-secondary">Open SOUL Chronicle &rarr;</ButtonLink>
        <ButtonLink href="#settings" className="paper-secondary">Open Settings &rarr;</ButtonLink>
        <Button disabled={busy} onClick={() => void turnOnVault()}>Enable Personal Vault</Button>
      </div> : vault?.unlocked ? <div className="paper-form paper-vault-links">
        <ButtonLink href="#soul" className="paper-secondary">Open SOUL Chronicle &rarr;</ButtonLink>
        <ButtonLink href="#friends" className="paper-secondary">Open Friends Diary &rarr;</ButtonLink>
        <ButtonLink href="#prof" className="paper-secondary">Open PROF Portfolio &rarr;</ButtonLink>
        <Button onClick={vault.lock}>Lock Vault</Button>
      </div> : <>
        <Button className="paper-biometric" disabled={!ready || !setup || !vault?.biometric || busy} onClick={() => void unlock("biometric")}>
          Unlock with Face ID / Fingerprint
        </Button>
        {!vault?.biometric && <p className="paper-meta">Biometric unlock is not enrolled on this device.</p>}
        {!ready ? <p role="status">{vault?.session && vault.accountId.trim() ? "Loading vault..." : "Vault storage is unavailable."}</p> :
          <form className="paper-form paper-lock-password" onSubmit={submit}>
            <label htmlFor={passwordId}>{recovery ? "Recovery key" : setup ? "Or enter vault password" : "Create a vault password"}</label>
            <div className="paper-lock-input-row">
              <input id={passwordId} key={String(recovery)} name="secret" type="password" className="ui-input"
                placeholder={recovery ? "Recovery key..." : "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"}
                required disabled={busy}
                autoComplete={!setup ? "new-password" : recovery ? "off" : "current-password"} />
              <Button type="submit" className="paper-secondary" disabled={busy}>{setup ? "Unlock" : "Create"}</Button>
            </div>
            {setup && <Button className="paper-secondary paper-recovery-button" disabled={busy} onClick={() => setRecovery(value => !value)}>
              {recovery ? "Use vault password" : "Use recovery key"}
            </Button>}
          </form>}
        {ready && !setup && <div className="paper-lock-skip">
          <Button className="paper-secondary" disabled={busy} onClick={() => void skipVault()}>
            Skip Vault (Use without password)
          </Button>
          <p className="paper-meta">Store Friends &amp; SOUL locally without a password. You can turn Vault on anytime in Settings.</p>
        </div>}
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="paper-note paper-lock-secnote">
        {disabled ? <>
          <p>&bull; Stored locally on this device (unencrypted)</p>
          <p>&bull; Enable Personal Vault anytime in Settings</p>
        </> : <>
          <p>&bull; WebAuthn + AES-256-GCM encryption</p>
          <p>&bull; Key lives in RAM only &mdash; wiped on exit</p>
        </>}
      </div>
    </Card>
  );
  if (embedded) return <div className="paper-lock-inline" aria-label="Personal Vault">{card}</div>;
  return <section className="paper-screen paper-lock" aria-label="Personal Vault">{card}</section>;
}

// Use only inside VaultGate: lock unmounts the document, including unsaved form inputs.
export function useVaultDocument<T>(scope: Scope, initial: T) {
  const vault = useVault();
  const session = vault?.session;
  const accountId = vault?.accountId;
  const disabled = vault?.disabled === true;
  const [data, setData] = useState<T>();
  const revision = useRef<{ iv?: string } | null>(null);
  const [error, setError] = useState("");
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
      } catch { if (!cancelled) setError(disabled ? "Could not read the local document." : "Could not read the encrypted document."); }
    })();
    return () => { active.current = false; cancelled = true; revision.current = null; };
  }, [accountId, disabled, initial, scope, session]);

  async function save(nextData: T) {
    const record = revision.current;
    if (!accountId || !record || writing.current || !active.current) return false;
    if (!disabled && (!session || session.locked)) return false;
    writing.current = true;
    setSaving(true);
    setError("");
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
        ? "This document changed in another tab. Reopen this screen before saving again."
        : disabled ? "Could not save the local document. Try again." : "Could not save the encrypted document. Try again.");
      return false;
    } finally {
      writing.current = false;
      if (active.current) setSaving(false);
    }
  }
  return { data, error, saving, save };
}
