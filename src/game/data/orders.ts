// Daily orders (PRD §10, DATA_SCHEMAS OrderDef): a pool of 18; three per UTC day are picked by the day key alone, so two
// devices on the same day and at the same stage see the same orders (C1: gated by relics/best distance).
// Rewards: 0.4 × cheapest next upgrade (BALANCE §5) or an order trail.
import type { ObjectKind } from './types';
import type { TrailId } from './ids';

export type OrderId =
  | 'pears5' | 'apples8' | 'melons2' | 'acorn1' | 'gems2' | 'gems3'
  | 'perfect3' | 'perfect5' | 'stretch150' | 'stretch250' | 'clutch1' | 'clutch3'
  | 'catches10' | 'catches25' | 'dist200' | 'dist400' | 'runBank300' | 'runBank800';
export type OrderMetric = 'haulKindOneThrow' | 'perfectStreak' | 'stretchDistanceCaught' | 'gemsOneThrow' | 'clutchCatches'
  | 'catches' | 'distanceCaught' | 'relicRetrieved' | 'runBank';
export interface OrderDef {
  id: OrderId;
  textKey: string;
  metric: OrderMetric;
  kind?: ObjectKind;
  target: number;
  reward: { coinsFraction: number } | { trail: TrailId };
  /** C1: offered only once the best distance reaches this (DATA_SCHEMAS OrderDef) */
  minBestM?: number;
  /** C1: offered only after this many relics (gems from biome 3, golden acorns from biome 5) */
  minRelics?: number;
}

const C = { coinsFraction: 0.4 } as const;
export const ORDERS: readonly OrderDef[] = [
  { id: 'pears5', textKey: 'order.haulKind.pear', metric: 'haulKindOneThrow', kind: 'pear', target: 5, reward: { trail: 'petals' }, minBestM: 60 },
  { id: 'apples8', textKey: 'order.haulKind.apple', metric: 'haulKindOneThrow', kind: 'apple', target: 8, reward: C, minBestM: 100 },
  { id: 'melons2', textKey: 'order.haulKind.melon', metric: 'haulKindOneThrow', kind: 'melon', target: 2, reward: C, minRelics: 1 },
  { id: 'acorn1', textKey: 'order.haulKind.goldenAcorn', metric: 'haulKindOneThrow', kind: 'goldenAcorn', target: 1, reward: C, minRelics: 4 },
  { id: 'gems2', textKey: 'order.gems', metric: 'gemsOneThrow', target: 2, reward: C, minRelics: 2 },
  { id: 'gems3', textKey: 'order.gems', metric: 'gemsOneThrow', target: 3, reward: { trail: 'sparkle' }, minRelics: 3 },
  { id: 'perfect3', textKey: 'order.perfect', metric: 'perfectStreak', target: 3, reward: C },
  { id: 'perfect5', textKey: 'order.perfect', metric: 'perfectStreak', target: 5, reward: { trail: 'sparkle' }, minRelics: 1 },
  { id: 'stretch150', textKey: 'order.stretch', metric: 'stretchDistanceCaught', target: 150, reward: C, minRelics: 1, minBestM: 150 },
  { id: 'stretch250', textKey: 'order.stretch', metric: 'stretchDistanceCaught', target: 250, reward: { trail: 'rainbow' }, minRelics: 1, minBestM: 250 },
  { id: 'clutch1', textKey: 'order.clutch', metric: 'clutchCatches', target: 1, reward: C },
  { id: 'clutch3', textKey: 'order.clutch', metric: 'clutchCatches', target: 3, reward: { trail: 'petals' }, minRelics: 1 },
  { id: 'catches10', textKey: 'order.catches', metric: 'catches', target: 10, reward: C },
  { id: 'catches25', textKey: 'order.catches', metric: 'catches', target: 25, reward: { trail: 'rainbow' } },
  { id: 'dist200', textKey: 'order.distance', metric: 'distanceCaught', target: 200, reward: C, minBestM: 60 },
  { id: 'dist400', textKey: 'order.distance', metric: 'distanceCaught', target: 400, reward: C, minRelics: 2, minBestM: 250 },
  { id: 'runBank300', textKey: 'order.runBank', metric: 'runBank', target: 300, reward: C },
  { id: 'runBank800', textKey: 'order.runBank', metric: 'runBank', target: 800, reward: C, minBestM: 150 },
];
export const ORDER_BY_ID: Readonly<Record<string, OrderDef>> = Object.fromEntries(ORDERS.map((o) => [o.id, o]));
export const ORDERS_PER_DAY = 3;
/** C1: before relic 2 at least one of these is in the day's three (doable on a first day) */
export const STARTER_ORDERS: readonly OrderId[] = ['catches10', 'dist200', 'runBank300'];
export const STARTER_UNTIL_RELICS = 2;
