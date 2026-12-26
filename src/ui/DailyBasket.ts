// Daily picnic basket (PRD §10): once per UTC day for a returning player; 7-cell login strip; "Claim N" and the
// rewarded "2×" are the same class (size, font, colour) and both visible at once; ads off → disabled twin + note.
import { domButton as button, domEl as el } from './dom';
import { adButton } from './AdUi';
import { t, type LocaleKey } from '../game/data/locales';
import { STRIP_DAYS, stripGift } from '../game/meta/Daily';
import type { LocaleId } from '../game/data/ids';

export interface BasketActions { claim(mul: 1 | 2): void }

export class DailyBasket {
  readonly el: HTMLElement;
  constructor(root: HTMLElement, locale: LocaleId, coins: number, streak: number, adsOff: boolean, act: BasketActions) {
    const tr = (k: LocaleKey, p?: Record<string, string | number>): string => t(locale, k, p);
    const p = el('div', 'hr-panel hr-basket'); p.id = 'basketPanel';
    p.appendChild(el('h2', undefined, tr('basket.title')));
    const strip = el('div', 'hr-strip'); strip.id = 'basketStrip';
    for (let i = 0; i < STRIP_DAYS; i++) {
      const c = el('span', 'hr-day' + (i < Math.min(streak, STRIP_DAYS) ? ' on' : '') + (i === Math.min(streak, STRIP_DAYS) - 1 ? ' today' : ''), `${i + 1}`);
      const gift = stripGift(i + 1); // C2: days 3 and 7 carry a trail, labelled under the cell
      if (gift) { c.classList.add('gift'); c.dataset.gift = tr(`trail.${gift}` as LocaleKey); c.id = `basketGift${i + 1}`; }
      strip.appendChild(c);
    }
    p.appendChild(strip);
    p.appendChild(el('div', 'hr-note', tr('basket.streak', { n: streak })));
    const line = el('div', 'hr-bankline'); line.appendChild(el('span', 'hr-coin'));
    const big = el('b', 'hr-big', `+${coins}`); big.id = 'basketCoins'; line.appendChild(big); p.appendChild(line);
    const row = el('div', 'hr-offer');
    row.appendChild(button('hr-btn', tr('basket.claim', { n: coins }), 'basketClaim', () => act.claim(1)));
    row.appendChild(adButton('hr-btn', tr('ad.tag'), tr('basket.double', { n: coins * 2 }), 'basketAd', () => act.claim(2), adsOff));
    p.appendChild(row);
    if (adsOff) { const n = el('div', 'hr-note', tr('ad.off')); n.id = 'adNote'; p.appendChild(n); }
    this.el = p;
    root.appendChild(p);
  }
  remove(): void { this.el.remove(); }
}
