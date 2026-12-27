// E5 (IMPROVEMENTS 2026-12-26): space above the sky. From SPACE.altPx of *drawn* height (E1 lift included) the sky
// turns to space, and gold stars and rare comets hang in a band up there: a high flight (updraft chains, strong arms)
// snags them. Their own hash, appended after the object stream, so the other kinds stay put (BALANCE §7g).
export const SPACE = {
  /** drawn height where space begins (world px; = the E17 satellite tier): a first taste with an updraft around arm 3–4 */
  altPx: 1500,
  // (the sky's night fade is now the E17 tier table: data/altitude, stratosphere → satellite)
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

// E25: the sky lane — bonus loot above the fruit band (hand + arc), where only a boost carries the blade: an updraft or
// a rocket lifts it about 90–220 px over the band's top, a plain flight stays at or under it (BALANCE §7r)
export const SKY = {
  /** chance of one formation per 100 m chunk (none in the mist), never before minXPx */
  chance: 0.55,
  minXPx: 350,
  /** heights above the band's top at each x: the floor is out of a plain flight's reach, floor + bow is the crest */
  floorPx: 90,
  bowPx: 80,
  gapPx: 56,
  /** picked by the first upTo above the roll: 40 % pear arc, 35 % star-coin arc, 25 % gem cluster */
  formations: [
    { upTo: 0.4, kind: 'pear', count: 6 },
    { upTo: 0.75, kind: 'star', count: 5 },
    { upTo: 1, kind: 'gem', count: 4 },
  ],
  /** the bonus past it: 25 % an item capsule, else 15 % an updraft ring to climb on */
  capsuleUpTo: 0.25,
  ringUpTo: 0.4,
} as const;
