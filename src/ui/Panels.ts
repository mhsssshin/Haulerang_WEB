// DOM panels over the canvas (ARCHITECTURE §5: crisp text at DPR 1, equal-size button rows via one class):
// the Run Summary (PRD §11) and the READY Workshop button. The Workshop itself is ui/Workshop.ts.
import { TIERS } from '../game/data/altitude';
import { t, type LocaleKey } from '../game/data/locales';
import type { LocaleId, UpgradeId } from '../game/data/ids';
import type { Summary } from '../game/meta/Run';
import type { SummaryHook } from '../game/meta/Goals';
import { upgradePrice } from '../game/meta/Economy';
import { adButton } from './AdUi';
import { icon } from './icons';

export interface PanelActions {
  throwAgain(): void; openWorkshop(focus?: UpgradeId): void;
  /** READY: the daily orders panel (T16) */
  openOrders(): void;
  /** READY: the boomerang shop */
  openBoomerangs(): void;
  /** the summary's one rewarded offer (AGENTS §6): ad, coin alternative, or decline */
  offer(choice: 'ad' | 'coins' | 'decline'): void;
  /** READY: the online ranking (ADR 0004) */
  openRanking(): void;
  /** E11 */
  openCodex(): void;
  /** READY: start today's Daily Run (C3) */
  startDaily(): void;
  /** READY: take the orchard coins that grew while away (offlineProgress) */
  claimOffline(): void;
  /** B3: the session milestone line in the summary's title bar (null = nothing to say) */
  sessionNote?(): string | null;
  /** E27: the summary's one "why one more run" line (null = none) */
  hook?(s: Summary): SummaryHook | null;
  /** E27: the retry hint says "tap" on a touch device */
  mobile?(): boolean;
  /** the ranking strip for this run, placed above the button row (null = none) */
  summaryExtra?(s: Summary): HTMLElement | null;
  /** UPU 2: the goal bar was skipped (hidden for the rest of this visit; the goal still counts and pays) */
  questHidden?(): boolean;
  skipQuest?(): void;
  /** the cost perk: what the summary's chips charge */
  costMul?(): number;
  /** cards that just became affordable (meta/BuyCue) */
  fresh?(): ReadonlySet<string>;
}
/** what the offer row shows; cooldownEndMs is on performance.now()'s clock */
export type OfferView =
  | { kind: 'fetch'; dropped: number; adReward: number; price: number; canPay: boolean; cooldownEndMs: number; adsOff: boolean }
  | { kind: 'doubleRun'; runBank: number; adsOff: boolean };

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
  private timer: number | null = null;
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

  showSummary(s: Summary, levels: Readonly<Record<UpgradeId, number>>, offer: OfferView | null = null): void {
    this.hideSummary();
    const p = el('div', 'hr-panel hr-sum'); p.id = 'summary';
    const title = el('h2', undefined, this.tr('summary.title'));
    const session = this.act.sessionNote?.();
    if (session) { const note = el('span', 'hr-saved', session); note.id = 'sumSession'; title.appendChild(note); } // B3: title bar too, no extra row
    // UPU 3 item 4: pinned to the title bar's right end, out of the flow
    if (s.wayPct !== undefined) {
      const flight = el('span', 'hr-flight');
      if (s.first) { const b = el('span', 'hr-first', this.tr('summary.firstFlight')); b.id = 'sumFirst'; flight.appendChild(b); }
      const w = el('span', 'hr-way', this.tr('summary.way', { p: s.wayPct.toFixed(1) })); w.id = 'sumWay'; flight.appendChild(w);
      title.appendChild(flight);
    }
    p.appendChild(title);
    // E27: one line — what waits in the next run, and that one press gets there
    const hookRow = el('div', 'hr-hook'); hookRow.id = 'sumHook';
    const h = this.act.hook?.(s) ?? null;
    if (h?.kind === 'carry') { // E25: the items the next throw starts with
      const note = el('b', undefined, this.tr('item.saved', { items: h.items.map((i) => this.tr(`pad.${i}` as LocaleKey)).join(', ') })); note.id = 'sumSaved'; hookRow.appendChild(note);
    } else if (h) {
      const name = this.tr(`upgrade.${h.id}` as LocaleKey);
      hookRow.appendChild(el('b', undefined, this.tr(h.left === 0 ? 'goal.upgradeReady' : 'goal.upgrade', { name, lv: h.toLevel, n: h.left })));
    }
    // two or more item names fill the row by themselves
    if (!(h?.kind === 'carry' && h.items.length > 1)) hookRow.appendChild(el('span', undefined, this.tr(this.act.mobile?.() ? 'summary.retryTouch' : 'summary.retry')));
    p.appendChild(hookRow);
    // what the run earned (big), then what happened (three tiles)
    const top = el('div', 'hr-sumtop');
    const bank = el('div', `hr-bank${s.runBank > 0 ? '' : ' none'}`);
    const cap = el('span', 'hr-cap', s.starter ? this.tr('summary.starter', { n: s.starter }) : this.tr(s.treasure ? 'summary.treasure' : 'summary.banked')); cap.id = 'sumBankCap';
    bank.appendChild(cap);
    const line = el('div', 'hr-bankline'); line.appendChild(el('span', 'hr-coin'));
    const big = el('b', 'hr-big', `+${s.runBank}`); big.id = 'sumBank'; line.appendChild(big);
    if (s.tier && s.tier.best > 0) { // IMPROVEMENTS E17 ⑤: the best altitude tier (a record says so), beside the banked coins — no extra row, 844×390 fits
      const nm = (k: number): string => this.tr((TIERS[k]?.nameKey ?? 'tier.ground') as LocaleKey);
      const tl = el('span', `hr-tierline${s.tier.isNew ? ' new' : ''}`, s.tier.isNew ? this.tr('summary.tierNew', { run: nm(s.tier.run) }) : this.tr('summary.tier', { best: nm(s.tier.best) }));
      tl.id = 'sumTier'; line.appendChild(tl);
    }
    bank.appendChild(line);
    top.appendChild(bank);
    const tiles = el('div', 'hr-tiles');
    const tile = (k: LocaleKey, v: string, id: string): void => { const c = el('div', 'hr-tile'); const b = el('b', undefined, v); b.id = id; c.appendChild(b); c.appendChild(el('span', 'hr-cap', this.tr(k))); tiles.appendChild(c); };
    tile('summary.distance', this.tr('hud.metres', { n: Math.round(s.distanceM) }), 'sumDist');
    tile('summary.bestStreak', `${s.bestStreak}`, 'sumStreak');
    if ((s.bestCombo ?? 1) > 1) { // the run's best catch combo, on the streak tile's caption (no extra tile: 844×390 fits)
      const cap = tiles.lastElementChild?.querySelector('.hr-cap');
      if (cap) { cap.textContent = this.tr('summary.combo', { n: s.bestCombo ?? 1 }); cap.id = 'sumCombo'; }
    }
    tile('summary.dropped', `${s.dropped}`, 'sumDropped');
    top.appendChild(tiles); p.appendChild(top);
    // UPU 2: one headline of how it ended, then why and what to do about it on a second, smaller line
    const why = el('div', 'hr-why'); why.appendChild(icon('bulb'));
    const txt = el('div');
    if (s.end) { const end = el('div', 'hr-cause', this.tr(s.end.key, s.end.params)); end.id = 'sumEnd'; txt.appendChild(end); }
    const sub = el('div', 'hr-tip');
    const cause = el('b', undefined, this.tr(s.cause.key, s.cause.params)); cause.id = 'sumCause'; sub.appendChild(cause);
    sub.appendChild(document.createTextNode(' · '));
    const tip = el('span', undefined, this.tr(s.cause.key.replace('cause.', 'tip.') as LocaleKey)); tip.id = 'sumTip'; sub.appendChild(tip);
    txt.appendChild(sub);
    why.appendChild(txt); p.appendChild(why);
    const goalBox = el('div', 'hr-goalbox'); goalBox.appendChild(icon('star'));
    const gt = el('div', 'hr-goaltext');
    const ms = s.nextMilestone ?? null;
    const goal = el('div', 'hr-goal', ms ? this.tr('summary.nextMilestone', { m: ms.atM, coins: ms.coins, left: ms.toGoM }) : s.nextGoal
      ? this.tr('summary.nextGoal', { name: this.tr(s.nextGoal.nameKey as LocaleKey), m: s.nextGoal.atM, left: s.nextGoal.toGoM })
      : this.tr('summary.allRelics', { m: Math.round(s.runBestM) }));
    goal.id = 'sumGoal'; gt.appendChild(goal);
    if (ms || s.nextGoal) {
      const bar = el('div', 'hr-obar'), fill = el('div', 'hr-ofill');
      const frac = ms ? 1 - ms.toGoM / Math.max(1, ms.atM - ms.fromM) : s.nextGoal ? 1 - s.nextGoal.toGoM / s.nextGoal.atM : 0;
      fill.style.width = `${Math.round(100 * Math.max(0.02, Math.min(1, frac)))}%`;
      bar.appendChild(fill); gt.appendChild(bar);
    }
    if (s.today && s.today.todayM > 0) { // today's distance record, and the reason to come back
      const v = s.today, m = Math.round(v.todayM), when = this.tr(v.yesterday ? 'dist.yesterday' : 'dist.lastDay');
      const line = el('div', 'hr-tomorrow', v.prevM <= 0 ? this.tr('dist.sumFirst', { m })
        : v.beaten ? this.tr('dist.sumRecord', { m, d: Math.max(1, Math.round(v.todayM - v.prevM)) })
          : this.tr('dist.sumShort', { m, d: Math.max(1, Math.ceil(v.prevM - v.todayM)), when }));
      line.id = 'sumToday'; gt.appendChild(line);
    }
    if (s.tomorrow) { // C2: what tomorrow's visit brings (first day, or the day before a strip gift)
      const tm = s.tomorrow;
      const line = el('div', 'hr-tomorrow', tm.gift
        ? this.tr('summary.tomorrowGift', { n: tm.coins, d: tm.day, trail: this.tr(`trail.${tm.gift}` as LocaleKey) })
        : this.tr('summary.tomorrow', { n: tm.coins, d: tm.day }));
      line.id = 'sumTomorrow'; gt.appendChild(line);
    }
    goalBox.appendChild(gt); p.appendChild(goalBox);
    // UPU 2: below both boxes, so that on touch with the ranking question they still share one row
    const quest = this.questRow(s);
    if (quest) p.appendChild(quest);
    if (s.affordable.length > 0) {
      const chips = el('div', 'hr-chips'); chips.id = 'sumBuy';
      const fresh = this.act.fresh?.();
      const news = s.affordable.filter((id) => fresh?.has(`up:${id}`));
      const lead = el('span', news.length ? 'hr-evolead' : undefined, this.tr(news.length ? 'cue.tap' : 'summary.canBuy'));
      if (news.length) lead.prepend(icon('finger'));
      chips.appendChild(lead);
      // the news first: only three chips fit
      for (const id of [...news, ...s.affordable.filter((x) => !news.includes(x))].slice(0, 3)) {
        const b = button('hr-chip', '', `buy_${id}`, () => this.act.openWorkshop(id));
        b.appendChild(icon(id)); b.appendChild(document.createTextNode(` ${this.tr(`upgrade.${id}` as LocaleKey)} `));
        b.appendChild(el('span', 'hr-coin')); b.appendChild(document.createTextNode(` ${upgradePrice(levels, id, this.act.costMul?.() ?? 1) ?? ''}`));
        if (news.includes(id)) b.classList.add('hr-dot');
        chips.appendChild(b);
      }
      p.appendChild(chips);
    }
    if (offer) p.appendChild(this.offerRow(offer));
    const extra = this.act.summaryExtra?.(s);
    if (extra) p.appendChild(extra);
    const r = el('div', 'hr-btnrow');
    r.appendChild(button('hr-btn', this.tr('btn.throwAgain'), 'btnAgain', () => this.act.throwAgain()));
    r.appendChild(button('hr-btn alt', this.tr('btn.workshop'), 'btnWorkshop', () => this.act.openWorkshop()));
    p.appendChild(r);
    this.root.appendChild(p);
    this.summaryEl = p;
  }
  hideSummary(): void { this.summaryEl?.remove(); this.summaryEl = null; this.stopTimer(); }

  /** UPU 2: the big goal bar — the reward paid this run and the goal in progress; Skip puts it away */
  private questRow(s: Summary): HTMLElement | null {
    const q = s.quest ?? null, paid = s.questPaid ?? 0;
    if ((!q && !paid) || this.act.questHidden?.()) return null;
    const box = el('div', 'hr-quest'); box.id = 'sumQuest';
    const main = el('div', 'hr-qmain');
    if (paid) { const d = el('div', 'hr-qpaid', this.tr('quest.paid', { n: paid })); d.id = 'sumQuestPaid'; main.appendChild(d); }
    if (q) {
      const head = el('div', 'hr-qhead');
      head.appendChild(el('b', undefined, this.tr('quest.title', { m: q.distanceM })));
      const reward = el('span', 'hr-qreward', this.tr('quest.reward', { n: q.coins })); reward.id = 'sumQuestReward'; head.appendChild(reward);
      main.appendChild(head);
      const bar = el('div', 'hr-qbar'), fill = el('div', 'hr-qfill');
      fill.style.width = `${Math.round(100 * Math.max(0.02, q.frac))}%`;
      const label = el('span', 'hr-qnum', this.tr('quest.progress', { p: q.progressM, t: q.distanceM })); label.id = 'sumQuestNum';
      bar.appendChild(fill); bar.appendChild(label); main.appendChild(bar);
    }
    box.appendChild(main);
    box.appendChild(button('hr-btn alt hr-qskip', this.tr('quest.skip'), 'questSkip', () => { this.act.skipQuest?.(); box.remove(); }));
    return box;
  }

  private stopTimer(): void { if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; } }

  /** ad button + its non-ad alternatives: one class, so identical size, font and colour; shown at once */
  private offerRow(o: OfferView): HTMLElement {
    const wrap = el('div'); wrap.id = 'offer';
    const row = el('div', 'hr-offer');
    const tag = this.tr('ad.tag');
    if (o.kind === 'fetch') {
      const ad = adButton('hr-btn', tag, this.tr('offer.fetchAd', { n: o.adReward }), 'offerAd', () => this.act.offer('ad'), o.adsOff);
      row.appendChild(ad);
      row.appendChild(button('hr-btn', this.tr('offer.fetchCoins', { p: o.price }), 'offerCoins', () => this.act.offer('coins')));
      (row.lastChild as HTMLButtonElement).disabled = !o.canPay;
      row.appendChild(button('hr-btn', this.tr('offer.leave'), 'offerSkip', () => this.act.offer('decline')));
      // Fetch cooldown: a visible timer on the ad button until it is ready again
      const tick = (): void => {
        const left = Math.max(0, Math.ceil((o.cooldownEndMs - performance.now()) / 1000));
        if (o.adsOff) return;
        if (left > 0) {
          ad.disabled = true;
          const m = Math.floor(left / 60), s = `${left % 60}`.padStart(2, '0');
          ad.lastChild && (ad.lastChild.textContent = this.tr('ad.readyIn', { t: `${m}:${s}` }));
        } else { ad.disabled = false; ad.lastChild && (ad.lastChild.textContent = this.tr('offer.fetchAd', { n: o.adReward })); this.stopTimer(); }
      };
      tick();
      if (!o.adsOff && o.cooldownEndMs > performance.now()) this.timer = window.setInterval(tick, 250);
    } else {
      row.appendChild(adButton('hr-btn', tag, this.tr('offer.doubleAd', { n: o.runBank }), 'offerAd', () => this.act.offer('ad'), o.adsOff));
      row.appendChild(button('hr-btn', this.tr('offer.continue'), 'offerSkip', () => this.act.offer('decline')));
    }
    wrap.appendChild(row);
    if (o.adsOff) { const n = el('div', 'hr-note', this.tr('ad.off')); n.id = 'adNote'; wrap.appendChild(n); }
    return wrap;
  }
  /** the offer was used or declined: drop the row, keep the summary */
  clearOffer(): void { this.stopTimer(); document.getElementById('offer')?.remove(); }

}
