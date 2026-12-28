// E28: mid-game run events. One at a time, for the first few throws after it is armed; the numbers are deliberately
// small so the economy stays where BALANCE §7 tuned it.
export type RunEventId = 'gold' | 'wind' | 'chain';
/** the order they come round in */
export const EVENT_IDS: readonly RunEventId[] = ['gold', 'wind', 'chain'];

export const EVENT = {
  /** a new run arms one when runsTotal % everyRuns === everyRuns − 1 … */
  everyRuns: 3,
  /** … or any READY once this much of the session has passed with no event yet (ticks at 60/s) */
  afterTicks: 150 * 60,
  /** never two events closer than this many runs */
  minRunGap: 2,
  /** none before this many lifetime throws (the coach) */
  minThrows: 5,
  /** throws one event lasts */
  throws: 3,
  /** gold rush: a line of golden apples or pears per chunk (chance), worth coinMul, lighter than plain fruit */
  gold: { chance: 0.5, count: 3, gapPx: 56, coinMul: 2, massMul: 0.5 },
  /** wind fever: an updraft ring in the fruit band (chance) with a short star line above it */
  wind: { chance: 0.4, ringAt: 0.7, stars: 2, gapPx: 70 },
  /** chain: the streak multiplier counts one step higher; catching every event throw pays a share of the next upgrade */
  chain: { streakAdd: 1, bonusFraction: 0.15, minCoins: 10, maxedCoins: 40 },
} as const;
