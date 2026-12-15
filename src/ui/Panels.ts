// DOM panels over the canvas (ARCHITECTURE §5: crisp text at DPR 1, equal-size button rows via one class):
// the Run Summary (PRD §11), the Workshop shell (filled in by T12) and the READY Workshop button.
import { t, type LocaleKey } from '../game/data/locales';
import type { LocaleId, UpgradeId } from '../game/data/ids';
import type { Summary } from '../game/meta/Run';
import { upgradeCost } from '../game/meta/Economy';

export interface PanelActions { throwAgain(): void; openWorkshop(focus?: UpgradeId): void; closeWorkshop(): void }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
/** buttons never pass a press to the throw input and drop focus so Space cannot re-click them */
function button(cls: string, label: string, id: string, fn: () => void): HTMLButtonElement {
  const b = el('button', cls, label); b.type = 'button'; b.id = id;
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); fn(); });
  return b;
}

export class Panels {
  private summaryEl: HTMLElement | null = null;
  private workshopEl: HTMLElement | null = null;
  readonly workshopBtn: HTMLButtonElement;

  constructor(private readonly root: HTMLElement, private readonly locale: LocaleId, private readonly act: PanelActions) {
    this.workshopBtn = button('hr-btn alt hr-float', this.tr('btn.workshop'), 'workshopBtn', () => act.openWorkshop());
    this.workshopBtn.style.right = '6.5%'; this.workshopBtn.style.bottom = '2.4%';
    this.workshopBtn.style.display = 'none';
    root.appendChild(this.workshopBtn);
  }

  private tr(k: LocaleKey, p?: Record<string, string | number>): string { return t(this.locale, k, p); }

  showReadyButton(on: boolean): void { this.workshopBtn.style.display = on ? '' : 'none'; }

  showSummary(s: Summary, levels: Readonly<Record<UpgradeId, number>>): void {
    this.hideSummary();
    const p = el('div', 'hr-panel'); p.id = 'summary';
    p.appendChild(el('h2', undefined, this.tr('summary.title')));
    const big = el('div', 'hr-big', `+${s.runBank}`); big.id = 'sumBank'; p.appendChild(big);
    p.appendChild(el('div', undefined, this.tr('summary.banked'))).style.fontSize = '1.8em';
    const rows = el('div', 'hr-rows');
    const row = (k: LocaleKey, v: string, id: string): void => { rows.appendChild(el('span', undefined, this.tr(k))); const b = el('b', undefined, v); b.id = id; rows.appendChild(b); };
    row('summary.dropped', `${s.dropped}`, 'sumDropped');
    row('summary.bestStreak', `${s.bestStreak}`, 'sumStreak');
    row('summary.distance', this.tr('hud.metres', { n: Math.round(s.distanceM) }), 'sumDist');
    p.appendChild(rows);
    const cause = el('div', 'hr-cause', this.tr(s.cause.key, s.cause.params)); cause.id = 'sumCause'; p.appendChild(cause);
    const goal = el('div', 'hr-goal', s.nextGoal
      ? this.tr('summary.nextGoal', { name: this.tr(s.nextGoal.nameKey as LocaleKey), m: s.nextGoal.atM, left: s.nextGoal.toGoM })
      : this.tr('summary.allRelics', { m: Math.round(s.runBestM) }));
    goal.id = 'sumGoal'; p.appendChild(goal);
    if (s.affordable.length > 0) {
      const chips = el('div', 'hr-chips'); chips.id = 'sumBuy';
      chips.appendChild(el('span', undefined, this.tr('summary.canBuy')));
      for (const id of s.affordable.slice(0, 3)) {
        chips.appendChild(button('hr-chip', `${this.tr(`upgrade.${id}` as LocaleKey)} · ${upgradeCost(id, levels[id]) ?? ''}`, `buy_${id}`, () => this.act.openWorkshop(id)));
      }
      p.appendChild(chips);
    }
    const r = el('div', 'hr-btnrow');
    r.appendChild(button('hr-btn', this.tr('btn.throwAgain'), 'btnAgain', () => this.act.throwAgain()));
    r.appendChild(button('hr-btn alt', this.tr('btn.workshop'), 'btnWorkshop', () => this.act.openWorkshop()));
    p.appendChild(r);
    this.root.appendChild(p);
    this.summaryEl = p;
  }
  hideSummary(): void { this.summaryEl?.remove(); this.summaryEl = null; }

  /** Workshop shell: the upgrade cards arrive with T12 */
  showWorkshop(coins: number): HTMLElement {
    this.hideWorkshop();
    const p = el('div', 'hr-panel'); p.id = 'workshop';
    p.appendChild(el('h2', undefined, this.tr('workshop.title')));
    const w = el('div', 'hr-big', `${coins}`); w.id = 'wsCoins'; p.appendChild(w);
    const body = el('div'); body.id = 'wsBody'; p.appendChild(body);
    const r = el('div', 'hr-btnrow');
    r.appendChild(button('hr-btn', this.tr('btn.back'), 'btnBack', () => this.act.closeWorkshop()));
    p.appendChild(r);
    this.root.appendChild(p);
    this.workshopEl = p;
    return body;
  }
  hideWorkshop(): void { this.workshopEl?.remove(); this.workshopEl = null; }
}
