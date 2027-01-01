import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createVault, createVaultSession } from "../../vault";
import {
  commitSetupAndMigratePlain,
  createVaultDb,
  disableVaultStorage,
  enableVaultStorage,
  loadVaultAccountState,
  readPlainDocument,
  writePlainDocument,
  type VaultDB,
} from "./storage";

let db: VaultDB;
let session: ReturnType<typeof createVaultSession>;

beforeEach(() => {
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("window", new EventTarget());
  db = createVaultDb(`lifeos-vault-test-${crypto.randomUUID()}`);
  session = createVaultSession(() => {});
});

afterEach(async () => {
  session.dispose();
  await db.delete();
  vi.unstubAllGlobals();
});

it("has no password until the player asks for one", async () => {
  expect(await loadVaultAccountState("local", db)).toEqual({ setup: null, disabled: true });
  await enableVaultStorage("local", db);
  expect(await loadVaultAccountState("local", db)).toEqual({ setup: null, disabled: false });
});

it("stays locked for whoever made a password", async () => {
  const { setup } = await createVault("my-strong-passphrase");
  await db.setups.put(setup, "local");
  expect(await loadVaultAccountState("local", db)).toEqual({ setup, disabled: false });
});

it("supports skipping vault and reading/writing plain documents with conflict detection", async () => {
  await disableVaultStorage("local", session, db);
  expect(await loadVaultAccountState("local", db)).toEqual({ setup: null, disabled: true });

  const initial = await readPlainDocument("local", "cha_contacts", [] as { id: string; name: string }[], db);
  expect(initial).toEqual({ data: [], rev: undefined });

  const contacts = [{ id: "c1", name: "Tuan" }];
  const rev1 = await writePlainDocument("local", "cha_contacts", contacts, initial.rev, db);
  expect(await readPlainDocument("local", "cha_contacts", [], db)).toEqual({ data: contacts, rev: rev1 });

  await expect(writePlainDocument("local", "cha_contacts", [], initial.rev, db)).rejects.toThrow("Conflict");
});

it("migrates plain documents to encrypted entries when enabling and setting up the vault", async () => {
  await disableVaultStorage("local", session, db);
  const contacts = [{ id: "c1", name: "Minh" }];
  const chronicle = { identity: "Hero", goals: [{ id: "g1", title: "Ship v1", progress: 50 }] };
  await writePlainDocument("local", "cha_contacts", contacts, undefined, db);
  await writePlainDocument("local", "soul_chronicle", chronicle, undefined, db);

  await enableVaultStorage("local", db);
  expect((await loadVaultAccountState("local", db)).disabled).toBe(false);

  const created = await createVault("my-strong-passphrase");
  await session.unlockPassword(created.setup, "my-strong-passphrase");
  await commitSetupAndMigratePlain("local", created.setup, session, db);

  expect(await loadVaultAccountState("local", db)).toEqual({ setup: created.setup, disabled: false });
  expect(await db.plain.get(["local", "cha_contacts"])).toBeUndefined();
  expect(await db.plain.get(["local", "soul_chronicle"])).toBeUndefined();

  const chaEnv = await db.entries.get(["local", "cha_contacts"]);
  const soulEnv = await db.entries.get(["local", "soul_chronicle"]);
  expect(chaEnv).toBeDefined();
  expect(soulEnv).toBeDefined();
  expect(JSON.parse(await session.decrypt("cha_contacts", chaEnv!))).toEqual(contacts);
  expect(JSON.parse(await session.decrypt("soul_chronicle", soulEnv!))).toEqual(chronicle);
});

it("refuses disabling an already-configured vault while locked", async () => {
  const created = await createVault("my-strong-passphrase");
  await session.unlockPassword(created.setup, "my-strong-passphrase");
  await commitSetupAndMigratePlain("local", created.setup, session, db);
  await db.entries.put(await session.encrypt("cha_contacts", JSON.stringify([{ id: "c1", name: "Linh" }])), ["local", "cha_contacts"]);

  session.lock();
  await expect(disableVaultStorage("local", session, db)).rejects.toThrow("Unlock vault before disabling");

  expect(await loadVaultAccountState("local", db)).toEqual({ setup: created.setup, disabled: false });
  expect(await db.entries.get(["local", "cha_contacts"])).toBeDefined();
});

it("decrypts entries back to plain storage when disabling an unlocked vault", async () => {
  const created = await createVault("my-strong-passphrase");
  await session.unlockPassword(created.setup, "my-strong-passphrase");
  await commitSetupAndMigratePlain("local", created.setup, session, db);

  const contacts = [{ id: "c2", name: "An" }];
  const chronicle = { identity: "Explorer", principles: ["Keep promises"] };
  await db.entries.put(await session.encrypt("cha_contacts", JSON.stringify(contacts)), ["local", "cha_contacts"]);
  await db.entries.put(await session.encrypt("soul_chronicle", JSON.stringify(chronicle)), ["local", "soul_chronicle"]);

  await disableVaultStorage("local", session, db);

  expect(await loadVaultAccountState("local", db)).toEqual({ setup: null, disabled: true });
  expect(await db.entries.get(["local", "cha_contacts"])).toBeUndefined();
  expect(await db.entries.get(["local", "soul_chronicle"])).toBeUndefined();
  expect((await readPlainDocument("local", "cha_contacts", [], db)).data).toEqual(contacts);
  expect((await readPlainDocument("local", "soul_chronicle", {}, db)).data).toEqual(chronicle);
});
