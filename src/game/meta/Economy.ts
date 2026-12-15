// Economy (PRD §7.1, BALANCE §5). T08: distance coins with biome multipliers and misty zones; T11 adds the bank.
import { BIOMES } from '../data/biomes';
import { ECONOMY } from '../data/economy';
import { isMistyBiome } from '../sim/ChunkSpawner';
import type { ThrowResult } from '../data/types';

/** Σ_b metres in b × coinPerM × coinMul[b] × (misty ? 0.25 : 1); misty = biome past the next un-retrieved relic */
export function distanceCoins(perBiomeM: ThrowResult['perBiomeM'], relicsRetrieved: number): number {
  let sum = 0;
  for (const b of BIOMES) sum += (perBiomeM[b.id] ?? 0) * ECONOMY.coinPerM * b.coinMul * (isMistyBiome(b.id, relicsRetrieved) ? ECONOMY.mistyMul : 1);
  return sum;
}
