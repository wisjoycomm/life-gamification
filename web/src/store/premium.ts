import { devEdition } from "../config/cheats";
import type { SyncRow } from "./db";
import { useSync } from "./syncWorker";

/**
 * The game has two editions. In Free everything comes by chance: plain trees of the five species and the weather. Premium
 * chooses the species, the weather and the sounds, grows rare trees and trees in colors of its own, and has two more kinds
 * of places. It belongs to the account: only the server says who has it (`server premium <email> on`), and the last answer
 * counts while the device is offline. This check is the only one; screens ask `usePremium`.
 */
export const hasPremium = (link: SyncRow | null) => Boolean(link?.signedIn && link.premium);

export const isPremium = () => devEdition() ?? hasPremium(useSync.getState().link);
