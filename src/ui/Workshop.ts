// Workshop (PRD §8, T12): six upgrade cards (name, level pips, effect preview from the sim's stat resolver, cost,
// Buy), trail selector, Tailwind with coins. Pointer/touch only — no keyboard or gamepad needed; every
// button drops focus after a click so Space never re-clicks it. Fits 800×450 without scrolling (E17).
import { t, type LocaleKey } from '../game/data/locales';
import { UPGRADES } from '../game/data/upgrades';
import { TRAILS } from '../game/data/trails';
import { UPGRADE_IDS, TRAIL_IDS, TAILWIND_MAX_THROWS, type LocaleId, type UpgradeId, type TrailId } from '../game/data/ids';
import { upgradePrice, lockedBy, tailwindPrice } from '../game/meta/Economy';
import { gearLook } from '../game/data/gear';
import { drawBoomerang } from '../render/BoomerangRenderer';
import { upgradePreview, trailLocked, TAILWIND_V0_MUL } from '../game/meta/Shop';
import type { SaveV1 } from '../core/saveSchema';
import type { StatKey } from '../game/data/types';
import { adButton } from './AdUi';
import { icon } from './icons';
import { markCue } from './BuyCueFx';

export interface WorkshopActions {
  buy(id: UpgradeId): void; equipTrail(id: TrailId): void; buyTailwind(): void; back(): void;
  /** E7 ①⑤: the Launch Pad (start item + Swap) */
  openPad(): void;
  /** rewarded Tailwind (hidden while one is active) */
  tailwindAd(): void;
  adsOff(): boolean;
  /** cards that just became affordable (meta/BuyCue) */
  fresh?(): ReadonlySet<string>;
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
    head.appendChild(this.gearPreview());
    const coins = el('div', 'hr-ws-coins'); coins.appendChild(el('span', 'hr-coin')); const cv = el('b', undefined, `${s.coins}`); cv.id = 'wsCoins'; coins.appendChild(cv);
    head.appendChild(coins);
    const pad = btn('hr-btn alt hr-ws-pad', this.tr('btn.pad'), 'btnPad', () => this.act.openPad());
    if ([...(this.act.fresh?.() ?? [])].some((c) => c === 'swap' || c.startsWith('item:'))) pad.classList.add('hr-dot'); // item 1: something new on the Launch Pad
    head.appendChild(pad);
    head.appendChild(btn('hr-btn hr-ws-back', this.tr('btn.back'), 'btnBack', () => this.act.back()));
    e.appendChild(head);

    const grid = el('div', 'hr-ws-grid');
    const gear = gearLook(s.upgrades);
    const fresh = this.act.fresh?.();
    for (const id of UPGRADE_IDS) {
      const lv = s.upgrades[id], max = UPGRADES[id].maxLevel, cost = upgradePrice(s.upgrades, id), pv = upgradePreview(id, lv), need = lockedBy(s.upgrades, id);
      const card = el('div', `hr-card${this.focus === id ? ' focus' : ''}${need ? ' locked' : ''}`); card.id = `card_${id}`;
      const top = el('div', 'hr-card-top');
      // UPU 1: the icon tile takes the colour of the part's stage once it is on the boomerang
      top.appendChild(icon(need ? 'lock' : id, `hr-ico hr-ictile hr-gear${gear.parts[id]}`));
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
      if (need) { // the lock takes the preview's line, so a card keeps its height
        prev.textContent = this.tr('ws.lockedPrev', { name: this.tr(`upgrade.${need}` as LocaleKey) });
        prev.classList.add('hr-lockline');
      }
      if (cost !== null && !need && s.coins >= cost) card.classList.add('can');
      if (cost === null) card.appendChild(btn('hr-buy', this.tr('ws.max'), `buy_${id}`, () => undefined, true));
      else {
        const b = btn('hr-buy', '', `buy_${id}`, () => { this.focus = id; this.act.buy(id); }, need !== null || s.coins < cost);
        b.appendChild(el('span', 'hr-coin')); b.appendChild(document.createTextNode(` ${cost}`));
        b.dataset['cost'] = `${cost}`;
        card.appendChild(b);
      }
      if (fresh?.has(`up:${id}`)) markCue(card, this.tr('cue.tap'));
      grid.appendChild(card);
    }
    e.appendChild(grid);

    const foot = el('div', 'hr-ws-foot');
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
  /** UPU 1: the boomerang as it flies now, with every bought part; redrawn after each purchase */
  private gearPreview(): HTMLCanvasElement {
    const cv = el('canvas', 'hr-gearview'); cv.id = 'wsGear';
    cv.width = 240; cv.height = 130;
    const c = cv.getContext('2d');
    if (c) drawBoomerang(c, 120, 68, 0, { z: 0.8, s: 0, sagPx: 0, model: this.save.models.equipped, t: 0, gear: gearLook(this.save.upgrades) });
    return cv;
  }
  remove(): void { this.el.remove(); }
}
