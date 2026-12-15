// reasonable (BALANCE §8): release within ±4 ticks of the peak; adaptive stretch; press N(0, 2); value-per-coin
// shopping that buys Grip/Aerofoil/Counterweight first while its catch rate is under 65 %. `ads` accepts every
// rewarded the rules allow (Fetch, Double Run, Tailwind); `noAds` is this profile without them.
import { valueShop } from './shopping';
import { normal, type Policy } from './policy';

const base: Policy = {
  name: 'reasonable',
  releaseTick: (rnd) => 32 + Math.floor(rnd() * 9),
  pressOffset: (rnd) => Math.max(-4, Math.min(4, normal(rnd, 2))),
  whiffChance: 0,
  stretch: { up: 6, down: 24, delay: 12, max: 150 },
  shop: valueShop,
  cashOutAt: 5,
  ghostMarginPx: 30,
  ads: false,
};
export const reasonable: Policy = base;
export const ads: Policy = { ...base, name: 'ads', ads: true };
