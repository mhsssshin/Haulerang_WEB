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

export interface OrdersToday { goals: readonly { text: string; frac: number; done: boolean }[]; session: { text: string; done: boolean } | null }
export interface OrdersActions { reroll(): void; back(): void; today(): OrdersToday }

export class OrdersPanel {
  readonly el: HTMLElement;
  private readonly todayBox = el('div', 'hr-today');
  private readonly heading: string;
  private shown = '';
  constructor(root: HTMLElement, locale: LocaleId, s: SaveV1, private readonly act: OrdersActions) {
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
    const cols = el('div', 'hr-ocols');
    cols.appendChild(list);
    this.heading = tr('orders.goals');
    this.todayBox.id = 'todayGoals';
    cols.appendChild(this.todayBox);
    p.appendChild(cols);
    const r = el('div', 'hr-btnrow');
    const canReroll = !s.orders.rerolledToday && s.orders.active.some((a) => !a.done);
    r.appendChild(button('hr-btn alt', tr(s.orders.rerolledToday ? 'orders.rerollUsed' : 'orders.reroll'), 'btnReroll', () => act.reroll(), !canReroll));
    r.appendChild(button('hr-btn', tr('btn.back'), 'btnOrdersBack', () => act.back()));
    p.appendChild(r);
    this.el = p;
    this.update();
    root.appendChild(p);
  }
  /** today's goals and the session bonus line; called every frame while open, redrawn only when a line changed */
  update(): void {
    const d = this.act.today(), key = JSON.stringify(d);
    if (key === this.shown) return;
    this.shown = key;
    this.todayBox.textContent = '';
    if (d.goals.length > 0) this.todayBox.appendChild(el('div', 'hr-ghead', this.heading));
    for (const g of d.goals) {
      const row = el('div', 'hr-goalrow' + (g.done ? ' done' : ''));
      row.appendChild(el('div', 'hr-gtext', g.text));
      const bar = el('div', 'hr-obar'), fill = el('div', 'hr-ofill'); fill.style.width = `${Math.round(100 * Math.max(0, Math.min(1, g.frac)))}%`; bar.appendChild(fill);
      row.appendChild(bar);
      this.todayBox.appendChild(row);
    }
    if (d.session) { const line = el('div', 'hr-session' + (d.session.done ? ' done' : ''), d.session.text); line.id = 'sessionLine'; this.todayBox.appendChild(line); }
  }
  remove(): void { this.el.remove(); }
}
