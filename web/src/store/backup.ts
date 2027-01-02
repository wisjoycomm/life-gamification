import { MAX_STAT, STAT_KEYS, TEMPO_MODES, type StatKey } from "../core-engine";
import { isActivity } from "../core-engine/activities";
import { focusDurations, focusXp, type Intent } from "../core-engine/intents";
import { PROOF_MULTIPLIER } from "../core-engine/scoring";
import { GARDEN_BIOMES, TREE_SPECIES } from "../ui/focus/garden-pcg";
import { isWeatherChoice } from "../ui/focus/weather";
import { loadVaultAccountState, LOCAL_ACCOUNT, vaultDb, vaultScopes, type PlainVaultEntry } from "../ui/vault/storage";
import type { Scope, VaultEnvelope, VaultSetup } from "../vault";
import { takeTempo, upgradeOutbox, type OutboxRow, type SnapshotRow } from "./db";
import { questIds, type Plan } from "./plan";
import { db } from "./store";

const FOCUS_KEY = "lifeos-focus";
/** Only these browser settings travel with a backup. The language, dev switches and the AI endpoint stay on the device. */
const LOCAL_KEYS = [
  FOCUS_KEY, "lifeos-garden-biome",
];
export const backupMaxBytes = 50 * 1024 * 1024;

