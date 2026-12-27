// E7 (IMPROVEMENTS 2026-12-26): active items, Mario-Kart style. Capsules in the air load a FIFO queue of 3; the front
// one fires on a press (PC: Space on the out leg, or the item button any time; touch: the item button). One button
// stays one button: Space on the way home is still the catch. Numbers here, effects in sim/Items.ts (BALANCE §7h).
// E24: six items that each swing the game, and none of them can cost a catch — no upward push on the way home.
export type ItemId = 'rocket' | 'magnet' | 'feather' | 'trisplit' | 'midas' | 'autoreel';
export const ITEM_IDS: readonly ItemId[] = ['rocket', 'magnet', 'feather', 'trisplit', 'midas', 'autoreel'];

/** E24: ids of the removed items → what a saved unlock or equip becomes, so nobody loses what they paid for */
export const RETIRED_ITEMS: Readonly<Record<string, ItemId>> = { slowmo: 'feather', rescue: 'rocket', mega: 'magnet' };
/** a current id (or a retired one's replacement); null for anything else */
export function migrateItemId(x: unknown): ItemId | null {
  if (typeof x !== 'string') return null;
  if ((ITEM_IDS as readonly string[]).includes(x)) return x as ItemId;
  return Object.prototype.hasOwnProperty.call(RETIRED_ITEMS, x) ? (RETIRED_ITEMS[x] ?? null) : null;
}

export const ITEMS = {
  /** queue length (the front fires first; a capsule with a full queue is lost) */
  queueMax: 3,
  /** capsules per 100 m chunk (expected), from capsuleMinXPx on, in the fruit band (their own hash) */
  capsulesPerChunk: 1.0, // E14: about one a chunk (was 0.55)
  capsuleMinXPx: 300,
  /** rocket (out leg only): + this share of launch speed, an upward kick and spin; on the way home only the spin */
  rocketV0: 0.3,
  rocketVy: 1700,
  rocketSpin: 0.15,
  /** then a burn for rocketTicks on the way out: + rocketThrust px/s² forward, rise ≥ rocketHoldVy, walls break */
  rocketTicks: 150,
  rocketThrust: 30,
  rocketHoldVy: 450,
  /** magnet: loot pickup radius × mul for ticks, and what it picks up weighs nothing */
  magnetMul: 3,
  magnetTicks: 360,
  /** feather: the haul mass × featherMassMul (never under 1, the empty blade), spin, and sag × featherSagMul for ticks */
  featherMassMul: 0.5,
  featherSpin: 0.25,
  featherSagMul: 0.3,
  featherTicks: 180,
  /** trisplit: two clone blades weave above and below (± spread ± weave px); what they pick up weighs nothing */
  trisplitTicks: 360,
  trisplitSpreadPx: 170,
  trisplitWeavePx: 90,
  trisplitRate: 0.09,
  /** midas: hazards pass by, walls let it through, one ground save, loot coins × midasCoinMul */
  midasTicks: 360,
  midasCoinMul: 2.5,
  /** autoreel: the catch makes itself (PERFECT) and the haul's coins × autoreelCoinMul */
  autoreelCoinMul: 1.5,
} as const;

// E7 ① / ⑤ (IMPROVEMENTS 2026-12-26, BALANCE §7k): the Workshop's Launch Pad. Items are unlocked with coins and one of
// them rides out at the front of the queue on every throw; Swap is a one-off unlock that lets the player trade the
// front item with the next one in flight (tap the next slot, PC: S). Never a rewarded ad (no ads in FLIGHT).
export const ITEM_PRICE: Readonly<Record<ItemId, number>> = { feather: 500, autoreel: 900, magnet: 1400, trisplit: 2500, midas: 4000, rocket: 5000 };
export const SWAP_PRICE = 1500;
