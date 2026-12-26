// E7 (IMPROVEMENTS 2026-12-26): active items, Mario-Kart style. Capsules in the air load a FIFO queue of 3; the front
// one fires on a press (PC: Space on the out leg, or the item button any time; touch: the item button). One button
// stays one button: Space on the way home is still the catch. Numbers here, effects in sim/Items.ts (BALANCE §7h).
export type ItemId = 'rocket' | 'magnet' | 'mega' | 'slowmo' | 'rescue';
export const ITEM_IDS: readonly ItemId[] = ['rocket', 'magnet', 'mega', 'slowmo', 'rescue'];

export const ITEMS = {
  /** queue length (the front fires first; a capsule with a full queue is lost) */
  queueMax: 3,
  /** capsules per 100 m chunk (expected), from capsuleMinXPx on, in the fruit band (their own hash) */
  capsulesPerChunk: 0.55,
  capsuleMinXPx: 300,
  /** rocket: + this share of launch speed (out leg), and an upward kick */
  rocketV0: 0.3,
  rocketVy: 1700,
  /** magnet: pickup radius × mul for ticks */
  magnetMul: 3,
  magnetTicks: 150,
  /** mega: pickup radius × mul for ticks (and the blade is drawn twice as big) */
  megaMul: 2,
  megaTicks: 300,
  /** slow-mo: render 0.3× for this many real seconds (render only, never the sim) */
  slowmoSec: 1.6,
  /** rescue: an upward kick and the updraft-ring sag relief for ticks */
  rescueVy: 2200,
  rescueTicks: 120,
} as const;
