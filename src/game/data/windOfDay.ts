// Wind of the day (DATA_SCHEMAS WindOfDayDef). Selection by UTC day arrives with T08/T16; the flight model reads mods.
import type { WindOfDayDef } from './types';
import type { WindOfDayIdT } from './ids';

export const WIND_OF_DAY: Readonly<Record<WindOfDayIdT, WindOfDayDef>> = {
  calm: { id: 'calm', nameKey: 'wind.calm', mods: {} },
  tailwind: { id: 'tailwind', nameKey: 'wind.tailwind', mods: { v0Mul: 1.08 } },
  gusty: { id: 'gusty', nameKey: 'wind.gusty', mods: { gustMul: 2, coinMul: 1.15 } },
  updraft: { id: 'updraft', nameKey: 'wind.updraft', mods: { sagMul: 0.8 } },
  dew: { id: 'dew', nameKey: 'wind.dew', mods: { fruitValueMul: 1.2 } },
};
