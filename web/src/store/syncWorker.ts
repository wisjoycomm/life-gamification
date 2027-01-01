import { create } from "zustand";
import type { EngineState } from "../core-engine";
import type { Intent } from "../core-engine/intents";
import type { Lang } from "../core-engine/text";
import { isSnapshot } from "./backup";
import { fromRow, type SnapshotRow, type SyncRow } from "./db";
import { db, useStore } from "./store";

interface SyncState {
  /** The account this device belongs to. Null: it never signed in, so nothing is ever sent. */
  link: SyncRow | null;
  busy: boolean;
  /** Why the last attempt failed. Both are tried again; "refused" means the server got our request and could not accept it. */
  problem: "offline" | "refused" | null;
}
export const useSync = create<SyncState>(() => ({ link: null, busy: false, problem: null }));

export async function updateLink(change: Partial<SyncRow>) {
  const { link: previous } = useSync.getState();
  if (!previous) return;
  const link = { ...previous, ...change };
  useSync.setState({ link });
  await db.sync.put(link).catch(() => {}); // Memory is right; the next change saves the row again.
}

/** Cuts this tab off from its account, so a late answer cannot overwrite a restored character. Returns the way back. */
export function pauseSync() {
  const { link } = useSync.getState();
  useSync.setState({ link: null });
  return () => {
    useSync.setState({ link });
    void sync(); // The answer that was cut off counted as a failure, and no retry runs without a link.
  };
}

let tabs: BroadcastChannel | undefined;
/** Call after replacing the character: other open tabs still hold the old one, and their next save would bring it back. */
export const reloadOtherTabs = () => tabs?.postMessage("replaced");

/** A refusal by the server, or status 0 when no usable answer came back. */
export class ApiError extends Error {
  constructor(readonly status: number) { super(`API ${status}`); }
}

