// Wind of the day (PRD §10): one of five per UTC day, a pure function of the day key; it enters the sim only
// through Loadout.windOfDay (determinism).
import { hash32 } from '../../core/rng';
import type { WindOfDayDef } from './types';
import type { WindOfDayIdT } from './ids';

// C3 (IMPROVEMENTS 2026-12-26): every wind also brings a one-line goal for the day, doable at any stage of the game.
export const WIND_OF_DAY: Readonly<Record<WindOfDayIdT, WindOfDayDef>> = {
  calm: { id: 'calm', nameKey: 'wind.calm', mods: {}, goal: { metric: 'catches', target: 5, textKey: 'windGoal.catches' } },
  tailwind: { id: 'tailwind', nameKey: 'wind.tailwind', mods: { v0Mul: 1.08 }, goal: { metric: 'streak', target: 3, textKey: 'windGoal.streak' } },
  gusty: { id: 'gusty', nameKey: 'wind.gusty', mods: { gustMul: 2, coinMul: 1.15 }, goal: { metric: 'catches', target: 6, textKey: 'windGoal.catches' } },
  updraft: { id: 'updraft', nameKey: 'wind.updraft', mods: { sagMul: 0.8 }, goal: { metric: 'streak', target: 4, textKey: 'windGoal.streak' } },
  dew: { id: 'dew', nameKey: 'wind.dew', mods: { fruitValueMul: 1.2 }, goal: { metric: 'itemsOneThrow', target: 4, textKey: 'windGoal.items' } },
};
/** C3: wind goal reward = round(fraction × cheapest next upgrade), at least WIND_GOAL_MIN (like an order's 0.4) */
export const WIND_GOAL_REWARD_FRACTION = 0.5;
export const WIND_GOAL_MIN = 20;
export const WIND_ORDER: readonly WindOfDayIdT[] = ['calm', 'tailwind', 'gusty', 'updraft', 'dew'];

/** 'YYYY-MM-DD' (UTC) → today's wind */
export function windOfDayFor(dayKey: string): WindOfDayIdT {
  return WIND_ORDER[hash32('windOfDay', dayKey) % WIND_ORDER.length] ?? 'calm';
}
