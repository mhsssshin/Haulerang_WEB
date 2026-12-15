// Biome ranges, multipliers and spawn tables (BALANCE §4.2–§4.3). T08 adds relics, wind and palettes.
import type { BiomeCore, SpawnTable } from './types';

const BAND: [number, number] = [-60, 1.0];
const t = (perChunk: SpawnTable['perChunk'], acorn = false): SpawnTable => ({
  perChunk, bandAboveHandPx: BAND, ...(acorn ? { rare: { goldenAcorn: { maxPerChunks: 2 } } } : {}),
});

export const BIOMES: readonly BiomeCore[] = [
  { id: 1, nameKey: 'biome.orchard', startM: 0, endM: 100, coinMul: 1.0, sagMul: 1.0,
    spawn: t({ apple: 6, pear: 2, whirlFeather: 0.5, dandelionCloud: 0.5 }) },
  { id: 2, nameKey: 'biome.meadows', startM: 100, endM: 300, coinMul: 1.8, sagMul: 1.0,
    spawn: t({ apple: 5, pear: 3, melon: 1, whirlFeather: 0.6, updraftRing: 0.2, dandelionCloud: 0.8, gustZone: 1 }) },
  { id: 3, nameKey: 'biome.cliffs', startM: 300, endM: 700, coinMul: 3.0, sagMul: 1.0,
    spawn: t({ apple: 4, pear: 3, melon: 1.2, gem: 0.8, whirlFeather: 0.6, updraftRing: 0.3, dandelionCloud: 1, gustZone: 1 }) },
  { id: 4, nameKey: 'biome.canyon', startM: 700, endM: 1400, coinMul: 5.0, sagMul: 1.0,
    spawn: t({ apple: 3, pear: 3, melon: 1.4, gem: 1, whirlFeather: 0.7, updraftRing: 1, dandelionCloud: 1, kiteString: 0.6, gustZone: 0.5 }) },
  { id: 5, nameKey: 'biome.cloudIsles', startM: 1400, endM: 2500, coinMul: 8.0, sagMul: 0.7,
    spawn: t({ apple: 2, pear: 3, melon: 1.5, gem: 1.2, goldenAcorn: 0.5, whirlFeather: 0.8, updraftRing: 1, dandelionCloud: 1.2, kiteString: 0.6, gustZone: 0.8 }, true) },
  { id: 6, nameKey: 'biome.jetStream', startM: 2500, endM: null, coinMul: 8.0, sagMul: 0.7,
    spawn: t({ apple: 2, pear: 3, melon: 1.5, gem: 1.5, goldenAcorn: 0.5, whirlFeather: 0.8, updraftRing: 1, dandelionCloud: 1.5, kiteString: 0.8, gustZone: 1 }, true) },
];

/** biome containing distance `m` (metres) */
export function biomeAtM(m: number): BiomeCore {
  for (const b of BIOMES) if (b.endM === null || m < b.endM) return b;
  return BIOMES[BIOMES.length - 1] as BiomeCore;
}
