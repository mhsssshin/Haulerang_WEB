// Workshop (PRD §8, T12): six upgrade cards (name, level pips, effect preview from the sim's stat resolver, cost,
// Buy), model and trail selectors, Tailwind with coins. Pointer/touch only — no keyboard or gamepad needed; every
// button drops focus after a click so Space never re-clicks it. Fits 800×450 without scrolling (E17).
import { t, type LocaleKey } from '../game/data/locales';
import { UPGRADES } from '../game/data/upgrades';
import { MODELS } from '../game/data/models';
import { TRAILS } from '../game/data/trails';
import { UPGRADE_IDS, MODEL_IDS, TRAIL_IDS, TAILWIND_MAX_THROWS, type LocaleId, type UpgradeId, type ModelId, type TrailId } from '../game/data/ids';
import { upgradeCost, tailwindPrice } from '../game/meta/Economy';
import { upgradePreview, modelUnlockIndex, trailLocked, TAILWIND_V0_MUL } from '../game/meta/Shop';
import type { SaveV1 } from '../core/saveSchema';
import type { StatKey } from '../game/data/types';
import { adButton } from './AdUi';
import { icon } from './icons';

export interface WorkshopActions {
  buy(id: UpgradeId): void; equipModel(id: ModelId): void; equipTrail(id: TrailId): void; buyTailwind(): void; back(): void;
  /** rewarded Tailwind (hidden while one is active) */
  tailwindAd(): void;
  adsOff(): boolean;
}

function fmt(stat: StatKey, v: number): string {
  switch (stat) {
    case 'spinDecay': return v < 0.01 ? v.toFixed(4) : v.toFixed(3);
    case 'hover': case 'massMul': return v.toFixed(2);
    default: return `${Math.round(v)}`;
  }
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e;
}
function btn(cls: string, label: string, id: string, fn: () => void, disabled = false): HTMLButtonElement {
  const b = el('button', cls, label); b.type = 'button'; b.id = id; b.disabled = disabled;
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); if (!b.disabled) fn(); });
  return b;
}

export class Workshop {
  readonly el: HTMLElement;
  constructor(root: HTMLElement, private readonly locale: LocaleId, private readonly save: SaveV1, private readonly act: WorkshopActions, private focus: UpgradeId | null = null) {
    this.el = el('div', 'hr-ws'); this.el.id = 'workshop';
    root.appendChild(this.el);
    this.render();
  }
  private tr(k: LocaleKey, p?: Record<string, string | number>): string { return t(this.locale, k, p); }

