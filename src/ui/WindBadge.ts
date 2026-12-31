// The bottom-left wind badge (READY only) and the forecast it opens: today's wind, what it does, up to four marks along
// the next throw and the tip. A DOM button, so a tap on it never starts a throw.
import { domEl as el, domButton as button } from './dom';
import { drawFooterArrow, icon } from '../render/Forecast';
import { TUNING } from '../game/data/tuning';
import type { WindView } from '../render/Renderer';

/** canvas pixels per CSS px of the little icons (crisp on a 2× screen) */
const RES = 2;

function picture(w: number, h: number): { e: HTMLCanvasElement; c: CanvasRenderingContext2D | null } {
  const e = el('canvas'); e.width = w * RES; e.height = h * RES;
  const c = e.getContext('2d');
  c?.scale(RES, RES);
  return { e, c };
}

export class WindBadge {
  private readonly badge: HTMLButtonElement;
  private readonly label = el('span');
  private readonly arrow = picture(46, 30);
  private readonly pop = el('div', 'hr-windpop');
  private view: WindView | null = null;
  private shown = '';
  private open = false;

  constructor(root: HTMLElement) {
    this.badge = button('hr-windbadge', '', 'windBadge', () => this.toggle(!this.open));
    this.badge.setAttribute('aria-expanded', 'false');
    this.badge.appendChild(this.label); this.badge.appendChild(this.arrow.e);
    this.badge.style.display = 'none';
    this.pop.id = 'windPopover'; this.pop.style.display = 'none';
    this.pop.addEventListener('pointerdown', (e) => e.stopPropagation());
    root.appendChild(this.badge); root.appendChild(this.pop);
    // a tap anywhere else closes it; the tap itself goes on to whatever it hit
    window.addEventListener('pointerdown', (e) => {
      const at = e.target as Node;
      if (this.open && !this.badge.contains(at) && !this.pop.contains(at)) this.toggle(false);
    }, true);
    window.addEventListener('resize', () => { if (this.open) requestAnimationFrame(() => this.place()); });
  }

  /** every frame: null hides both (in flight, under a panel); redrawn only when what it says changed */
  update(view: WindView | null, name: string): void {
    this.view = view;
    if (!view) {
      if (this.badge.style.display !== 'none') { this.toggle(false); this.badge.style.display = 'none'; }
      return;
    }
    this.badge.style.display = '';
    this.dodge();
    const key = JSON.stringify([name, view]);
    if (key === this.shown) return;
    this.shown = key;
    this.label.textContent = name;
    const c = this.arrow.c;
    if (c) { c.clearRect(0, 0, 46, 30); drawFooterArrow(c, view.wind, 23, 15); }
    if (this.open) this.fill();
  }

  /** the popover is open (the canvas keeps its pull tip out from under it) */
  get isOpen(): boolean { return this.open; }

  /** bottom left, unless the button bar reaches that far (long labels, small phones): then just above it */
  private dodge(): void {
    const root = this.badge.parentElement, bar = document.getElementById('readyBar');
    if (!root) return;
    const b = bar?.getBoundingClientRect(), upright = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
    const hit = !upright && !!b && b.width > 0 && this.badge.getBoundingClientRect().right + 4 > b.left;
    const bottom = hit && b ? `${Math.round(root.getBoundingClientRect().bottom - b.top + 6)}px` : '';
    if (this.badge.style.bottom !== bottom) this.badge.style.bottom = bottom;
  }

  private toggle(on: boolean): void {
    this.open = on && !!this.view;
    this.badge.setAttribute('aria-expanded', `${this.open}`);
    this.pop.style.display = this.open ? '' : 'none';
    if (this.open) this.fill();
  }

  private fill(): void {
    const v = this.view;
    if (!v) return;
    this.pop.textContent = '';
    this.pop.appendChild(el('div', 'hr-wtitle', v.title));
    this.pop.appendChild(el('div', 'hr-weffect', v.effect));
    const row = el('div', 'hr-wmarks');
    for (const m of v.marks) {
      const cell = el('span', 'hr-wmark'), pic = picture(40, 40);
      if (pic.c) icon(pic.c, m.type, 20, 20, 16, 0, m.type === 'sea' ? m.dir : 1);
      cell.appendChild(pic.e);
      cell.appendChild(el('span', undefined, `${Math.round(m.x / TUNING.pxPerM)} m`));
      row.appendChild(cell);
    }
    if (v.marks.length > 0) this.pop.appendChild(row);
    this.pop.appendChild(el('div', 'hr-wtip', v.tip));
    this.place();
  }

  /** opens upwards from the badge; an upright phone's stage is a thin strip, so there it sits wholly above the stage */
  private place(): void {
    const root = this.badge.parentElement;
    if (!root) return;
    const box = root.getBoundingClientRect(), b = this.badge.getBoundingClientRect(), upright = window.innerHeight > window.innerWidth;
    this.pop.style.left = `${Math.max(4, b.left - box.left)}px`;
    // wide enough to reach the button bar: it stands on the bar instead of the badge
    const bar = document.getElementById('readyBar')?.getBoundingClientRect();
    const over = !upright && !!bar && bar.width > 0 && this.pop.getBoundingClientRect().right > bar.left;
    this.pop.style.bottom = `${box.bottom - (upright ? box.top : over && bar ? Math.min(b.top, bar.top) : b.top) + 6}px`;
  }
}
