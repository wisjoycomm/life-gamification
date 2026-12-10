"use client";

import Dexie, { type Table } from "dexie";
import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createVault, createVaultSession, type Biometric, type Scope, type VaultEnvelope, type VaultSetup } from "../../vault";
import { Button, ButtonLink, Card } from "../primitives";
import "./screens.css";

// ponytail: device-local encrypted documents; add authenticated sync with conflict handling.
class VaultDB extends Dexie {
  setups!: Table<VaultSetup, string>;
  entries!: Table<VaultEnvelope, [string, Scope]>;
  constructor() {
    super("lifeos-vault");
    this.version(1).stores({ setups: "", entries: "" });
  }
}
const db = new VaultDB();
type Session = ReturnType<typeof createVaultSession>;
type Access = { accountId: string; session: Session | null; epoch: number; unlocked: boolean; lock: () => void;
  open: (method: "password" | "biometric" | "recovery", secret?: string) => Promise<void>;
  setup: VaultSetup | null | undefined; biometric?: Biometric; recoveryPhrase: string; confirmRecovery: () => Promise<void> };
const Vault = createContext<Access | null>(null);

// Mount once above Friends and SOUL with the current signed-in account ID.
export function VaultProvider({ accountId, biometric, children }: { accountId: string; biometric?: Biometric; children: ReactNode }) {
  return <VaultAccount key={accountId} accountId={accountId} biometric={biometric}>{children}</VaultAccount>;
}

function VaultAccount({ accountId, biometric, children }: { accountId: string; biometric?: Biometric; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [setup, setSetup] = useState<VaultSetup | null>();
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
    if (accountId.trim()) void db.setups.get(accountId).then(value => {
      if (alive) setSetup(value ?? null);
    }).catch(() => { if (alive) setSession(null); });
    return () => { alive = false; current.dispose(); };
  }, [accountId]);

  const access: Access = {
    accountId, session, epoch, unlocked, setup, biometric, recoveryPhrase,
    lock: () => session?.lock(),
    async confirmRecovery() {
      const pending = pendingSetup.current;
      if (!pending || !session || session.locked) throw new Error("Vault locked");
      try { await db.setups.add(pending, accountId); }
      catch (error) {
        const existing = await db.setups.get(accountId);
        if (existing) { session.lock(); setSetup(existing); }
        throw error;
      }
      pendingSetup.current = null;
      setSetup(pending);
      setRecovery("");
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

export function VaultGate({ children }: { children: ReactNode }) {
  const vault = useVault();
  return vault?.unlocked && !vault.recoveryPhrase ? <div key={vault.epoch}>{children}</div> : <VaultLockScreen />;
}

export function VaultLockScreen() {
  const vault = useVault();
  const passwordId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);
  const setup = vault?.setup;
  const ready = !!vault?.session && setup !== undefined;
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
  return <section className="paper-screen paper-lock" aria-label="Personal Vault">
    <Card className="paper-lock-card">
      <p className="paper-badge indigo">Session-locked vault</p>
      <svg width="68" height="76" viewBox="0 0 68 76" aria-hidden="true" className="paper-lock-icon">
        <rect x="9" y="2" width="50" height="51" rx="22" fill="none" stroke="currentColor" strokeWidth="3" />
        <rect y="26" width="68" height="50" rx="10" fill="currentColor" />
        <circle cx="34" cy="51" r="6" fill="var(--bg-card)" />
      </svg>
      <h1>Personal Vault</h1>
      <p className="paper-lock-description">Protects your CHA Relationship Diary and SOUL Chronicle (Way of Life, Goals, Bucket List).</p>
      {vault?.recoveryPhrase ? <div className="paper-form">
        <p>Save this recovery key somewhere safe. It will only be shown once.</p>
        <code className="paper-note">{vault.recoveryPhrase}</code>
        <Button disabled={busy} onClick={() => void confirmRecovery()}>I saved my recovery key</Button>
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
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="paper-note paper-lock-secnote">
        <p>&bull; WebAuthn + AES-256-GCM encryption</p>
        <p>&bull; Key lives in RAM only &mdash; wiped on exit</p>
      </div>
    </Card>
    <ButtonLink href="#status" className="paper-secondary paper-lock-exit">Back to Status</ButtonLink>
  </section>;
}

// Use only inside VaultGate: lock unmounts the document, including unsaved form inputs.
export function useVaultDocument<T>(scope: Scope, initial: T) {
  const vault = useVault();
  const session = vault?.session;
  const accountId = vault?.accountId;
  const [data, setData] = useState<T>();
  const revision = useRef<{ iv?: string } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const active = useRef(false);
  const writing = useRef(false);
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    if (!session || !accountId) return;
    void (async () => {
      try {
        const entry = await db.entries.get([accountId, scope]);
        const data = entry ? JSON.parse(await session.decrypt(scope, entry)) as T : initial;
        if (!cancelled && !session.locked) {
          revision.current = { iv: entry?.ivB64 };
          setData(data);
        }
      } catch { if (!cancelled) setError("Could not read the encrypted document."); }
    })();
    return () => { active.current = false; cancelled = true; revision.current = null; };
  }, [accountId, initial, scope, session]);

  async function save(data: T) {
    const record = revision.current;
    if (!session || !accountId || !record || writing.current || !active.current || session.locked) return false;
    writing.current = true;
    setSaving(true);
    setError("");
    const key: [string, Scope] = [accountId, scope];
    try {
      const envelope = await session.encrypt(scope, JSON.stringify(data));
      if (!active.current || session.locked) return false;
      await db.transaction("rw", db.entries, async () => {
        if ((await db.entries.get(key))?.ivB64 !== record.iv) throw new Error("Conflict");
        await db.entries.put(envelope, key);
      });
      if (!active.current || session.locked) return false;
      revision.current = { iv: envelope.ivB64 };
      setData(data);
      return true;
    } catch (reason) {
      if (active.current && !session.locked) setError(reason instanceof Error && reason.message === "Conflict"
        ? "This document changed in another tab. Reopen this screen before saving again."
        : "Could not save the encrypted document. Try again.");
      return false;
    } finally {
      writing.current = false;
      if (active.current) setSaving(false);
    }
  }
  return { data, error, saving, save };
}
