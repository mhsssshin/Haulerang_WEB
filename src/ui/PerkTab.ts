// The Workshop's "Gem Perks" tab (UPU benchmark 3, item 2): the player's level and XP, and the three permanent
// multipliers gems buy. Rebuilt with the Workshop after every purchase.
import { domButton as button, domEl as el } from './dom';
import { icon } from './icons';
import { markCue } from './BuyCueFx';
import { paintCategory } from './CardColor';
import { PERK_CATEGORY } from '../game/data/categories';
import { t, type LocaleKey } from '../game/data/locales';
import { PERKS, PERK_IDS, type PerkId } from '../game/data/progression';
import { perkPrice, perkValue, xpToNext } from '../game/meta/Progression';
import type { LocaleId } from '../game/data/ids';
import type { SaveV1 } from '../core/saveSchema';

export function perkTab(locale: LocaleId, save: SaveV1, buy: (id: PerkId) => void, fresh: ReadonlySet<string> | undefined): HTMLElement {
  const tr = (k: LocaleKey, p?: Record<string, string | number>): string => t(locale, k, p);
  const g = save.growth, need = xpToNext(g.level);
  const wrap = el('div', 'hr-perktab'); wrap.id = 'perkTab';

  const head = el('div', 'hr-lvrow');
  const lv = el('b', undefined, tr('growth.level', { n: g.level })); lv.id = 'perkLevel'; head.appendChild(lv);
  const bar = el('div', 'hr-xpbar'), fill = el('div', 'hr-xpfill');
  fill.style.width = `${Math.round(100 * Math.min(1, g.xp / need))}%`;
  const num = el('span', 'hr-xpnum', tr('growth.xp', { a: g.xp, b: need })); num.id = 'perkXp';
  bar.appendChild(fill); bar.appendChild(num); head.appendChild(bar);
  wrap.appendChild(head);
  wrap.appendChild(el('p', 'hr-padsub', tr('perk.sub')));

  const grid = el('div', 'hr-perkgrid');
  for (const id of PERK_IDS) {
    const def = PERKS[id], at = g.perks[id], max = def.prices.length, price = perkPrice(save, id);
    const card = el('div', `hr-card hr-perk hr-perk-${id}${price !== null && g.gems >= price ? ' can' : ''}`); card.id = `perk_${id}`;
    paintCategory(card, PERK_CATEGORY[id]);
    const top = el('div', 'hr-card-top');
    top.appendChild(icon('gem', 'hr-ico hr-ictile'));
    const name = el('div', 'hr-cname');
    name.appendChild(el('b', undefined, tr(def.nameKey)));
    name.appendChild(el('span', 'hr-desc', tr(`perk.${id}.desc` as LocaleKey)));
    top.appendChild(name);
    top.appendChild(el('span', 'hr-lv', tr('ws.level', { n: at, max })));
    card.appendChild(top);
    const pips = el('div', 'hr-pips');
    for (let i = 0; i < max; i++) pips.appendChild(el('i', i < at ? 'on' : undefined));
    card.appendChild(pips);
    const x = (n: number): string => `x${perkValue(id, n).toFixed(2)}`;
    const prev = el('div', 'hr-prev hr-now', price === null ? `${x(at)} · ${tr('ws.max')}` : `${x(at)} → ${x(at + 1)}`); prev.id = `prev_perk_${id}`;
    card.appendChild(prev);
    if (price === null) card.appendChild(button('hr-buy', tr('ws.max'), `buy_perk_${id}`, () => undefined, true));
    else {
      const b = button('hr-buy', '', `buy_perk_${id}`, () => buy(id), g.gems < price);
      b.appendChild(el('span', 'hr-gem')); b.appendChild(document.createTextNode(` ${price}`)); b.dataset['cost'] = `${price}`;
      card.appendChild(b);
    }
    if (fresh?.has(`perk:${id}`)) markCue(card, tr('cue.tap'));
    grid.appendChild(card);
  }
  wrap.appendChild(grid);
  return wrap;
}
