import { deriveCombatStats, type Profile, type StatKey, STAT_KEYS } from "../core-engine";

export type ThemeId = string;
export type StatBlock8 = Record<StatKey, number>;

export interface GameHostSnapshot {
  playerLevel: number;
  stats: StatBlock8;
  combatStats: { hp: number; physAtk: number; magicAtk: number; critPct: number; evasionPct: number; resist: number; auraPct: number };
  mana: number;
  shards: number;
  themeId: ThemeId;
  runToken: string;
}

export interface GameRunResult {
  runToken: string;
  gameId: string;
  outcome: "win" | "loss" | "abort";
  score: number;
  durationMs: number;
  bossDamageDealt?: number;
  statChecksPassed?: StatKey[];
}

/** Read-only snapshot for a game. Only plain numbers/strings: no auth, vault or PII. */
export function buildSnapshot(
  profile: Profile,
  extra: { shards: number; themeId: ThemeId; runToken: string },
): GameHostSnapshot {
  const stats = {} as StatBlock8;
  for (const k of STAT_KEYS) stats[k] = profile.stats[k].value;
  return { playerLevel: profile.level, stats, combatStats: deriveCombatStats(profile.stats), mana: profile.mana, ...extra };
}

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Returns a clean GameRunResult or null. Input comes from the untrusted iframe. */
export function parseRunResult(v: unknown, runToken: string): GameRunResult | null {
  const r = v as Record<string, unknown> | null;
  if (!r || typeof r !== "object") return null;
  if (r.runToken !== runToken || typeof r.gameId !== "string" || !r.gameId) return null;
  if (r.outcome !== "win" && r.outcome !== "loss" && r.outcome !== "abort") return null;
  if (!num(r.score) || !num(r.durationMs)) return null;
  if (r.bossDamageDealt !== undefined && !num(r.bossDamageDealt)) return null;
  const checks = r.statChecksPassed;
  if (checks !== undefined && !(Array.isArray(checks) && checks.every((c) => STAT_KEYS.includes(c as StatKey)))) return null;
  return {
    runToken, gameId: r.gameId, outcome: r.outcome, score: r.score as number, durationMs: r.durationMs as number,
    ...(r.bossDamageDealt !== undefined && { bossDamageDealt: r.bossDamageDealt as number }),
    ...(checks !== undefined && { statChecksPassed: checks as StatKey[] }),
  };
}

export interface FrameLike { contentWindow: { postMessage(msg: unknown, target: string): void } | null }
type Msg = { origin: string; source: unknown; data: unknown };
export interface MessageTarget {
  addEventListener(t: "message", fn: (e: Msg) => void): void;
  removeEventListener(t: "message", fn: (e: Msg) => void): void;
}

/** Iframe sandbox attr. No allow-same-origin: game gets an opaque origin, no cookies/storage. */
export const IFRAME_SANDBOX = "allow-scripts";

/**
 * Host side of the iframe bridge. Game sends {type:"ready"}, host replies {type:"init", snapshot};
 * game sends {type:"result", result}, validated against runToken and delivered once.
 * A sandboxed frame's origin is "null", so trust = event.source is the frame window AND origin matches.
 * Reply target is "*" (an opaque origin cannot be named); the snapshot holds no secrets.
 */
export function createHostBridge(o: {
  frame: FrameLike;
  target: MessageTarget;
  snapshot: GameHostSnapshot;
  onResult: (r: GameRunResult) => void;
  allowedOrigins?: string[];
}): () => void {
  const origins = o.allowedOrigins ?? ["null"];
  let done = false;
  const handler = (e: Msg) => {
    const win = o.frame.contentWindow;
    if (!win || e.source !== win || !origins.includes(e.origin)) return;
    const d = e.data as { type?: unknown; result?: unknown } | null;
    if (!d || typeof d !== "object") return;
    if (d.type === "ready") win.postMessage({ type: "init", snapshot: o.snapshot }, "*");
    else if (d.type === "result" && !done) {
      const r = parseRunResult(d.result, o.snapshot.runToken);
      if (!r) return;
      done = true;
      o.onResult(r);
    }
  };
  o.target.addEventListener("message", handler);
  return () => o.target.removeEventListener("message", handler);
}

/** Server runToken flow. Server is authoritative; the client only relays. */
export async function startRun(gameId: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl("/api/v1/hub/runs/start", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameId }),
  });
  if (!res.ok) throw new Error(`runs/start ${res.status}`);
  const { runToken } = (await res.json()) as { runToken?: unknown };
  if (typeof runToken !== "string" || !runToken) throw new Error("runs/start: no runToken");
  return runToken;
}

export async function completeRun(result: GameRunResult, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const res = await fetchImpl("/api/v1/hub/runs/complete", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(result),
  });
  if (!res.ok) throw new Error(`runs/complete ${res.status}`);
  return res.json();
}
