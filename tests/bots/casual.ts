// casual (BALANCE §8): release anywhere in [24, 60]; never stretches; press N(0, 4) ticks; 20 % early whiff; cheapest upgrade.
import { cheapestOf } from './shopping';
import { normal, type Policy } from './policy';

export const casual: Policy = {
  name: 'casual',
  releaseTick: (rnd) => 24 + Math.floor(rnd() * 37),
  pressOffset: (rnd) => Math.max(-8, Math.min(8, normal(rnd, 4))),
  whiffChance: 0.2,
  stretch: null,
  shop: (levels, coins) => cheapestOf(levels, coins),
  cashOutAt: 3,
  ghostMarginPx: 30,
  ads: false,
};
