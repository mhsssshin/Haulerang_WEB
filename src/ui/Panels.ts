// DOM panels over the canvas (ARCHITECTURE §5: crisp text at DPR 1, equal-size button rows via one class):
// the Run Summary (PRD §11) and the READY Workshop button. The Workshop itself is ui/Workshop.ts.
import { t, type LocaleKey } from '../game/data/locales';
import type { LocaleId } from '../game/data/ids';
import type { Summary } from '../game/meta/Run';
import { adButton } from './AdUi';

export interface PanelActions {
  throwAgain(): void; openWorkshop(): void;
  /** READY: the daily orders panel (T16) */
  openOrders(): void;
  /** READY: the boomerang shop */
  openBoomerangs(): void;
  /** a miss summary: watch a rewarded ad to keep the streak (B2) */
  rescue(): void;
  /** READY: the online ranking (ADR 0004) */
  openRanking(): void;
  /** E11 */
  openCodex(): void;
  /** READY: start today's Daily Run (C3) */
  startDaily(): void;
  /** READY: take the orchard coins that grew while away (offlineProgress) */
  claimOffline(): void;
  /** the ranking strip for this throw, placed above the button row (null = none) */
  summaryExtra?(s: Summary): HTMLElement | null;
}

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
  readonly workshopBtn: HTMLButtonElement;
  readonly ordersBtn: HTMLButtonElement;
  readonly boomBtn: HTMLButtonElement;
  /** E11: the codex (from CODEX_MIN_THROWS lifetime throws) */
  readonly codexBtn: HTMLButtonElement;
  readonly rankBtn: HTMLButtonElement;
  /** C3: top left under the distance HUD, only while today's Daily Run is on offer */
  readonly dailyBtn: HTMLButtonElement;
  /** offlineProgress: a compact claim pill under the top-centre chips, only while coins wait on READY */
  readonly offlineBtn: HTMLButtonElement;
  private offlineCoins = 0;
  /** READY bar, bottom right next to pause/mute: Orders + Workshop in one flex row (never overlap) */
  private readonly bar: HTMLElement;
  private ordersDone = 0;

  constructor(private readonly root: HTMLElement, public locale: LocaleId, private readonly act: PanelActions) {
    this.bar = el('div', 'hr-readybar'); this.bar.id = 'readyBar'; this.bar.style.display = 'none';
    this.ordersBtn = button('hr-btn alt hr-float', '', 'ordersBtn', () => act.openOrders());
    this.workshopBtn = button('hr-btn alt hr-float', this.tr('btn.workshop'), 'workshopBtn', () => act.openWorkshop());
    this.boomBtn = button('hr-btn alt hr-float', this.tr('btn.boomerangs'), 'boomerangBtn', () => act.openBoomerangs());
    this.rankBtn = button('hr-btn alt hr-float hr-rankbtn', this.tr('btn.ranking'), 'rankBtn', () => act.openRanking());
    this.codexBtn = button('hr-btn alt hr-float', this.tr('btn.codex'), 'codexBtn', () => act.openCodex());
    this.bar.appendChild(this.codexBtn); this.bar.appendChild(this.rankBtn); this.bar.appendChild(this.ordersBtn); this.bar.appendChild(this.boomBtn); this.bar.appendChild(this.workshopBtn);
    root.appendChild(this.bar);
    this.dailyBtn = button('hr-btn hr-float hr-dailybtn', this.tr('daily.btn'), 'dailyBtn', () => act.startDaily());
    this.dailyBtn.style.display = 'none';
    root.appendChild(this.dailyBtn);
    this.offlineBtn = button('hr-btn alt hr-float hr-offline', '', 'offlineBtn', () => act.claimOffline());
    this.offlineBtn.style.display = 'none';
    root.appendChild(this.offlineBtn);
    this.relabel();
  }

  private tr(k: LocaleKey, p?: Record<string, string | number>): string { return t(this.locale, k, p); }

  /** language changed: relabel the READY button (open panels are rebuilt by the caller) */
  relabel(): void { this.codexBtn.textContent = this.tr('btn.codex'); this.rankBtn.textContent = this.tr('btn.ranking'); this.boomBtn.textContent = this.tr('btn.boomerangs'); this.workshopBtn.textContent = this.tr('btn.workshop'); this.dailyBtn.textContent = this.tr('daily.btn'); this.ordersBtn.textContent = this.tr('btn.orders', { d: this.ordersDone }); this.offlineBtn.textContent = this.tr('offline.claim', { n: this.offlineCoins }); }
  setOrdersDone(n: number): void { this.ordersDone = n; this.relabel(); }
  /** 0 hides the pill */
  showOffline(coins: number): void { this.offlineCoins = coins; this.offlineBtn.style.display = coins > 0 ? '' : 'none'; this.relabel(); }

  /** `canBuy`: a red dot on the Workshop button while an upgrade is affordable; `canBuyBoom` the same for a new boomerang */
  /** `nudge` (A1): no upgrade bought yet and one is affordable → the button pulses under a "upgrade → farther" tag.
   *  `evolve`: the button whose shop holds a card that just became affordable speaks up ("TAP TO EVOLVE!") */
  showReadyButton(on: boolean, canBuy = false, canBuyBoom = false, nudge = false, daily = false, codex = false, evolve: 'workshop' | 'boom' | null = null): void {
    for (const [b, k] of [[this.workshopBtn, 'workshop'], [this.boomBtn, 'boom']] as const) {
      const say = evolve === k && !(k === 'workshop' && nudge); // the first-upgrade tag already speaks there
      b.classList.toggle('hr-say', say);
      if (say) b.dataset.say = this.tr('cue.tap'); else delete b.dataset.say;
    }
    this.codexBtn.style.display = codex ? '' : 'none';
    this.dailyBtn.style.display = on && daily ? '' : 'none';
    this.boomBtn.classList.toggle('hr-dot', canBuyBoom); this.bar.style.display = on ? '' : 'none'; this.workshopBtn.classList.toggle('hr-dot', canBuy);
    this.workshopBtn.classList.toggle('hr-nudge', nudge);
    if (nudge) this.workshopBtn.dataset.nudge = this.tr('nudge.firstUpgrade'); else delete this.workshopBtn.dataset.nudge;
  }

  /** the one screen every throw ends on: what happened, this throw's metres and coins, the ranking line, the buttons.
   *  `adsOff`: the rescue button (a rewarded ad) is shown disabled with a note */
  showSummary(s: Summary, adsOff = false): void {
    this.hideSummary();
    const caught = s.caught === true;
    const p = el('div', `hr-panel hr-sum ${caught ? 'win' : 'lose'}`); p.id = 'summary';
    // the title bar is the result: CATCH! / PERFECT!, or in one line why it was missed
    const title = el('h2', undefined, caught ? this.tr(s.perfect ? 'summary.perfect' : 'summary.catch') : s.cause ? this.tr(s.cause.key, s.cause.params) : '');
    title.id = caught ? 'sumTitle' : 'sumCause';
    p.appendChild(title);
    const score = el('div', 'hr-score');
    const box = (cls: string, cap: LocaleKey, value: string, id: string, coin: boolean): void => {
      const c = el('div', `hr-scorebox ${cls}`);
      c.appendChild(el('span', 'hr-cap', this.tr(cap)));
      const line = el('div', 'hr-scoreline');
      if (coin) line.appendChild(el('span', 'hr-coin'));
      const b = el('b', undefined, value); b.id = id; line.appendChild(b);
      c.appendChild(line); score.appendChild(c);
    };
    box('dist', 'summary.distance', this.tr('hud.metres', { n: Math.round(s.distanceM) }), 'sumDist', false);
    if (caught) box('coins', 'summary.coins', `+${s.coins ?? 0}`, 'sumCoins', true);
    else box(s.dropped > 0 ? 'lost' : 'lost none', s.dropped > 0 ? 'summary.lost' : 'summary.noneLost', `${s.dropped}`, 'sumDropped', true);
    p.appendChild(score);
    // one small line, only when there is something to say
    const notes: Array<[string, string]> = [];
    if (caught) {
      if ((s.streak ?? 0) > 1) notes.push(['sumStreak', this.tr('summary.streakLine', { n: s.streak ?? 0 })]);
      if ((s.combo ?? 1) > 1) notes.push(['sumCombo', this.tr('summary.comboLine', { n: s.combo ?? 1 })]);
    } else {
      if (s.runBank > 0) notes.push(['sumRun', this.tr('summary.runBank', { n: s.runBank })]);
      if (s.starter) notes.push(['sumStarter', this.tr('summary.starter', { n: s.starter })]);
      if (s.saved?.length) notes.push(['sumSaved', this.tr('item.saved', { items: s.saved.map((i) => this.tr(`pad.${i}` as LocaleKey)).join(', ') })]);
    }
    if (notes.length) {
      const sub = el('div', 'hr-sumsub'); sub.id = 'sumSub';
      for (const [id, text] of notes) { const n = el('span', undefined, text); n.id = id; sub.appendChild(n); }
      p.appendChild(sub);
    }
    const extra = this.act.summaryExtra?.(s);
    if (extra) p.appendChild(extra);
    const r = el('div', 'hr-btnrow');
    // AGENTS §6: the ad button and its non-ad alternative share one class (size, font, colour)
    if (s.rescue) r.appendChild(adButton('hr-btn', this.tr('ad.tag'), this.tr('btn.rescue'), 'btnRescue', () => this.act.rescue(), adsOff));
    r.appendChild(button('hr-btn', this.tr('btn.throwAgain'), 'btnAgain', () => this.act.throwAgain()));
    const shop = button(`hr-btn alt hr-second${s.affordable.length ? ' hr-dot' : ''}`, this.tr('btn.workshop'), 'btnWorkshop', () => this.act.openWorkshop());
    r.appendChild(shop);
    p.appendChild(r);
    if (s.rescue && adsOff) { const n = el('div', 'hr-note', this.tr('ad.off')); n.id = 'adNote'; p.appendChild(n); }
    this.root.appendChild(p);
    this.summaryEl = p;
  }
  hideSummary(): void { this.summaryEl?.remove(); this.summaryEl = null; }
}
