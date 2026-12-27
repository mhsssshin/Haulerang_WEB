// E13 (IMPROVEMENTS 2026-12-26): the launch is a 0.4 s three-reel "power slot". One tap spins; the reels stop at
// 0.13 / 0.27 / 0.40 s and the throw leaves at once at full pull. The match sets a launch multiplier and may load
// starting items into the E7 queue; the skill moves to using items in flight. Arcade theme only — no betting, chips or
// cash words anywhere (store policy). Reels are seeded by the throw seed (sim/Slot.ts). BALANCE §7i.
import type { ItemId } from './items';

export type SlotSymbol = 'seven' | 'fire' | 'rocket' | 'magnet' | 'star' | 'clover';
export const SLOT_SYMBOLS: readonly SlotSymbol[] = ['seven', 'fire', 'rocket', 'magnet', 'star', 'clover'];

export interface SlotPay { mul: number; items: readonly ItemId[] }

export const SLOT = {
  /** ticks from the press to each reel's stop; the throw leaves on the last */
  stopTicks: [8, 16, 24] as const,
  /** the pull every line starts from (× the line's multiplier): 1.0 made every throw a full pull and, with the
   *  starting items, sped the whole career up ~25 % (BALANCE §7i) */
  basePower: 0.92,
  /** no match: the floor (a plain throw at basePower — never a dud) */
  none: { mul: 1.0, items: [] } as SlotPay,
} as const;

/** two alike (the pair's symbol): a PERFECT-sized boost, and the symbol's item */
export const SLOT_PAIR: Readonly<Record<SlotSymbol, SlotPay>> = {
  seven: { mul: 1.2, items: [] },
  fire: { mul: 1.2, items: [] },
  rocket: { mul: 1.15, items: ['rocket'] },
  magnet: { mul: 1.15, items: ['magnet'] },
  star: { mul: 1.15, items: ['midas'] },
  clover: { mul: 1.15, items: ['feather'] },
};
/** three alike: the big ones (777 = fever) */
export const SLOT_TRIPLE: Readonly<Record<SlotSymbol, SlotPay>> = {
  seven: { mul: 1.35, items: ['rocket', 'midas'] },
  fire: { mul: 1.3, items: ['trisplit'] },
  rocket: { mul: 1.2, items: ['rocket', 'rocket'] },
  magnet: { mul: 1.2, items: ['magnet', 'magnet'] },
  star: { mul: 1.2, items: ['midas', 'autoreel'] },
  clover: { mul: 1.2, items: ['feather', 'autoreel'] },
};
