import { useLang } from "../config/language";
import { createRemote } from "./remote";
import { api, ApiError, sync } from "./syncWorker";

/** The player's week on Steam (server/internal/api/steam.go). */
export interface Steam {
  /** False: this server has no key for Steam. */
  available: boolean;
  /** `hidden`: the player's privacy settings on Steam hide the playtime. */
  account: { name: string; hidden: boolean } | null;
  /** When the count began, which is Monday or the moment of linking. Null while Steam shows nothing. */
  since: string | null;
  /** When Steam last told how things stand. */
  looked: string | null;
  now: string;
  ends: string;
  minutes: number;
  games: { name: string; minutes: number }[];
  /** Hours for this week, and for each week from next Monday on. 0 is no limit. */
  limit: number;
  next: number;
  /** The week before, when it had a limit. */
  last: { minutes: number; limit: number; kept: boolean; paid: boolean } | null;
  achievements: { game: string; name: string; at: string }[];
  /** WIS for a week within the limit. */
  xp: number;
}

/** The limits to choose from. The server takes any whole number of hours up to 40. */
export const steamLimits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 25, 30, 40];

function readSteam(reply: unknown): Steam {
  const { available, account, since = null, looked = null, now = "", ends = "", minutes = 0, games = [], limit = 0, next = 0, last = null, achievements = [], xp = 0 } = (reply ?? {}) as Partial<Steam>;
  if (typeof available !== "boolean" || account === undefined || Number.isNaN(Date.parse(now) + Date.parse(ends))) throw new ApiError(0);
  return { available, account, since, looked, now, ends, minutes, games, limit, next, last, achievements, xp };
}

const { use, ask, forget } = createRemote((op) => `steam${op}?lang=${useLang.getState()}`, readSteam);
export const useSteamStore = use;
export const loadSteam = () => void ask();
export const setSteamLimit = (hours: number) => ask("/limit", { hours });
export const unlinkSteam = () => ask("/unlink", {});
export async function collectSteam() {
  const paid = await ask("/collect", {});
  if (paid) void sync(true); // The XP is in the character now.
  return paid;
}

/** Leaves the app for Steam's own sign-in page, which sends the player back to the Hub. */
export async function linkSteam() {
  const { url } = await api("steam/connect", {}) as { url?: string };
  if (!url || !/^https?:/.test(url)) throw new ApiError(0);
  location.assign(url);
}

/** Call while the card is on screen and the player is signed in. Returns a stop function. */
export function watchSteam() {
  const stop = useLang.subscribe(loadSteam); // Steam knows the names of achievements in both languages.
  loadSteam();
  return () => {
    stop();
    forget();
  };
}
