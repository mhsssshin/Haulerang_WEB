// Wind of the day (PRD §10): one of five per UTC day, a pure function of the day key; it enters the sim only
// through Loadout.windOfDay (determinism).
import { hash32 } from '../../core/rng';
import type { WindOfDayDef } from './types';
import type { WindOfDayIdT } from './ids';

export const WIND_OF_DAY: Readonly<Record<WindOfDayIdT, WindOfDayDef>> = {
  calm: { id: 'calm', nameKey: 'wind.calm', mods: {} },
  tailwind: { id: 'tailwind', nameKey: 'wind.tailwind', mods: { v0Mul: 1.08 } },
  gusty: { id: 'gusty', nameKey: 'wind.gusty', mods: { gustMul: 2, coinMul: 1.15 } },
  updraft: { id: 'updraft', nameKey: 'wind.updraft', mods: { sagMul: 0.8 } },
  dew: { id: 'dew', nameKey: 'wind.dew', mods: { fruitValueMul: 1.2 } },
};
export const WIND_ORDER: readonly WindOfDayIdT[] = ['calm', 'tailwind', 'gusty', 'updraft', 'dew'];

/** 'YYYY-MM-DD' (UTC) → today's wind */
export function windOfDayFor(dayKey: string): WindOfDayIdT {
  return WIND_ORDER[hash32('windOfDay', dayKey) % WIND_ORDER.length] ?? 'calm';
}
