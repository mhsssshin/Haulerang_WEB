// Boomerang models (BALANCE §3 footnote). Tri-Wing from relic 2, Featherlight from relic 4.
import type { ModelDef } from './types';
import type { ModelId } from './ids';

export const MODELS: Readonly<Record<ModelId, ModelDef>> = {
  woodie: { id: 'woodie', nameKey: 'model.woodie', unlock: null, mods: {}, palette: { body: '#e8a04a', edge: '#7a4a1c' } },
  triWing: { id: 'triWing', nameKey: 'model.triWing', unlock: { relic: 'weathervane' }, mods: { decayMul: 0.90, armMul: 0.95 }, palette: { body: '#5fb7e8', edge: '#1f4f7a' } },
  featherlight: { id: 'featherlight', nameKey: 'model.featherlight', unlock: { relic: 'sunCompass' }, mods: { massMul: 0.85, turnMul: 1.05 }, palette: { body: '#f2e6c8', edge: '#8a6d3b' } },
};
