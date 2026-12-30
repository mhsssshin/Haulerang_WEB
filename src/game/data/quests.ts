// UPU benchmark 2 (2026-12-30): the big goal bar on the run summary. One goal at a time, in order; each pays once.
// A goal is "fly this far in one throw" (caught or not). Numbers: BALANCE §7u.
export interface QuestDef { distanceM: number; coins: number }

export const QUESTS: readonly QuestDef[] = [
  { distanceM: 200, coins: 350 },
  { distanceM: 500, coins: 600 },
  { distanceM: 1000, coins: 1200 },
];
