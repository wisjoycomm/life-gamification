import Dexie, { type Table } from "dexie";
import type { Scope, VaultEnvelope, VaultSetup, createVaultSession } from "../../vault";
import { newId } from "../../store/new-id";

/** The vault belongs to this device. It does not follow the signed-in account. */
export const LOCAL_ACCOUNT = "local";
export const vaultScopes: readonly Scope[] = ["cha_contacts", "soul_chronicle"];

export type PlainVaultEntry = { data: unknown; rev: string };
export type VaultPref = { disabled: boolean };
export type VaultSession = ReturnType<typeof createVaultSession>;

/** Dexie store for encrypted vault envelopes, setups, local plaintext fallback, and vault preferences. */
export class VaultDB extends Dexie {
  setups!: Table<VaultSetup, string>;
  entries!: Table<VaultEnvelope, [string, Scope]>;
  plain!: Table<PlainVaultEntry, [string, Scope]>;
  prefs!: Table<VaultPref, string>;

  constructor(name = "lifeos-vault") {
    super(name);
    this.version(1).stores({ setups: "", entries: "" });
    this.version(2).stores({ setups: "", entries: "", plain: "", prefs: "" });
  }
}

export function createVaultDb(name = "lifeos-vault") {
  return new VaultDB(name);
}

export const vaultDb = createVaultDb();

/** The password is a choice: without one, and until the player asks for one, the vault is off. */
export async function loadVaultAccountState(accountId: string, db: VaultDB = vaultDb) {
  const [setup, pref] = await Promise.all([db.setups.get(accountId), db.prefs.get(accountId)]);
  return { setup: setup ?? null, disabled: pref ? pref.disabled : !setup };
}

/** Saves a new vault setup and encrypts any existing local plaintext documents in one transaction. */
export async function commitSetupAndMigratePlain(
  accountId: string,
  pending: VaultSetup,
  session: Pick<VaultSession, "locked" | "encrypt">,
  db: VaultDB = vaultDb,
) {
  const plainEntries = await Promise.all(
    vaultScopes.map(async (scope) => ({ scope, entry: await db.plain.get([accountId, scope]) })),
  );
  const migrated: { scope: Scope; envelope: VaultEnvelope }[] = [];
  for (const { scope, entry } of plainEntries) {
    if (!entry) continue;
    const envelope = await session.encrypt(scope, JSON.stringify(entry.data));
    if (session.locked) throw new Error("Vault locked");
    migrated.push({ scope, envelope });
  }
  await db.transaction("rw", db.setups, db.entries, db.plain, db.prefs, async () => {
    await db.setups.add(pending, accountId);
    for (const { scope, envelope } of migrated) {
      await db.entries.put(envelope, [accountId, scope]);
      await db.plain.delete([accountId, scope]);
    }
    await db.prefs.put({ disabled: false }, accountId);
  });
}

/** Disables the vault; if configured, requires an unlocked session to decrypt existing documents first. */
export async function disableVaultStorage(
  accountId: string,
  session: Pick<VaultSession, "locked" | "decrypt"> | null | undefined,
  db: VaultDB = vaultDb,
) {
  const existingSetup = await db.setups.get(accountId);
  if (!existingSetup) {
    await db.prefs.put({ disabled: true }, accountId);
    return;
  }
  if (!session || session.locked) throw new Error("Unlock vault before disabling");

  const encryptedEntries = await Promise.all(
    vaultScopes.map(async (scope) => ({ scope, entry: await db.entries.get([accountId, scope]) })),
  );
  const decrypted: { scope: Scope; data: unknown }[] = [];
  for (const { scope, entry } of encryptedEntries) {
    if (!entry) continue;
    const data = JSON.parse(await session.decrypt(scope, entry)) as unknown;
    if (session.locked) throw new Error("Vault locked");
    decrypted.push({ scope, data });
  }
  await db.transaction("rw", db.setups, db.entries, db.plain, db.prefs, async () => {
    for (const { scope, data } of decrypted) {
      await db.plain.put({ data, rev: newId() }, [accountId, scope]);
      await db.entries.delete([accountId, scope]);
    }
    await db.setups.delete(accountId);
    await db.prefs.put({ disabled: true }, accountId);
  });
}

export async function enableVaultStorage(accountId: string, db: VaultDB = vaultDb) {
  await db.prefs.put({ disabled: false }, accountId);
}

export async function readPlainDocument<T>(
  accountId: string,
  scope: Scope,
  initial: T,
  db: VaultDB = vaultDb,
): Promise<{ data: T; rev?: string }> {
  const entry = await db.plain.get([accountId, scope]);
  return { data: entry ? (entry.data as T) : initial, rev: entry?.rev };
}

export async function writePlainDocument<T>(
  accountId: string,
  scope: Scope,
  data: T,
  expectedRev: string | undefined,
  db: VaultDB = vaultDb,
): Promise<string> {
  const nextRev = newId();
  const key: [string, Scope] = [accountId, scope];
  await db.transaction("rw", db.plain, async () => {
    if ((await db.plain.get(key))?.rev !== expectedRev) throw new Error("Conflict");
    await db.plain.put({ data, rev: nextRev }, key);
  });
  return nextRev;
}
