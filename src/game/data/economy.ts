// Economy constants (BALANCE §5, DATA_SCHEMAS EconomyDef). The flight model uses tailwind.v0Mul; the rest is T11+.
import type { EconomyDef } from './types';

export const ECONOMY: EconomyDef = {
  // every throw's distance and pocket coins x haulMul: pays for the ~2x income of the catch combo and the faster way
  // home (BALANCE 5c). One knob for all, so the combo badge stays an honest x2 / x3
  haulMul: 0.40,
  coinPerM: 0.4, pbPerM: 0.2, mistyMul: 0.25,
  catchMul: { perfect: 1.17, good: 1.0 },
  clutch: { spinBelow: 0.25, mul: 1.25 },
  // 2026-12-30 feedback: catch combo, by catches in a row before this one (1st x1, 2nd x2, 3rd and on x3).
  // Replaces the +8 %-a-catch streak multiplier: the two never stack.
  combo: [1, 2, 3],
  // UPU benchmark 1 (2026-12-30): the very first upgrade (Arm Lv1, table price 36) costs this while nothing is bought,
  // and a run that ends in a miss tops the wallet up to it, so the first throw always pays for the first upgrade
  starter: { id: 'arm', price: 5 },
  firstCatchMin: 10, // ≥ the starter price, so throw → upgrade fits the first minute (A1). Was 40 for a 36-coin Arm Lv1: the floor drops with the price (BALANCE §6b)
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