  /** rebuild from the save (after every purchase / equip) */
  render(): void {
    const s = this.save, e = this.el;
    e.textContent = '';
    const head = el('div', 'hr-ws-head');
    head.appendChild(el('h2', undefined, this.tr('workshop.title')));
    const coins = el('div', 'hr-ws-coins'); coins.appendChild(el('span', 'hr-coin')); const cv = el('b', undefined, `${s.coins}`); cv.id = 'wsCoins'; coins.appendChild(cv);
    head.appendChild(coins);
    head.appendChild(btn('hr-btn hr-ws-back', this.tr('btn.back'), 'btnBack', () => this.act.back()));
    e.appendChild(head);

    const grid = el('div', 'hr-ws-grid');
    for (const id of UPGRADE_IDS) {
      const lv = s.upgrades[id], max = UPGRADES[id].maxLevel, cost = upgradeCost(id, lv), pv = upgradePreview(id, lv);
      const card = el('div', `hr-card${this.focus === id ? ' focus' : ''}`); card.id = `card_${id}`;
      const top = el('div', 'hr-card-top');
      top.appendChild(icon(id, 'hr-ico hr-ictile'));
      const name = el('div', 'hr-cname');
      name.appendChild(el('b', undefined, this.tr(`upgrade.${id}` as LocaleKey)));
      name.appendChild(el('span', 'hr-desc', this.tr(`upgrade.${id}.desc` as LocaleKey)));
      top.appendChild(name);
      top.appendChild(el('span', 'hr-lv', this.tr('ws.level', { n: lv, max })));
      card.appendChild(top);
      const pips = el('div', 'hr-pips');
      for (let i = 0; i < max; i++) pips.appendChild(el('i', i < lv ? 'on' : undefined));
      card.appendChild(pips);
      const prev = el('div', 'hr-prev', pv.next === null
        ? this.tr(`stat.${pv.stat}.max` as LocaleKey, { a: fmt(pv.stat, pv.now) })
        : this.tr(`stat.${pv.stat}` as LocaleKey, { a: fmt(pv.stat, pv.now), b: fmt(pv.stat, pv.next) }));
      prev.id = `prev_${id}`; card.appendChild(prev);
      if (cost !== null && s.coins >= cost) card.classList.add('can');
      if (cost === null) card.appendChild(btn('hr-buy', this.tr('ws.max'), `buy_${id}`, () => undefined, true));
      else {
        const b = btn('hr-buy', '', `buy_${id}`, () => { this.focus = id; this.act.buy(id); }, s.coins < cost);
        b.appendChild(el('span', 'hr-coin')); b.appendChild(document.createTextNode(` ${cost}`));
        b.dataset['cost'] = `${cost}`;
        card.appendChild(b);
      }
      grid.appendChild(card);
    }
    e.appendChild(grid);

    const foot = el('div', 'hr-ws-foot');
    const models = el('div', 'hr-group'); models.appendChild(el('span', 'hr-glabel', this.tr('ws.models')));
    for (const id of MODEL_IDS) {
      const owned = s.models.owned.includes(id), eq = s.models.equipped === id;
      const label = owned ? this.tr(MODELS[id].nameKey as LocaleKey) : `${this.tr(MODELS[id].nameKey as LocaleKey)} · ${this.tr('ws.lockedRelic', { n: modelUnlockIndex(id) ?? 0 })}`;
      const b = btn(`hr-sel${eq ? ' on' : ''}`, label, `model_${id}`, () => this.act.equipModel(id), !owned);
      b.style.setProperty('--sw', MODELS[id].palette.body);
      if (!owned) b.prepend(icon('lock'));
      models.appendChild(b);
    }
    foot.appendChild(models);
    const trails = el('div', 'hr-group'); trails.appendChild(el('span', 'hr-glabel', this.tr('ws.trails')));
    for (const id of TRAIL_IDS) {
      const locked = trailLocked(s, id), eq = s.trails.equipped === id;
      const label = locked ? `${this.tr(TRAILS[id].nameKey as LocaleKey)} · ${this.tr('ws.lockedOrder')}` : this.tr(TRAILS[id].nameKey as LocaleKey);
      const b = btn(`hr-sel${eq ? ' on' : ''}`, label, `trail_${id}`, () => this.act.equipTrail(id), locked || !s.trails.owned.includes(id));
      if (locked) b.prepend(icon('lock'));
      trails.appendChild(b);
    }
    foot.appendChild(trails);
    const tw = el('div', 'hr-group hr-tw');
    const price = tailwindPrice(s.upgrades);
    if (s.tailwindThrowsLeft > 0) {
      const b = btn('hr-buy', this.tr('ws.tailwindActive', { n: s.tailwindThrowsLeft }), 'buyTailwind', () => undefined, true); b.classList.add('active');
      tw.appendChild(b);
    } else {
      tw.appendChild(el('span', 'hr-glabel', this.tr('ws.tailwind', { mul: TAILWIND_V0_MUL, n: TAILWIND_MAX_THROWS })));
      const pair = el('div', 'hr-twpair');
      const b = btn('hr-buy', '', 'buyTailwind', () => this.act.buyTailwind(), s.coins < price);
      b.appendChild(el('span', 'hr-coin')); b.appendChild(document.createTextNode(` ${price}`)); b.dataset['cost'] = `${price}`;
      pair.appendChild(b);
      // rewarded twin: same class (size, font, colour), video icon + "Ad"; disabled with a note when ads are off
      const off = this.act.adsOff();
      pair.appendChild(adButton('hr-buy', this.tr('ad.tag'), this.tr('ws.tailwindAd'), 'tailwindAd', () => this.act.tailwindAd(), off));
      tw.appendChild(pair);
      if (off) { const n = el('span', 'hr-glabel hr-adoff', this.tr('ad.off')); n.id = 'adNote'; tw.appendChild(n); }
    }
    foot.appendChild(tw);
    e.appendChild(foot);
  }
  remove(): void { this.el.remove(); }
}
