// E10 (IMPROVEMENTS 2026-12-26): rare ground bouncers — a cloud cushion or a fruit cart — that turn one ground hit per
// throw into a comic "BOING!" leap, so an early Heavy Haul sag is not always a flat end. Rare and capped (one save
// per throw, early biomes only) so the Heavy Haul tension stays (BALANCE §7f).
export const BOUNCER = {
  /** chance per 100 m chunk (hash of seed + chunk; does not touch the object stream) */
  chance: 0.18,
  /** chunks 0 … lastChunk get a roll (0–700 m: Orchard, Meadows, Cliffs) */
  lastChunk: 6,
  /** never closer than this to the thrower (px) */
  minXPx: 300,
  /** width of the pad on the ground (px): a ground contact within ± half of it bounces */
  widthPx: 160,
  /** upward kick (px/s), as a gust */
  vy: 1900,
  /** saves per throw */
  perThrow: 1,
} as const;
export type BouncerKind = 'cushion' | 'cart';
