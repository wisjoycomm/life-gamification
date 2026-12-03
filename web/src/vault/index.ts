import { aes, fromPassword, open, recoveryKey, seal, type VaultSetup, type Wrapped } from './crypto';
import { fromBiometric, type Biometric } from './biometric';
export { enrollBiometric, type Biometric } from './biometric';
export { createVault, type VaultSetup } from './crypto';
export type Scope = 'cha_contacts' | 'soul_chronicle';
export type VaultEnvelope = Wrapped & { version: 1; scope: Scope; updatedAt: string };
function label(scope: Scope, updatedAt: string) {
  if (scope !== 'cha_contacts' && scope !== 'soul_chronicle') throw new Error('Invalid vault scope');
  return JSON.stringify([1, scope, updatedAt]);
}
// Create one session for both private stores; clearPrivateState must erase both on lock.
export function createVaultSession(clearPrivateState: () => void, graceMs = 0) {
  if (!Number.isFinite(graceMs) || graceMs < 0 || graceMs > 30000) throw new Error('Invalid grace period');
  let key: CryptoKey | undefined, generation = 0, disposed = false;
  let idleAt = Infinity, hiddenAt = Infinity;
  let idle: ReturnType<typeof setTimeout>, background: ReturnType<typeof setTimeout>;
  const listeners = new AbortController();
  function lock() {
    generation++;
    key = undefined;
    clearTimeout(idle); clearTimeout(background);
    idleAt = hiddenAt = Infinity;
    clearPrivateState();
  }
  function expired() { return Date.now() >= Math.min(idleAt, hiddenAt); }
  function activity() {
    if (expired()) return lock();
    if (!key || document.hidden) return;
    clearTimeout(idle);
    idleAt = Date.now() + 300000;
    idle = setTimeout(lock, 300000);
  }
  function visibility() {
    if (expired() || (document.hidden && !graceMs)) return lock();
    clearTimeout(background);
    hiddenAt = document.hidden ? Date.now() + graceMs : Infinity;
    if (document.hidden) background = setTimeout(lock, graceMs);
  }
  for (const event of ['pagehide', 'beforeunload']) window.addEventListener(event, lock, { signal: listeners.signal });
  document.addEventListener('visibilitychange', visibility, { signal: listeners.signal });
  for (const event of ['pointerdown', 'keydown', 'scroll', 'input']) document.addEventListener(event, activity, { capture: true, passive: true, signal: listeners.signal });
  async function unlock(load: () => Promise<Uint8Array<ArrayBuffer>>) {
    if (disposed || document.hidden) throw new Error('Vault unavailable');
    lock();
    const token = generation, raw = await load();
    try {
      if (raw.length !== 32) throw new Error('Invalid vault key');
      const next = await aes(raw);
      if (token !== generation || document.hidden) throw new Error('Vault locked');
      key = next;
      activity();
    } finally { raw.fill(0); }
  }
  function active() {
    if (expired()) lock();
    if (!key) throw new Error('Vault locked');
    return key;
  }
  return {
    get locked() { if (expired()) lock(); return !key; }, lock,
    dispose() { disposed = true; listeners.abort(); lock(); },
    unlockPassword: (setup: VaultSetup, password: string) => unlock(() => fromPassword(setup, password)),
    unlockRecovery: (setup: VaultSetup, phrase: string) => unlock(async () => {
      if (setup.version !== 1) throw new Error('Unknown vault version');
      return open(await recoveryKey(phrase), setup.recovery, 'vault:1:recovery');
    }),
    unlockBiometric: (entry: Biometric) => unlock(() => fromBiometric(entry)),
    async encrypt(scope: Scope, plaintext: string): Promise<VaultEnvelope> {
      const k = active(), updatedAt = new Date().toISOString();
      const data = new TextEncoder().encode(plaintext);
      try { return { version: 1, scope, updatedAt, ...await seal(k, data, label(scope, updatedAt)) }; }
      finally { data.fill(0); }
    },
    async decrypt(scope: Scope, envelope: VaultEnvelope) {
      if (envelope.version !== 1 || envelope.scope !== scope) throw new Error('Unexpected vault envelope');
      const k = active(), data = await open(k, envelope, label(scope, envelope.updatedAt));
      try {
        if (active() !== k) throw new Error('Vault locked');
        return new TextDecoder('utf-8', { fatal: true }).decode(data);
      } finally { data.fill(0); }
    },
  };
}
