// E7 ① / ⑤ (IMPROVEMENTS 2026-12-26): the Launch Pad, opened from the Workshop. Unlock items with coins and equip one:
// it rides out at the front of the queue on every throw. Swap (front ↔ next in flight) is a one-off unlock. Coins only
// (the Workshop is a menu, never a rewarded ad here); every change is saved at once by the caller.
import { domButton as button, domEl as el } from './dom';
import { t, type LocaleKey } from '../game/data/locales';
import { ITEM_IDS, ITEM_PRICE, type ItemId } from '../game/data/items';
import { drawItemIcon, ITEM_TINT } from '../render/ItemIcons';
import type { LocaleId } from '../game/data/ids';
import type { SaveV1 } from '../core/saveSchema';
import { markCue } from './BuyCueFx';
import { itemPrice, swapPrice } from '../game/meta/Shop';

export interface LaunchPadActions { buy(id: ItemId): void; equip(id: ItemId | null): void; buySwap(): void; back(): void; fresh?(): ReadonlySet<string> }
const PIC = 120;
/** price order: cheapest first */
const ORDER: readonly ItemId[] = [...ITEM_IDS].sort((a, b) => ITEM_PRICE[a] - ITEM_PRICE[b]);

export class LaunchPad {
  readonly el: HTMLElement;
  constructor(root: HTMLElement, private readonly locale: LocaleId, private readonly save: SaveV1, private readonly act: LaunchPadActions) {
    this.el = el('div', 'hr-ws hr-boom hr-pad'); this.el.id = 'launchPad';
    root.appendChild(this.el);
    this.render();
  }
  private tr(k: string): string { return t(this.locale, k as LocaleKey); }

  render(): void {
    const s = this.save, e = this.el;
    e.textContent = '';
    const head = el('div', 'hr-ws-head');
    head.appendChild(el('h2', undefined, this.tr('pad.title')));
    const coins = el('div', 'hr-ws-coins'); coins.appendChild(el('span', 'hr-coin')); const cv = el('b', undefined, `${s.coins}`); cv.id = 'padCoins'; coins.appendChild(cv);
    head.appendChild(coins);
    head.appendChild(button('hr-btn hr-ws-back', this.tr('btn.back'), 'btnPadBack', () => this.act.back()));
    e.appendChild(head);
    e.appendChild(el('p', 'hr-padsub', this.tr('pad.sub')));
    const grid = el('div', 'hr-boomgrid hr-padgrid');
    for (const id of ORDER) {
      const owned = s.items.owned.includes(id), on = s.items.equipped === id, price = itemPrice(s, id), can = !owned && s.coins >= price;
      const card = el('div', `hr-card hr-bcard${on ? ' on' : can ? ' can' : ''}`); card.id = `pad_${id}`;
      card.appendChild(this.picture(id));
      card.appendChild(el('b', 'hr-bname', this.tr(`pad.${id}`)));
      card.appendChild(el('span', 'hr-bfx', this.tr(`pad.${id}.desc`)));
      if (owned) card.appendChild(button(`hr-buy${on ? ' active' : ' alt'}`, this.tr(on ? 'pad.equipped' : 'pad.equip'), `item_${id}`, () => this.act.equip(on ? null : id)));
      else card.appendChild(this.priceButton(`item_${id}`, price, () => this.act.buy(id), !can));
      if (this.act.fresh?.().has(`item:${id}`)) markCue(card, this.tr('cue.tap'));
      grid.appendChild(card);
    }
    // Swap: the sixth card (the two-way arrow instead of an item)
    const sw = s.items.swap, canSw = !sw && s.coins >= swapPrice(s);
    const card = el('div', `hr-card hr-bcard${sw ? ' on' : canSw ? ' can' : ''}`); card.id = 'pad_swap';
    card.appendChild(this.swapPicture());
    card.appendChild(el('b', 'hr-bname', this.tr('pad.swap')));
    card.appendChild(el('span', 'hr-bfx', this.tr('pad.swap.desc')));
    if (sw) card.appendChild(button('hr-buy active', this.tr('pad.owned'), 'buySwap', () => undefined, true));
    else card.appendChild(this.priceButton('buySwap', swapPrice(s), () => this.act.buySwap(), !canSw));
    if (this.act.fresh?.().has('swap')) markCue(card, this.tr('cue.tap'));
    grid.appendChild(card);
    e.appendChild(grid);
  }
  private priceButton(id: string, price: number, fn: () => void, disabled: boolean): HTMLButtonElement {
    const b = button('hr-buy', '', id, fn, disabled);
    b.appendChild(el('span', 'hr-coin')); b.appendChild(document.createTextNode(` ${price}`)); b.dataset['cost'] = `${price}`;
    return b;
  }
  /** the same icon the flight HUD shows, on its tinted disc */
  private picture(id: ItemId): HTMLElement {
    const cv = el('canvas', 'hr-bpic'); cv.width = PIC; cv.height = PIC;
    const c = cv.getContext('2d');
    if (c) {
      c.fillStyle = 'rgba(47,35,56,0.12)'; c.strokeStyle = ITEM_TINT[id]; c.lineWidth = 6;
      c.beginPath(); c.arc(PIC / 2, PIC / 2, PIC / 2 - 6, 0, Math.PI * 2); c.fill(); c.stroke();
      drawItemIcon(c, id, PIC / 2, PIC / 2, PIC * 0.32);
    }
    return cv;
  }
  private swapPicture(): HTMLElement {
    const cv = el('canvas', 'hr-bpic'); cv.width = PIC; cv.height = PIC;
    const c = cv.getContext('2d');
    if (c) {
      c.fillStyle = 'rgba(47,35,56,0.12)'; c.strokeStyle = '#ffcf3f'; c.lineWidth = 6;
      c.beginPath(); c.arc(PIC / 2, PIC / 2, PIC / 2 - 6, 0, Math.PI * 2); c.fill(); c.stroke();
      c.translate(PIC / 2, PIC / 2); c.lineCap = 'round'; c.lineJoin = 'round';
      const arrows = (): void => { c.beginPath(); c.moveTo(-28, -10); c.lineTo(28, -10); c.lineTo(14, -24); c.moveTo(28, 10); c.lineTo(-28, 10); c.lineTo(-14, 24); c.stroke(); };
      c.strokeStyle = '#2f2338'; c.lineWidth = 14; arrows(); c.strokeStyle = '#ffcf3f'; c.lineWidth = 7; arrows();
    }
    return cv;
  }
  remove(): void { this.el.remove(); }
}
