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

// E7 ① / ⑤ (IMPROVEMENTS 2026-12-26, BALANCE §7k): the Workshop's Launch Pad. Items are unlocked with coins and one of
// them rides out at the front of the queue on every throw; Swap is a one-off unlock that lets the player trade the
// front item with the next one in flight (tap the next slot, PC: S). Never a rewarded ad (no ads in FLIGHT).
export const ITEM_PRICE: Readonly<Record<ItemId, number>> = { slowmo: 400, rescue: 700, magnet: 900, mega: 1800, rocket: 4000 };
export const SWAP_PRICE = 1500;
