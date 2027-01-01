export type Completion = { clientEventId: string; occurredAt: string };
export type Dream = { id: string; title: string; steps: string[]; memory?: Completion & { text: string; rankPassed?: boolean } };
export type Goal = {
  id: string;
  title: string;
  progress: number;
  outcome?: string;
  obstacle?: string;
  ifThenPlan?: string;
};
export type SoulCheckInRecord = { day: string; alignmentPct: number; reflection: string; xpAwarded: number };
/** What SOUL keeps in the vault, as `soul_chronicle`. */
export type Chronicle = {
  identity: string;
  avatar: string;
  values?: string[];
  antiVision?: string;
  principles: string[];
  goals: Goal[];
  dreams: Dream[];
  checkIns?: SoulCheckInRecord[];
};

export const blankChronicle: Chronicle = { identity: "", avatar: "", values: [], principles: [], goals: [], dreams: [], checkIns: [] };
