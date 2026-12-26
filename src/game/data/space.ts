// E5 (IMPROVEMENTS 2026-12-26): space above the sky. From SPACE.altPx of *drawn* height (E1 lift included) the sky
// turns to space, and gold stars and rare comets hang in a band up there: a high flight (updraft chains, strong arms)
// snags them. Their own hash, appended after the object stream, so the other kinds stay put (BALANCE §7g).
export const SPACE = {
  /** drawn height where space begins (world px): a first taste with an updraft around arm 3–4 (dev probe 2026-12-27) */
  altPx: 1500,
  /** render: the sky turns to space once the ground has dropped this far below the screen's bottom edge (world px),
   *  reaching full night skyFadePx higher — never while the ground is still in view */
  skyFromPx: 250,
  skyFadePx: 600,
  /** stars per 100 m chunk (expected), from chunk firstChunk on */
  starsPerChunk: 2.2,
  firstChunk: 1,
  /** ≤ 1 comet per this many chunks */
  cometEvery: 3,
  /** the band: from altPx (+ margin) up to max(lo + bandMinPx, hand + arc × bandArcMul) in sim y */
  marginPx: 60,
  bandMinPx: 420,
  bandArcMul: 1.1,
} as const;
