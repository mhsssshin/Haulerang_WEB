// skilled (BALANCE §8): PERFECT every throw, press on the hand tick (±0.5), bolder adaptive stretch checked by a
// look-ahead planner on a cloned state (planSafe in career.ts), value shopping.
import { valueShop } from './shopping';
import { normal, type Policy } from './policy';

export const skilled: Policy = {
  name: 'skilled',
  releaseTick: () => 36,
  pressOffset: (rnd) => Math.max(-1, Math.min(1, normal(rnd, 0.5))),
  whiffChance: 0,
  stretch: { up: 10, down: 20, delay: 8, max: 220 },
  shop: valueShop,
  cashOutAt: 8,
  ghostMarginPx: 45,
  planEvery: 15,
  ads: false,
};
