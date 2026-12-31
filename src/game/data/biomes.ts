// Biomes, relics, wind and spawn tables (PRD §9, BALANCE §4.2–§4.3). Palettes are warm afternoon tones per biome.
import type { BiomeCore, SpawnTable, RelicStat, ClusterSpec } from './types';
import type { RelicId } from './ids';

const BAND: [number, number] = [-60, 1.0];
// IMPROVEMENTS E15: on top of the scattered fruit, ~1.4 lines/arcs of 5–8 a chunk (≈ 2–2.5× the fruit of a chunk) that a
// pass sweeps up as one combo. Apples and pears only: light and cheap, so the haul grows without a coin flood.
const CLUSTERS: ClusterSpec = { perChunk: 1.4, kinds: ['apple', 'apple', 'pear'], size: [5, 8], gapPx: 36 };
const t = (perChunk: SpawnTable['perChunk'], acorn = false): SpawnTable => ({
  perChunk, bandAboveHandPx: BAND, ...(acorn ? { rare: { goldenAcorn: { maxPerChunks: 2 } } } : {}), clusters: CLUSTERS,
});

export const BIOMES: readonly BiomeCore[] = [
  { id: 1, nameKey: 'biome.orchard', startM: 0, endM: 100, coinMul: 0.56, sagMul: 1.0,
    relic: { id: 'kite', atM: 95, completionPct: 20, nameKey: 'relic.kite', bonus: { stat: 'sag', mul: 0.9 } },
    wind: { kind: 'none', strength: 0 },
    palette: { skyTop: '#1f86ea', skyBottom: '#c9ecff', far: '#9fd08e', mid: '#86c278', near: '#4f9c46', ground: '#7cc25a', accent: '#e2493c' },
    spawn: t({ apple: 6, pear: 2, whirlFeather: 0.5, dandelionCloud: 0.5 }) },
  { id: 2, nameKey: 'biome.meadows', startM: 100, endM: 300, coinMul: 3.9, sagMul: 1.0,
    relic: { id: 'weathervane', atM: 290, completionPct: 40, nameKey: 'relic.weathervane', bonus: { stat: 'v0', mul: 1.03 } },
    wind: { kind: 'gusts', strength: 1700 },
    palette: { skyTop: '#3a9cec', skyBottom: '#fdf3cf', far: '#b6dc8a', mid: '#9ccc6c', near: '#d8b24a', ground: '#a8cf5c', accent: '#f2c84b' },
    spawn: t({ apple: 5, pear: 3, melon: 1, whirlFeather: 0.6, updraftRing: 0.2, dandelionCloud: 0.8, gustZone: 1 }) },
  { id: 3, nameKey: 'biome.cliffs', startM: 300, endM: 700, coinMul: 4.2, sagMul: 1.0,
    relic: { id: 'bell', atM: 680, completionPct: 60, nameKey: 'relic.bell', bonus: { stat: 'reach', mul: 1.1 } },
    wind: { kind: 'seaBands', strength: 40 },
    palette: { skyTop: '#2f97e2', skyBottom: '#dff4fb', far: '#7fb0c9', mid: '#a7b59a', near: '#8f8a7a', ground: '#b9c28a', accent: '#e85d4a' },
    spawn: t({ apple: 4, pear: 3, melon: 1.2, gem: 0.8, whirlFeather: 0.6, updraftRing: 0.3, dandelionCloud: 1, gustZone: 1 }) },
  { id: 4, nameKey: 'biome.canyon', startM: 700, endM: 1400, coinMul: 7.5, sagMul: 0.85,
    relic: { id: 'sunCompass', atM: 1380, completionPct: 80, nameKey: 'relic.sunCompass', bonus: { stat: 'coins', mul: 1.15 } },
    wind: { kind: 'updraftColumns', strength: 40 },
    palette: { skyTop: '#ee8f5a', skyBottom: '#ffe3ae', far: '#e3a06a', mid: '#cf7f4f', near: '#b0603c', ground: '#d99a5c', accent: '#ffd23f' },
    spawn: t({ apple: 3, pear: 3, melon: 1.4, gem: 1, whirlFeather: 0.7, updraftRing: 1, dandelionCloud: 1, kiteString: 0.6, gustZone: 0.5 }) },
  { id: 5, nameKey: 'biome.cloudIsles', startM: 1400, endM: 2500, coinMul: 6.6, sagMul: 0.6,
    relic: { id: 'starLantern', atM: 2450, completionPct: 100, nameKey: 'relic.starLantern', bonus: { stat: 'spinDecay', mul: 0.87 } },
    wind: { kind: 'gusts', strength: 1700 },
    palette: { skyTop: '#6a86ee', skyBottom: '#f3dcff', far: '#ffffff', mid: '#e8e4fb', near: '#c9c2f0', ground: '#eef0ff', accent: '#ffcf5a' },
    spawn: t({ apple: 2, pear: 3, melon: 1.5, gem: 1.2, goldenAcorn: 0.5, whirlFeather: 0.8, updraftRing: 1, dandelionCloud: 1.2, kiteString: 0.6, gustZone: 0.8 }, true) },
  { id: 6, nameKey: 'biome.jetStream', startM: 2500, endM: null, coinMul: 6.6, sagMul: 0.6,
    relic: null,
    wind: { kind: 'gusts', strength: 1700 },
    palette: { skyTop: '#1c3c98', skyBottom: '#8fb2ff', far: '#c8d8ff', mid: '#a8bcf2', near: '#7f97dc', ground: '#dfe6ff', accent: '#7ee0ff' },
    spawn: t({ apple: 2, pear: 3, melon: 1.5, gem: 1.5, goldenAcorn: 0.5, whirlFeather: 0.8, updraftRing: 1, dandelionCloud: 1.5, kiteString: 0.8, gustZone: 1 }, true) },
];

/** biome containing distance `m` (metres) */
export function biomeAtM(m: number): BiomeCore {
  for (const b of BIOMES) if (b.endM === null || m < b.endM) return b;
  return BIOMES[BIOMES.length - 1] as BiomeCore;
}
/** relics in retrieval order (biome 1..5) */
export const RELIC_ORDER = BIOMES.map((b) => b.relic).filter((r): r is NonNullable<typeof r> => r !== null);

/** product of the permanent bonuses of the relics brought home, for one stat */
export function relicBonus(relics: readonly RelicId[], stat: RelicStat): number {
  let k = 1;
  for (const r of RELIC_ORDER) if (r.bonus.stat === stat && relics.includes(r.id)) k *= r.bonus.mul;
  return k;
}
