// Economy constants (BALANCE §5, DATA_SCHEMAS EconomyDef). The flight model uses tailwind.v0Mul; the rest is T11+.
import type { EconomyDef } from './types';

export const ECONOMY: EconomyDef = {
  coinPerM: 0.4, pbPerM: 0.2, mistyMul: 0.25,
  catchMul: { perfect: 1.17, good: 1.0 },
  clutch: { spinBelow: 0.25, mul: 1.25 },
  streak: { step: 0.08, cap: 2.0 },
  firstCatchMin: 40, // ≥ the cheapest upgrade (arm Lv1 = 36): throw → upgrade → farther inside the first minute (IMPROVEMENTS A1)
  tailwind: { v0Mul: 1.25, throws: 3, priceFraction: 0.35, priceMin: 120 },
  fetch: { recoverFraction: 2.0, minDroppedAbs: 60, minDroppedFraction: 0.25, priceFraction: 0.6, priceMin: 80, cooldownSec: 300 },
  doubleRun: { minRunBank: 100, skipRuns: 2 },
  basket: { fraction: 0.6, perStreakDay: 0.1, maxStreakDays: 6 },
  midgame: { minSessionSec: 180, minRunsFirstSession: 3 },
};

/** offlineProgress (meta/Offline): away ≥ minMs earns coins, linear up to capMs = one basket without streak bonus */
export const OFFLINE = { minMs: 30 * 60_000, capMs: 12 * 60 * 60_000 } as const;

/** session milestones (meta/Session): minutes of one visit; coins = a fraction of the cheapest next upgrade, within limits */
export const SESSION = { atMin: [2, 5, 8, 10, 12], fraction: 0.15, minCoins: 5, maxedCoins: 8 } as const;
