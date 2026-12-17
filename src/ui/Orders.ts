// Daily orders panel (PRD §10): today's three orders with progress, reward and state; one free reroll per day.
// Opened from READY (a menu: gameplayStop); never requests an ad (AGENTS §6: no midgame on orders).
import { domButton as button, domEl as el } from './dom';
import { t, type LocaleKey } from '../game/data/locales';
import { ORDER_BY_ID } from '../game/data/orders';
import { orderCoins } from '../game/meta/Orders';
import type { SaveV1 } from '../core/saveSchema';
import type { LocaleId } from '../game/data/ids';
import type { TrailDef } from '../game/data/types';
import { TRAILS } from '../game/data/trails';

export interface OrdersActions { reroll(): void; back(): void }

export class OrdersPanel {
  readonly el: HTMLElement;
  constructor(root: HTMLElement, locale: LocaleId, s: SaveV1, act: OrdersActions) {
    const tr = (k: string, p?: Record<string, string | number>): string => t(locale, k as LocaleKey, p);
    const p = el('div', 'hr-panel hr-orders'); p.id = 'ordersPanel';
    p.appendChild(el('h2', undefined, tr('orders.title')));
    const list = el('div', 'hr-olist');
    for (const a of s.orders.active) {
      const d = ORDER_BY_ID[a.id];
      if (!d) continue;
      const row = el('div', 'hr-order' + (a.done ? ' done' : '')); row.id = `order_${a.id}`;
      row.appendChild(el('div', 'hr-otext', tr(d.textKey, { n: d.target })));
      const bar = el('div', 'hr-obar'); const fill = el('div', 'hr-ofill'); fill.style.width = `${Math.round(100 * Math.min(1, a.progress / d.target))}%`; bar.appendChild(fill);
      row.appendChild(bar);
      const reward = 'trail' in d.reward
        ? (s.trails.owned.includes(d.reward.trail) && !a.claimed ? tr('orders.rewardCoins', { n: orderCoins(s) }) : tr('orders.rewardTrail', { name: tr((TRAILS[d.reward.trail] as TrailDef).nameKey) }))
        : tr('orders.rewardCoins', { n: orderCoins(s) });
      const meta = el('div', 'hr-ometa');
      meta.appendChild(el('span', 'hr-oprog', a.done ? tr('orders.done') : `${Math.floor(a.progress)} / ${d.target}`));
      const rew = el('span', 'hr-orew', reward); if (!('trail' in d.reward)) rew.prepend(el('span', 'hr-coin'), ' '); meta.appendChild(rew);
      row.appendChild(meta);
      list.appendChild(row);
    }
    p.appendChild(list);
    const r = el('div', 'hr-btnrow');
    const canReroll = !s.orders.rerolledToday && s.orders.active.some((a) => !a.done);
    r.appendChild(button('hr-btn alt', tr(s.orders.rerolledToday ? 'orders.rerollUsed' : 'orders.reroll'), 'btnReroll', () => act.reroll(), !canReroll));
    r.appendChild(button('hr-btn', tr('btn.back'), 'btnOrdersBack', () => act.back()));
    p.appendChild(r);
    this.el = p;
    root.appendChild(p);
  }
  remove(): void { this.el.remove(); }
}
