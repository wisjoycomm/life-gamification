import type { CombatStats } from "../core-engine";
import { usePartyStore, type Boss, type Party } from "./party";
import { createRemote } from "./remote";
import { ApiError, sync, useSync } from "./syncWorker";

export type RaidMove = "strike" | "spell" | "guard" | "ultimate";
/** What the wyrm does in a round. The player sees it before choosing a move. */
export type Stance = "claw" | "breath" | "scales" | "ward" | "open";
export interface Exchange { move: RaidMove; critical: boolean; damage: number; stance: Stance; dodged: boolean; taken: number }
export interface RaidFight {
  /** Of the wyrm. */
  level: number;
  /** Of the player, as they were at the start. */
  combat: CombatStats;
  /** How many others had hit the wyrm by then. */
  friends: number;
  round: number;
  hp: number;
  gauge: number;
  damage: number;
  next?: Stance;
  last?: Exchange;
  result?: "won" | "fell" | "over";
}
export interface Raid {
  /** Null without a party. */
  boss: Boss | null;
  /** The next Monday, as the server writes it and on this device's clock. */
  ends: string;
  endsAt: number;
  fightsLeft: number;
  /** The player's last one this week, running or over. */
  fight: RaidFight | null;
  /** The reward of a win waits. */
  chest: boolean;
}

/** Numbers of server/internal/raid/raid.go, for the hints on screen. The server alone decides what a round does. */
export const raidRounds = 8;
export const fullGauge = 100;
export const raidWeek = 7 * 86_400_000;

/** About how hard a move hits against what the wyrm does next, without a critical hit. */
export function expectedHit({ combat, friends, next }: RaidFight, move: RaidMove): number {
  const { physAtk, magicAtk, auraPct } = combat;
  const power = {
    strike: next === "scales" ? physAtk / 2 : physAtk, spell: next === "ward" ? magicAtk / 2 : magicAtk,
    guard: 0, ultimate: 3 * Math.max(physAtk, magicAtk),
  }[move];
  return Math.round(power * (next === "open" ? 1.5 : 1) * (1 + (auraPct * friends) / 100));
}
/** About how much health the wyrm's next move costs. */
export function expectedLoss({ level, combat, next }: RaidFight): number {
  const power = 20 + 12 * level;
  return Math.round(next === "claw" ? power : next === "breath" ? power * (1 - combat.resist / 100) : 0);
}

/** The wyrm's health right now: friends' hits reach the party first, the player's own hits the raid. */
export function bossNow({ boss, ends }: Raid, party: Party | null | undefined): Boss | null {
  const live = party?.boss;
  return boss && live?.ends === ends ? { ...boss, hp: Math.min(boss.hp, live.hp) } : boss;
}

function readRaid(reply: unknown): Raid {
  const { boss, fight, fightsLeft, chest, ends = "", now = "" } = (reply ?? {}) as Partial<Omit<Raid, "endsAt">> & { now?: string };
  const endsAt = Date.now() + Date.parse(ends) - Date.parse(now); // Two clocks differ.
  if (boss === undefined || fight === undefined || typeof fightsLeft !== "number" || typeof chest !== "boolean" || Number.isNaN(endsAt)) throw new ApiError(0);
  return { boss, fight, fightsLeft, chest, ends, endsAt };
}

let nextWeek: ReturnType<typeof setTimeout> | undefined;
const { use, ask, forget } = createRemote((op) => `hub/raid${op}`, readRaid, ({ endsAt }) => {
  clearTimeout(nextWeek);
  nextWeek = setTimeout(loadRaid, Math.max(1_000, endsAt - Date.now()));
});
export const useRaidStore = use;
export const loadRaid = () => void ask();
/** Goes on with a fight that still runs. */
export const startFight = () => ask("/start", {});
/** The server plays no round twice, so after a lost answer the player can simply choose again. */
export const playRound = (move: RaidMove) => ask("/turn", { move, round: use.getState().data?.fight?.round });
export async function openChest() {
  const opened = await ask("/claim", {});
  if (opened) void sync(true); // The items are in the character now.
  return opened;
}

/** Call while the raid is on screen and the player is signed in. Returns a stop function. */
export function watchRaid(): () => void {
  const stopParty = usePartyStore.subscribe(({ party }, { party: before }) => {
    if (party?.code !== before?.code || (party?.boss?.hp === 0 && before?.boss?.hp !== 0)) loadRaid();
  });
  // An action can bring a new fight.
  const stopSync = useSync.subscribe(({ link }, { link: before }) => { if (link?.lastSyncAt !== before?.lastSyncAt) loadRaid(); });
  loadRaid();
  return () => {
    stopParty();
    stopSync();
    clearTimeout(nextWeek);
    forget();
  };
}
