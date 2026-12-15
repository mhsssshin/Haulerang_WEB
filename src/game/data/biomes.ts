// Biome ranges and the multipliers the flight model needs (BALANCE §4.3). T08 adds relics, wind, palettes and spawns.
import type { BiomeCore } from './types';

export const BIOMES: readonly BiomeCore[] = [
  { id: 1, nameKey: 'biome.orchard', startM: 0, endM: 100, coinMul: 1.0, sagMul: 1.0 },
  { id: 2, nameKey: 'biome.meadows', startM: 100, endM: 300, coinMul: 1.8, sagMul: 1.0 },
  { id: 3, nameKey: 'biome.cliffs', startM: 300, endM: 700, coinMul: 3.0, sagMul: 1.0 },
  { id: 4, nameKey: 'biome.canyon', startM: 700, endM: 1400, coinMul: 5.0, sagMul: 1.0 },
  { id: 5, nameKey: 'biome.cloudIsles', startM: 1400, endM: 2500, coinMul: 8.0, sagMul: 0.7 },
  { id: 6, nameKey: 'biome.jetStream', startM: 2500, endM: null, coinMul: 8.0, sagMul: 0.7 },
];