/** GET without a body, POST with one. The session is an httpOnly cookie, so no token is ever read or stored here. */
export async function api(path: string, body?: unknown): Promise<unknown> {
  try {
    const response = await fetch(`/api/v1/${path}`, {
      credentials: "include", cache: "no-store", signal: AbortSignal.timeout(30_000),
      ...(body !== undefined && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
    const text = await response.text(); // Also for an error: an unread answer keeps its connection busy.
    if (!response.ok) throw new ApiError(response.status);
    return text ? JSON.parse(text) : null;
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(0);
  }
}

/** Revision 0: nothing was ever saved for this account. */
export interface ServerState { base: EngineState; revision: number; /** Only the reply to `state` tells it. */ premium: boolean }

/** Reads the character out of a reply. A captive portal can answer 200 with anything, so the shape is checked. */
export function readState(reply: unknown): ServerState {
  const { profile, days, premium } = (reply ?? {}) as {
    premium?: unknown;
    profile?: SnapshotRow["profile"] & { revision?: number; maintenanceDay?: string }; days?: Record<string, unknown>;
  };
  const { stats, level, peakLevel, mana, mysterySeeds, hubTickets, tempoMode, comebackPact, maintenanceDay = "", revision = -1 } = profile ?? {};
  const row: unknown = {
    id: "main", profile: { stats, level, peakLevel, mana, mysterySeeds, hubTickets, tempoMode, comebackPact },
    days: Object.entries(days ?? {}), seen: [], maintenanceDay,
  };
  if (!isSnapshot(row) || revision < 0) throw new ApiError(0);
  return { base: fromRow(row), revision, premium: premium === true };
}

function readRejections(reply: unknown, batch: readonly Intent[]): SyncRow["rejected"] {
  const { results } = reply as { results?: { clientEventId?: string; status?: string; reason?: string }[] };
  const answered = Array.isArray(results) && results.length === batch.length && results.every((result, n) =>
    result?.clientEventId === batch[n].clientEventId && (result.status === "confirmed" || result.status === "rejected"));
  if (!answered) throw new ApiError(0);
  return batch.flatMap((intent, n) => results[n].status === "rejected" ? [{ intent, reason: String(results[n].reason) }] : []);
}

/** For "no_effect": the server has it already, for example from another device, or let the player off. Nothing is lost. */
const isFine = (intent: Intent, { days }: EngineState) => intent.kind === "tempo_change" || intent.kind === "focus_abandon"
  || (intent.kind === "rest_day_activate" && days.get(intent.day)?.rest === true);

const batchSize = 64; // The server's limit for one request.
/** The server's last known state, without our pending actions. */
let base: EngineState | null = null;
let stale = true, running = false, again = false;

async function exchange() {
  const id = useSync.getState().link?.account.id;
  // The player can switch accounts or restore a backup while a request runs. Its answer must not touch the new character.
  const isCurrent = () => useSync.getState().link?.account.id === id;
  const request = async (path: string, body?: unknown) => {
    const reply = await api(path, body);
    if (!isCurrent()) throw new ApiError(0);
    return reply;
  };
  if (stale || !base) {
    const server = readState(await request("state"));
    await updateLink({ premium: server.premium });
    // A new account on a device without a character: onboarding makes the character first.
    if (server.revision === 0 && useStore.getState().fresh) return;
    base = server.base;
    stale = false;
    await useStore.getState().rebase(base).catch(() => {});
  }
  const settled = new Set<Intent>();
  const rejected: SyncRow["rejected"] = [];
  try {
    for (;;) {
      const batch = useStore.getState().pending.filter((intent) => !settled.has(intent)).slice(0, batchSize);
      if (batch.length === 0) break;
      const reply = await request("actions", batch);
      const next = readState(reply).base;
      rejected.unshift(...readRejections(reply, batch).filter(({ intent, reason }) => reason !== "no_effect" || !isFine(intent, next)).reverse());
      base = { ...next, days: new Map([...base.days, ...next.days]) }; // The reply holds only the days it touched.
      for (const intent of batch) settled.add(intent);
    }
  } finally {
    // Once, after the last batch: each rebase replays everything that still waits. If the disk write fails,
    // the rows are sent again after a reload and the server answers the same.
    if (settled.size > 0 && isCurrent()) await useStore.getState().rebase(base, settled).catch(() => {});
    if (rejected.length > 0 && isCurrent()) {
      const known = useSync.getState().link?.rejected ?? [];
      const isNew = new Set(rejected.map(({ intent }) => intent.clientEventId));
      await updateLink({ rejected: [...rejected, ...known.filter(({ intent }) => !isNew.has(intent.clientEventId))].slice(0, 50) });
    }
  }
}

const syncText = {
  en: { local: "Local ready", signedOut: "Signed out", refused: "Sync problem", offline: "Offline", on: "Sync on", notAccepted: "not accepted", waiting: "waiting" },
  vi: { local: "Lưu trên máy này", signedOut: "Đã đăng xuất", refused: "Lỗi đồng bộ", offline: "Mất kết nối", on: "Đã bật đồng bộ", notAccepted: "mục bị từ chối", waiting: "mục đang chờ" },
};

/** One short line for the shell and the Status screen. */
export function syncLabel({ link, problem }: Pick<SyncState, "link" | "problem">, waiting: number, lang: Lang) {
  const t = syncText[lang];
  if (!link) return t.local;
  const refused = link.rejected.length > 0 ? ` \u00b7 ${link.rejected.length} ${t.notAccepted}` : "";
  const tail = `${waiting > 0 ? ` \u00b7 ${waiting} ${t.waiting}` : ""}${refused}`;
  if (!link.signedIn) return `${t.signedOut}${tail}`;
  return problem ? `${t[problem]}${tail}` : `${t.on}${refused}`;
}

/** Sends waiting actions in order and takes over the server's answer. `refresh` also fetches what other devices did. */
export async function sync(refresh = false): Promise<void> {
  if (refresh) stale = true;
  again = true;
  if (running || !useSync.getState().link?.signedIn) return;
  running = true;
  useSync.setState({ busy: true });
  while (again && useSync.getState().link?.signedIn) {
    again = false;
    try {
      await exchange();
      useSync.setState({ problem: null });
      await updateLink({ lastSyncAt: new Date().toISOString() });
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 400;
      useSync.setState({ problem: status === 401 ? null : status === 400 || status === 403 ? "refused" : "offline" });
      // A new sign-in may have asked for another round while the old session's request failed.
      if (status === 401 && !again) await updateLink({ signedIn: false });
    }
  }
  running = false;
  useSync.setState({ busy: false });
}

/**
 * Call after the store has loaded. Syncs now, after each action, and when the tab is shown again or back online.
 * After a failure it tries again, first soon and then ever later, up to once a minute. Returns a stop function.
 */
export function startSyncWorker(firstRetryMs = 2_000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined, wait = 0;
  const stopRetrying = useSync.subscribe(({ busy, problem }, before) => {
    if (busy === before.busy) return;
    clearTimeout(timer);
    if (busy) return;
    wait = problem ? Math.min(60_000, wait * 2 || firstRetryMs) : 0;
    if (problem) timer = setTimeout(() => void sync(), wait);
  });
  const refresh = () => {
    if (document.visibilityState !== "visible") return;
    wait = 0; // The first request often fails when a phone wakes up or has just found a network.
    void sync(true);
  };
  const stopWatching = useStore.subscribe((now, before) => { if (now.pending.length > before.pending.length) void sync(); });
  addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  tabs = new BroadcastChannel("lifeos");
  tabs.onmessage = () => location.reload();
  void db.sync.get("main").then((link) => {
    if (link && !useSync.getState().link) useSync.setState({ link });
    return sync(true);
  }).catch(() => {});
  return () => {
    clearTimeout(timer);
    stopRetrying();
    stopWatching();
    removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", refresh);
    tabs?.close();
    tabs = undefined; // Posting to a closed channel throws.
  };
}
