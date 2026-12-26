// Boomerangs (BALANCE §3.1): bought with coins in the boomerang shop, each with its own way to fly. Shop order = price order.
import type { ModelDef } from './types';
import type { ModelId } from './ids';

const def = (id: ModelId, price: number, mods: ModelDef['mods']): ModelDef => ({ id, nameKey: `model.${id}`, effectKey: `model.${id}.fx`, price, mods });

export const MODELS: Readonly<Record<ModelId, ModelDef>> = {
  woodie: def('woodie', 0, {}),
  featherlight: def('featherlight', 250, { massMul: 0.85, turnMul: 0.875 }),
  triWing: def('triWing', 900, { decayMul: 0.90, armMul: 0.95, kinkV0: 0.42 }),
  frog: def('frog', 1800, { hops: 3 }),
  magnet: def('magnet', 3200, { pickupMul: 2.2 }), // E2: 2 → 2.2, so it stays clearly ahead of Woodie with updrafts only
  shell: def('shell', 5000, { shield: true }),
  bouncy: def('bouncy', 7500, { bounces: 3 }),
  clover: def('clover', 11000, { luckyMul: 5 }),
  golden: def('golden', 16000, { fruitMul: 3 }),
  snowball: def('snowball', 24000, { snowV0: 0.03 }),
  twins: def('twins', 35000, { twinPx: 130 }),
  pigeon: def('pigeon', 50000, { homing: 0.16 }),
  windrider: def('windrider', 75000, { windRide: 0.05 }),
  comet: def('comet', 110000, { rocketV0: 0.35 }),
  phantom: def('phantom', 160000, { loopBack: true }),
};
