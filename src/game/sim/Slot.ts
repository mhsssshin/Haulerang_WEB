// E13: the power slot — reels from the throw seed, the pay for a line. Pure.
import { SLOT, SLOT_PAIR, SLOT_SYMBOLS, SLOT_TRIPLE, type SlotPay, type SlotSymbol } from '../data/slot';
import { hash32 } from '../../core/rng';

export type Reels = [SlotSymbol, SlotSymbol, SlotSymbol];
export function reelsFor(seed: number): Reels {
  const r = (i: number): SlotSymbol => SLOT_SYMBOLS[hash32(seed, 'reel', i) % SLOT_SYMBOLS.length] ?? 'fire';
  return [r(0), r(1), r(2)];
}
export type SlotMatch = 'none' | 'pair' | 'triple';
export function matchOf(r: Reels): { match: SlotMatch; sym: SlotSymbol | null } {
  const [a, b, c] = r;
  if (a === b && b === c) return { match: 'triple', sym: a };
  if (a === b || a === c) return { match: 'pair', sym: a };
  if (b === c) return { match: 'pair', sym: b };
  return { match: 'none', sym: null };
}
export function payOf(r: Reels): SlotPay {
  const m = matchOf(r);
  return m.match === 'triple' && m.sym ? SLOT_TRIPLE[m.sym] : m.match === 'pair' && m.sym ? SLOT_PAIR[m.sym] : SLOT.none;
}