export interface Backup {
  app: "lifeos-rpg";
  version: 1;
  exportedAt: string;
  snapshot: SnapshotRow | null;
  outbox: OutboxRow[];
  plan: Plan | null;
  vault: {
    /** Password- and recovery-wrapped keys. Useless without the password or recovery phrase. */
    setup: VaultSetup | null;
    disabled: boolean;
    entries: VaultEnvelope[];
    /** Readable text. Present only when the player turned the vault off. */
    plain: (PlainVaultEntry & { scope: Scope })[];
  };
  local: Record<string, string>;
}
type LocalStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export async function createBackup(local: LocalStore = localStorage, now = new Date()): Promise<Backup> {
  const life = await db.transaction("r", db.snapshot, db.syncOutbox, db.plan, async () => ({
    snapshot: await db.snapshot.get("main") ?? null,
    outbox: await db.syncOutbox.orderBy("seq").toArray(),
    plan: await db.plan.get("main") ?? null,
  }));
  const vault = await vaultDb.transaction("r", vaultDb.setups, vaultDb.entries, vaultDb.plain, vaultDb.prefs, async () => {
    const entries: VaultEnvelope[] = [];
    const plain: Backup["vault"]["plain"] = [];
    for (const scope of vaultScopes) {
      const entry = await vaultDb.entries.get([LOCAL_ACCOUNT, scope]);
      if (entry) entries.push(entry);
      const text = await vaultDb.plain.get([LOCAL_ACCOUNT, scope]);
      if (text) plain.push({ ...text, scope });
    }
    return {
      setup: await vaultDb.setups.get(LOCAL_ACCOUNT) ?? null,
      disabled: (await loadVaultAccountState(LOCAL_ACCOUNT)).disabled,
      entries, plain,
    };
  });
  const settings: Record<string, string> = {};
  for (const key of LOCAL_KEYS) {
    const value = local.getItem(key);
    if (value !== null) settings[key] = value;
  }
  return { app: "lifeos-rpg", version: 1, exportedAt: now.toISOString(), ...life, vault, local: settings };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isDate = (v: unknown) => isText(v) && Number.isFinite(Date.parse(v));
const isDay = (v: unknown) => isText(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isStat = (v: unknown) => STAT_KEYS.some((key) => key === v);
const isTempo = (v: unknown) => TEMPO_MODES.some((mode) => mode === v);
const isFlag = (v: unknown) => typeof v === "boolean";
const optional = (v: unknown, check: (v: unknown) => boolean) => v === undefined || check(v);
const listOf = (v: unknown, check: (v: unknown) => boolean) => Array.isArray(v) && v.every(check);
const mapOf = (v: unknown, check: (v: unknown) => boolean) => isObject(v) && Object.values(v).every(check);

export function isSnapshot(v: unknown): v is SnapshotRow {
  if (!isObject(v) || v.id !== "main" || !isText(v.maintenanceDay) || !listOf(v.seen, isText)) return false;
  const { profile, days } = v;
  if (!isObject(profile) || !isObject(profile.stats)) return false;
  const { stats, comebackPact: pact } = profile;
  return [profile.level, profile.peakLevel, profile.mana].every(isCount)
    && optional(profile.tempoMode, isTempo) && [profile.mysterySeeds, profile.hubTickets].every((count) => optional(count, isCount))
    && (pact === null || isObject(pact) && typeof pact.active === "boolean" && isCount(pact.targetLevel)
      && isNumber(pact.multiplier) && isDate(pact.expiresAt))
    && STAT_KEYS.every((key) => {
      const stat = stats[key];
      return isObject(stat) && isNumber(stat.value) && stat.value >= -1 && stat.value <= MAX_STAT && isCount(stat.xp)
        && isCount(stat.rankCeiling) && stat.rankCeiling <= MAX_STAT && typeof stat.rankLocked === "boolean"
        && isDate(stat.lastActiveAt) && ["active", "warning", "rusty"].includes(stat.rustState as string);
    })
    && listOf(days, (row) => Array.isArray(row) && row.length === 2 && isDay(row[0]) && isObject(row[1])
      && isCount(row[1].credited) && mapOf(row[1].raw, isCount) && mapOf(row[1].micro, isCount)
      && optional(row[1].minutes, isCount) && [row[1].rest, row[1].item, row[1].lapse].every((flag) => optional(flag, isFlag)));
}

function isPlan(v: unknown): v is Plan {
  if (!isObject(v) || v.id !== "main" || !optional(v.tempo, isTempo)) return false;
  const { quests } = v;
  return isObject(quests)
    && questIds.every((id) => {
      const quest = quests[id];
      return isObject(quest) && optional(quest.doneOn, isDay) && optional(quest.scheduledFor, isDay);
    })
    && listOf(v.logs, (log) => isObject(log) && isText(log.day) && isText(log.text))
    && optional(v.cheatDay, isDay) && optional(v.mysteryRevealedDay, isDay) && optional(v.rerollNonce, isCount)
    && optional(v.playerName, isText) && optional(v.focusAxes, (axes) => listOf(axes, isStat))
    && optional(v.dailyCompletions, (days) => mapOf(days, (list) => listOf(list, (item) => isObject(item)
      && isText(item.questId) && isStat(item.statKey) && isNumber(item.xpAwarded) && isText(item.completedAt)
      && optional(item.durationMinutes, isNumber) && optional(item.rubricScore, isNumber))));
}

const isEventId = (v: unknown) => isText(v) && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const intentKinds = [
  "quest_complete", "focus_complete", "soul_step_meta", "rank_up_attempt", "focus_abandon", "tempo_change", "rest_day_activate", "seed_plant",
];
const intentKeys = [
  "clientEventId", "occurredAt", "kind", "statKey", "questId", "sessionId", "proofType", "score", "durationMinutes", "tempoMode", "day",
];

/** The server refuses a whole batch when one intent has the wrong shape, which would block sync for good. */
function isIntent(v: unknown) {
  return isObject(v) && isEventId(v.clientEventId)
    && isDate(v.occurredAt) && new Date(v.occurredAt as string).toISOString() === v.occurredAt
    && intentKinds.includes(v.kind as string) && optional(v.tempoMode, isTempo) && optional(v.day, isDay)
    && optional(v.statKey, isStat) && optional(v.questId, isText) && optional(v.sessionId, isText) && optional(v.score, isCount)
    && optional(v.proofType, (proof) => isText(proof) && Object.hasOwn(PROOF_MULTIPLIER, proof))
    && optional(v.durationMinutes, (minutes) => isCount(minutes) && Object.hasOwn(focusXp, minutes))
    && Object.keys(v).every((key) => intentKeys.includes(key));
}

const isWrapped = (v: unknown): v is Record<string, unknown> => isObject(v) && isText(v.ivB64) && isText(v.ciphertextB64);
const isScope = (v: unknown) => vaultScopes.some((scope) => scope === v);

function isVault(v: unknown) {
  if (!isObject(v) || typeof v.disabled !== "boolean") return false;
  const { setup } = v;
  return (setup === null || isObject(setup) && setup.version === 1 && isText(setup.saltB64)
      && isWrapped(setup.password) && isWrapped(setup.recovery))
    && listOf(v.entries, (e) => isWrapped(e) && e.version === 1 && isScope(e.scope) && isText(e.updatedAt))
    && listOf(v.plain, (e) => isObject(e) && isScope(e.scope) && isObject(e.data) && isText(e.rev));
}

const isBiome = (v: unknown) => GARDEN_BIOMES.some(({ id }) => id === v);
const isPlace = (v: unknown) => isObject(v) && isBiome(v.biome) && isCount(v.land);
const isSight = (v: unknown) => isObject(v) && isPlace(v.place) && isWeatherChoice(v.weather) && v.weather !== "auto" && isNumber(v.at) && typeof v.wild === "boolean";

function isTree(v: unknown) {
  return isObject(v) && isNumber(v.seed) && TREE_SPECIES.some(({ id }) => id === v.species)
    && isNumber(v.grownMinutes) && isNumber(v.targetMinutes) && optional(v.withers, isCount) && optional(v.id, isText) && optional(v.owner, isText) && optional(v.given, (given) => given === true)
    && optional(v.healed, isCount) && optional(v.stood, isNumber)
    && optional(v.sessions, (list) => listOf(list, (item) => isObject(item) && isNumber(item.at) && isNumber(item.minutes) && isText(item.note) && optional(item.sight, isSight)));
}

/** The Focus store loads this text without checks, so a bad value would break the Focus screen on every visit. */
function isFocusText(text: unknown) {
  if (!isText(text)) return false;
  try {
    const saved: unknown = JSON.parse(text);
    if (!isObject(saved) || !isObject(saved.state)) return false;
    const { duration, target, activity, session, history, forest, activeTree, justMatured, received, dead, waiting, justDied, home, bought, kept, spent, place } = saved.state;
    return focusDurations.includes(duration as number) && STAT_KEYS.includes(target as StatKey) && optional(activity, isActivity)
      && (session === null || isObject(session) && optional(session.id, isEventId) && optional(session.held, isNumber)
        && optional(session.dry, (dry) => isObject(dry) && isNumber(dry.wilt) && isNumber(dry.remaining)) && (session.status === "ready" && optional(session.endedAt, isNumber)
        || session.status === "running" && isNumber(session.endsAt)
        || session.status === "paused" && isNumber(session.remaining) && optional(session.pausedAt, isNumber)))
      && listOf(history, (item) => isObject(item) && (item.status === "withered" || item.status === "grown" && isText(item.note)))
      && optional(forest, (trees) => listOf(trees, isTree)) && optional(activeTree, isTree) && optional(waiting, (trees) => listOf(trees, isTree))
      && [justMatured, justDied].every((last) => optional(last, (tree) => tree === null || isTree(tree))) && [dead, received].every((list) => optional(list, (trees) => listOf(trees, isTree)))
      && [home, spent].every((count) => optional(count, isCount)) && optional(bought, (places) => listOf(places, isPlace))
      && optional(kept, (kinds) => listOf(kinds, isBiome)) && optional(place, (now) => now === null || isPlace(now));
  } catch { return false; }
}

/** Checks the whole file before anything is written. Throws when it is not a usable backup. */
export function parseBackup(text: string): Backup {
  const v: unknown = JSON.parse(text);
  if (!isObject(v) || v.app !== "lifeos-rpg" || v.version !== 1 || !isDate(v.exportedAt)
    || !(v.snapshot === null || isSnapshot(v.snapshot)) || !(v.plan === null || isPlan(v.plan))
    || !listOf(v.outbox, (row) => isObject(row) && isText(row.clientEventId)
      && (isObject(row.action) || isIntent(row.intent) && (row.intent as Intent).clientEventId === row.clientEventId))
    || !isVault(v.vault) || !mapOf(v.local, isText)
    || !optional((v.local as Record<string, unknown>)[FOCUS_KEY], isFocusText)) {
    throw new Error("Not a LifeOS backup");
  }
  const backup = v as unknown as Backup;
  const outbox = upgradeOutbox(backup.outbox, backup.plan).filter(({ intent }) => isIntent(intent));
  const tempo = backup.plan ? takeTempo(backup.plan) : [];
  return { ...backup, outbox: backup.snapshot ? [...outbox, ...tempo] : outbox };
}

async function writeBackup(backup: Backup, local: LocalStore) {
  await db.transaction("rw", db.snapshot, db.syncOutbox, db.plan, db.sync, async () => {
    // The restored character may differ from the account's, so signing in again has to compare them.
    await Promise.all([db.snapshot.clear(), db.syncOutbox.clear(), db.plan.clear(), db.sync.clear()]);
    if (backup.snapshot) await db.snapshot.put(backup.snapshot);
    if (backup.plan) await db.plan.put(backup.plan);
    await db.syncOutbox.bulkAdd(backup.outbox);
  });
  const { setup, disabled, entries, plain } = backup.vault;
  await vaultDb.transaction("rw", vaultDb.setups, vaultDb.entries, vaultDb.plain, vaultDb.prefs, async () => {
    await Promise.all([vaultDb.setups.clear(), vaultDb.entries.clear(), vaultDb.plain.clear(), vaultDb.prefs.clear()]);
    if (setup) await vaultDb.setups.put(setup, LOCAL_ACCOUNT);
    for (const entry of entries) await vaultDb.entries.put(entry, [LOCAL_ACCOUNT, entry.scope]);
    for (const { scope, data, rev } of plain) await vaultDb.plain.put({ data, rev }, [LOCAL_ACCOUNT, scope]);
    // Older files say "on" for whoever had never made a password.
    await vaultDb.prefs.put({ disabled: disabled || !setup }, LOCAL_ACCOUNT);
  });
  for (const key of LOCAL_KEYS) {
    const value = backup.local[key];
    if (value === undefined) local.removeItem(key);
    else local.setItem(key, value);
  }
}

/** What the Focus store has saved. Undefined: this browser has no garden. */
export const focusText = (backup: Backup) => backup.local[FOCUS_KEY];

/** Puts back only what is kept in the browser settings, which is the garden. */
export function restoreGarden(backup: Backup, local: LocalStore) {
  for (const key of LOCAL_KEYS) if (backup.local[key] !== undefined) local.setItem(key, backup.local[key]);
}

/** Replaces all data on this device. On failure the previous data is put back. Reload the page afterwards. */
export async function restoreBackup(backup: Backup, local: LocalStore = localStorage): Promise<void> {
  const previous = await createBackup(local);
  const link = await db.sync.get("main");
  try {
    await writeBackup(backup, local);
  } catch (error) {
    await writeBackup(previous, local);
    if (link) await db.sync.put(link);
    throw error;
  }
}
