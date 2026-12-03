import type { StatKey } from "../../core-engine";

export const gameId = "ink-dungeon";
export const entryMana = 1; // Current server contract; the design's 30 Mana price is not live.
export const minimumRunMs = 60_000;

export const rooms = [
  ["STR", "The Iron Gate", "Lift the portcullis before it seals the passage.", 10],
  ["END", "The Flooded Hall", "Wade through the rising ink without losing your footing.", 11],
  ["DEX", "The Paper Blades", "Slip between the blades as they fold shut.", 11],
  ["INT", "The Painted Lock", "Read the cipher written in the shifting margins.", 12],
  ["WIS", "The False Door", "Listen for a draft behind the real exit.", 12],
  ["PROF", "The Broken Press", "Repair the mechanism with the tools at hand.", 13],
  ["CHA", "The Silent Scribe", "Persuade the scribe to finish the map.", 13],
  ["SOUL", "The Ink Heart", "Name the promise that brought you this far.", 14],
] as const satisfies readonly (readonly [StatKey, string, string, number])[];

export function resolveCheck(stat: number, difficulty: number, random = Math.random) {
  const roll = 1 + Math.floor(random() * 20);
  const modifier = Math.floor(stat);
  return { roll, modifier, passed: roll === 20 || (roll !== 1 && roll + modifier >= difficulty) };
}
