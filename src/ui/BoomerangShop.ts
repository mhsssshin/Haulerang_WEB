// Boomerang shop (PRD §8): every boomerang with its picture, what it does, and one button — price, Equip or Equipped.
// Below: the permanent powers of the relics. Opened from READY (a menu: gameplayStop); never requests an ad.
import { domButton as button, domEl as el } from './dom';
import { icon } from './icons';
import { markCue } from './BuyCueFx';
import { t, type LocaleKey } from '../game/data/locales';
import { MODELS } from '../game/data/models';
import { RELIC_ORDER } from '../game/data/biomes';
import { MODEL_IDS, type LocaleId, type ModelId } from '../game/data/ids';
import { sprite, aspect } from '../render/Art';
import type { SaveV1 } from '../core/saveSchema';
import { modelPrice } from '../game/meta/Shop';

export interface BoomerangShopActions { buy(id: ModelId): void; equip(id: ModelId): void; back(): void; fresh?(): ReadonlySet<string> }
const PIC_W = 240, PIC_H = 150;

export class BoomerangShop {
  readonly el: HTMLElement;
  constructor(root: HTMLElement, private readonly locale: LocaleId, private readonly save: SaveV1, private readonly act: BoomerangShopActions) {
    this.el = el('div', 'hr-ws hr-boom'); this.el.id = 'boomerangShop';
    root.appendChild(this.el);
    this.render();
  }
  private tr(k: string): string { return t(this.locale, k as LocaleKey); }

  render(): void {
    const s = this.save, e = this.el;
    e.textContent = '';
    const head = el('div', 'hr-ws-head');
    head.appendChild(el('h2', undefined, this.tr('boom.title')));
    const coins = el('div', 'hr-ws-coins'); coins.appendChild(el('span', 'hr-coin')); const cv = el('b', undefined, `${s.coins}`); cv.id = 'boomCoins'; coins.appendChild(cv);
    head.appendChild(coins);
    head.appendChild(button('hr-btn hr-ws-back', this.tr('btn.back'), 'btnBoomBack', () => this.act.back()));
    e.appendChild(head);
    const grid = el('div', 'hr-boomgrid');
    for (const id of MODEL_IDS) {
      const m = MODELS[id], owned = s.models.owned.includes(id), on = s.models.equipped === id, price = modelPrice(s, id), can = !owned && s.coins >= price;
      const card = el('div', `hr-card hr-bcard${on ? ' on' : can ? ' can' : ''}`); card.id = `boom_${id}`;
      card.appendChild(this.picture(id));
      card.appendChild(el('b', 'hr-bname', this.tr(m.nameKey)));
      card.appendChild(el('span', 'hr-bfx', this.tr(m.effectKey)));
      if (owned) card.appendChild(button(`hr-buy${on ? ' active' : ' alt'}`, this.tr(on ? 'boom.equipped' : 'boom.equip'), `model_${id}`, () => this.act.equip(id), on));
      else {
        const b = button('hr-buy', '', `model_${id}`, () => this.act.buy(id), !can);
        b.appendChild(el('span', 'hr-coin')); b.appendChild(document.createTextNode(` ${price}`)); b.dataset['cost'] = `${price}`;
        card.appendChild(b);
      }
      if (this.act.fresh?.().has(`model:${id}`)) markCue(card, this.tr('cue.tap'));
      grid.appendChild(card);
    }
    e.appendChild(grid);
    const relics = el('div', 'hr-relics');
    relics.appendChild(el('span', 'hr-glabel', this.tr('boom.relics')));
    for (const r of RELIC_ORDER) {
      const have = s.relics.includes(r.id);
      const c = el('div', `hr-relic${have ? ' on' : ''}`); c.id = `relic_${r.id}`;
      c.title = `${this.tr(r.nameKey)} — ${this.tr(`${r.nameKey}.fx`)}`;
      c.appendChild(icon(have ? 'star' : 'lock'));
      const x = el('div'); x.appendChild(el('b', undefined, this.tr(r.nameKey))); x.appendChild(el('span', undefined, this.tr(`${r.nameKey}.fx`))); c.appendChild(x);
      relics.appendChild(c);
    }
    e.appendChild(relics);
  }
  /** the same painted sprite that flies */
  private picture(id: ModelId): HTMLElement {
    const cv = el('canvas', 'hr-bpic'); cv.width = PIC_W; cv.height = PIC_H;
    const c = cv.getContext('2d');
    if (c) sprite(c, id, PIC_W / 2, PIC_H / 2, Math.min(PIC_H - 10, (PIC_W - 10) / aspect(id)));
    return cv;
  }
  remove(): void { this.el.remove(); }
}
