// Trails (PRD §8, §14): cosmetic only, no stats. 'none' is owned from the start; the rest are order rewards (T16).
import type { TrailDef } from './types';
import type { TrailId } from './ids';

export const TRAILS: Readonly<Record<TrailId, TrailDef>> = {
  none: { id: 'none', nameKey: 'trail.none', unlock: null, colors: [] },
  petals: { id: 'petals', nameKey: 'trail.petals', unlock: 'order', colors: ['#ffb7d0'] },
  sparkle: { id: 'sparkle', nameKey: 'trail.sparkle', unlock: 'order', colors: ['#fff3a0'] },
  rainbow: { id: 'rainbow', nameKey: 'trail.rainbow', unlock: 'order', colors: ['#ff6b5a', '#ffb347', '#ffe066', '#7ed957', '#5ec8f2', '#a78bfa'] },
};
