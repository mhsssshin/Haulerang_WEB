// The second currency (UPU benchmark 3, item 2; BALANCE §5b): throws give XP, XP levels up, a level pays gems, gems buy
// three permanent multipliers. The long (D1 / D7) axis next to coins. Numbers only; meta/Progression does the maths.
import type { LocaleKey } from './locales';

export type PerkId = 'income' | 'xp' | 'cost';
export const PERK_IDS: readonly PerkId[] = ['income', 'xp', 'cost'];

export const XP = {
  /** every throw, however it ends */
  perThrow: 5,
  perMetre: 0.1,
  /** per item aboard at the end of the throw (caught or not) */
  perPickup: 0.5,
  caught: 10,
  perfect: 5,
  /** XP from level L to L + 1 = first + step × (L − 1) */
  first: 40,
  step: 250,
  maxLevel: 999,
} as const;

/** gems for reaching a level: `perLevel`, plus `bonus` on every `every`-th level */
export const GEMS = { perLevel: 1, every: 5, bonus: 2 } as const;

export interface PerkDef {
  id: PerkId;
  nameKey: LocaleKey;
  /** what one step adds to the multiplier (negative: a discount) */
  step: number;
  /** gem price of each step; its length is the number of steps */
  prices: readonly number[];
}

export const PERKS: Readonly<Record<PerkId, PerkDef>> = {
  income: { id: 'income', nameKey: 'perk.income', step: 0.10, prices: [14, 18, 22, 26, 30, 34, 38, 42, 46, 50] },
  xp: { id: 'xp', nameKey: 'perk.xp', step: 0.10, prices: [14, 18, 22, 26, 30, 34, 38, 42, 46, 50] },
  cost: { id: 'cost', nameKey: 'perk.cost', step: -0.05, prices: [14, 18, 22, 26, 30, 34, 38, 42] },
};
