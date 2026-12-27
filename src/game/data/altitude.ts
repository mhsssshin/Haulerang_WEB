// IMPROVEMENTS E17 (2026-12-27 MH): nine altitude tiers in the owner's order — ground → above the clouds → stratosphere →
// satellites → Moon → Mars → Jupiter → Sun → galaxy — instead of jumping from the ground straight into space. Heights
// are *drawn* world px (render/Altitude altY = sim y + the E1 lift), the same scale as the E5 space band, so a tier is
// where the blade is seen to be. Placed on the reach curve of the existing lift (dev probes 2026-12-27: arm 3 peaks
// 1,180–1,520, arm 4 1,540–1,950, arm 6 2,500–2,800, arm 8+ 4,200–9,800): an early updraft tastes the clouds and the
// stratosphere, upgrades and E14 rockets climb Moon → Mars → Jupiter → Sun → galaxy. Beyond it the E6 black hole.
export type TierId = 'ground' | 'clouds' | 'strato' | 'satellite' | 'moon' | 'mars' | 'jupiter' | 'sun' | 'galaxy';

export interface TierDef {
  id: TierId;
  /** drawn height (world px) where this tier begins */
  altPx: number;
  nameKey: string;
  /** sky gradient top / bottom once the view is inside the tier (ground uses the biome's own sky) */
  sky: readonly [string, string];
}

export const TIERS: readonly TierDef[] = [
  { id: 'ground', altPx: 0, nameKey: 'tier.ground', sky: ['#5fb4ff', '#cfeeff'] },
  { id: 'clouds', altPx: 450, nameKey: 'tier.clouds', sky: ['#3d8fe8', '#bfe4ff'] },
  { id: 'strato', altPx: 900, nameKey: 'tier.strato', sky: ['#1c3f9e', '#5f8fe0'] },
  { id: 'satellite', altPx: 1500, nameKey: 'tier.satellite', sky: ['#050818', '#141c4a'] },
  { id: 'moon', altPx: 2300, nameKey: 'tier.moon', sky: ['#07070f', '#1d1f2c'] },
  { id: 'mars', altPx: 3200, nameKey: 'tier.mars', sky: ['#12060a', '#3a1414'] },
  { id: 'jupiter', altPx: 4300, nameKey: 'tier.jupiter', sky: ['#0d0a08', '#3a2a1c'] },
  { id: 'sun', altPx: 5700, nameKey: 'tier.sun', sky: ['#1a0800', '#5a2206'] },
  { id: 'galaxy', altPx: 7500, nameKey: 'tier.galaxy', sky: ['#0a0420', '#2c1250'] },
];

/** the E6 black hole teaser shows from this drawn height (deep in the galaxy tier) */
export const BLACK_HOLE_ALT_PX = 8000;

/** the tier index (0..8) at a drawn height */
export function tierAt(altPx: number): number {
  let i = 0;
  for (let k = 1; k < TIERS.length; k++) if (altPx >= (TIERS[k]?.altPx ?? Infinity)) i = k;
  return i;
}

/** IMPROVEMENTS E17 ④: planet gems — the high tiers' loot (from the Moon up), their own hash after the rest */
export const PLANET_GEMS = {
  /** expected per 100 m chunk, from chunk firstChunk on */
  perChunk: 0.35,
  firstChunk: 3,
  /** drawn height band */
  minAltPx: 2300,
  maxAltPx: 4300,
} as const;
