import { settle, STAT_KEYS, type EngineState, type Profile } from "../core-engine";
import { replay } from "../core-engine/intents";
import type { SyncRow } from "./db";
import { removeReminder } from "./reminder";
import { db, useStore } from "./store";
import { api, ApiError, readState, reloadOtherTabs, sync, updateLink, useSync, type ServerState } from "./syncWorker";

export type SignInError = "credentials" | "taken" | "invalid" | "limited" | "insecure" | "unavailable" | "storage";
/** This device and the account both have progress, so the player decides. */
export interface Choice {
  account: SyncRow["account"];
  /** Set when this device's character belongs to another account. It can then only be replaced. */
  owner?: string;
  local: EngineState;
  server: ServerState;
  /** The account with this device's waiting actions on top. */
  merged: EngineState;
  waiting: number;
}

/** True when `a` has something that `b` does not. */
function ahead(a: Profile, b: Profile) {
  const counts = ["level", "peakLevel", "mana", "mysterySeeds", "hubTickets"] as const;
  return counts.some((key) => a[key] > b[key]) || STAT_KEYS.some((key) => {
    const mine = a.stats[key], other = b.stats[key];
    return mine.rankCeiling > other.rankCeiling || mine.value > other.value || (mine.value === other.value && mine.xp > other.xp);
  });
}

function reasonOf(error: unknown, signingIn: boolean): SignInError {
  const status = error instanceof ApiError ? error.status : 0;
  // Browsers drop our Secure cookie on plain http, so the first request after a sign-in is refused.
  if (status === 403 || (status === 401 && !signingIn)) return "insecure";
  return ({ 400: "invalid", 401: "credentials", 409: "taken", 429: "limited" } as const)[status] ?? "unavailable";
}

async function connect(account: SyncRow["account"], server: ServerState, keepWaiting: boolean): Promise<{ error?: SignInError }> {
  const { fresh, pending, rebase } = useStore.getState();
  const known = useSync.getState().link;
  const link: SyncRow = { id: "main", rejected: [], ...(known?.account.id === account.id && known), account, signedIn: true, premium: server.premium };
  try {
    // One write: dropped actions that stayed on disk next to the new link would be sent to this account later.
    await db.transaction("rw", db.sync, db.syncOutbox, async () => {
      await db.sync.put(link);
      if (!keepWaiting) await db.syncOutbox.clear();
    });
  } catch {
    return { error: "storage" };
  }
  useSync.setState({ link, problem: null });
  // A new account on a device without a character: onboarding makes the character first.
  // If this write fails, the next start fetches the character again.
  if (!fresh || server.revision > 0) await rebase(server.base, keepWaiting ? undefined : new Set(pending)).catch(() => {});
  reloadOtherTabs();
  void sync(true);
  return {};
}

/** Signs in and connects this device. Returns a reason when it failed, or the choice the player has to make first. */
export async function signIn(mode: "login" | "register", email: string, password: string): Promise<{ error?: SignInError; choice?: Choice }> {
  let account: SyncRow["account"], server: ServerState, signingIn = true;
  try {
    const { id } = await api(`auth/${mode}`, { email, password }) as { id: string };
    account = { id, email: email.trim().toLowerCase() };
    signingIn = false;
    server = readState(await api("state"));
  } catch (error) {
    return { error: reasonOf(error, signingIn) };
  }
  const { engine, fresh, pending } = useStore.getState();
  const owner = useSync.getState().link?.account;
  if (engine && !fresh && owner?.id !== account.id) {
    const merged = settle(replay(server.base, pending), new Date().toISOString());
    const keepsAll = !ahead(engine.profile, merged.profile) && (server.revision === 0 || pending.length === 0);
    if (owner || !keepsAll) {
      return { choice: { account, owner: owner?.email, local: engine, server, merged, waiting: pending.length } };
    }
  }
  return connect(account, server, true);
}

/** "merge" sends this device's actions to the account, "replace" drops them, "cancel" signs out again. */
export async function resolveChoice(choice: Choice, answer: "merge" | "replace" | "cancel"): Promise<{ error?: SignInError }> {
  if (answer !== "cancel") return connect(choice.account, choice.server, answer === "merge");
  await api("auth/logout", {}).catch(() => {}); // Without a link nothing uses the session, so a failure does no harm.
  return {};
}

/** Ends the session. The character and waiting actions stay on this device. False when the server did not answer. */
export async function signOut(): Promise<boolean> {
  try {
    await api("auth/logout", {});
  } catch {
    return false;
  }
  await updateLink({ signedIn: false });
  await removeReminder().catch(() => {}); // An ended session keeps it: whoever stays away for long needs it most.
  return true;
}
