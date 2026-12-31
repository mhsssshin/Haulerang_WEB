// The "current ranking" card on READY (ADR 0004 amendment 2026-12-30): the all-time distance Top 5 and the player's
// own longest throw, visible before every throw. It stays slim: the coin board is a tab in the panel. Part of the lazy ranking chunk, so like ui/Leaderboard.ts it imports nothing at runtime
// from the entry chunk. It only reads (the same cached Top 20 GET as the panel) and never shows an error: offline or a
// failed load leaves the local best alone.
// Only the title and the big "Post Score" button under the list take presses. The card and its rows are
// pointer-events: none (leaderboard.css), so a press or a pull-back that starts on them still reaches the canvas and
// throws. The button shows online once there is a best throw, and opens the panel with the nickname form up; once that
// best is posted a small "posted" line replaces it.
import type { domButton, domEl } from './dom';
import type { LocaleKey } from '../game/data/locales';
import type { BestState } from './Leaderboard';
import { cleanScore, DIST_ALL, formatScore, LB_CACHE_MS, type Leaderboard, type LbEntry, type Metric } from '../leaderboard';

export const CARD_TOP = 5;

export interface RankingCardHost {
  root: HTMLElement;
  lb: Leaderboard;
  tr(k: LocaleKey, p?: Record<string, string | number>): string;
  el: typeof domEl;
  button: typeof domButton;
  /** the player's record for a metric: whole metres, or coins from one throw */
  myBest(metric: Metric): number;
  loadNick(): string;
  /** the full ranking panel, under the same rules as the READY button; `postBest` opens it on the nickname form */
  openRanking(postBest?: boolean): void;
  /** has this session posted (or is it posting) the current record? */
  bestState(metric?: Metric): BestState;
  now(): number;
}

export class RankingCard {
  private readonly box: HTMLElement;
  private readonly head: HTMLButtonElement;
  private readonly body: HTMLElement;
  private readonly post: HTMLButtonElement;
  private readonly done: HTMLElement;
  private visible = false;
  private pending = false;
  /** the last good reply (null: none yet, or the last load failed) */
  private rows: readonly LbEntry[] | null = null;
  private failedAt: number | null = null;

  constructor(private readonly h: RankingCardHost) {
    this.box = h.el('div', 'hr-rankcard'); this.box.id = 'rankCard'; this.box.style.display = 'none';
    this.head = h.button('hr-rcardhead', '', 'rankCardOpen', () => h.openRanking());
    this.body = h.el('div', 'hr-rcardbody');
    // outside the body: the body's text is the card's content, the button is an action
    this.post = h.button('hr-rcardpost', '', 'rankCardPost', () => h.openRanking(true));
    this.post.style.display = 'none';
    // once the best is posted there is nothing to press: one small line takes the button's place
    this.done = h.el('div', 'hr-rcarddone'); this.done.id = 'rankCardDone';
    this.done.style.display = 'none';
    this.box.appendChild(this.head); this.box.appendChild(this.body); this.box.appendChild(this.post); this.box.appendChild(this.done);
    h.root.appendChild(this.box);
  }

  /** called on every READY / overlay / language change: redraws, and asks for rows when the cache has run out */
  show(on: boolean): void {
    this.visible = on;
    this.box.style.display = on ? '' : 'none';
    if (!on) return;
    void this.load();
    this.draw();
  }

  /** a post started or finished while the card is up */
  redraw(): void { if (this.visible) this.draw(); }

  /** one request at a time; after a failure nothing is asked again for the cache period */
  private async load(): Promise<void> {
    if (this.pending || !this.h.lb.online) return;
    if (this.failedAt !== null && this.h.now() - this.failedAt < LB_CACHE_MS) return;
    this.pending = true;
    const r = await this.h.lb.fetchTop(false, DIST_ALL);
    this.pending = false;
    this.rows = r.ok ? r.rows : null;
    this.failedAt = r.ok ? null : this.h.now();
    if (this.visible) this.draw();
  }

  private draw(): void {
    const online = this.h.lb.online, rows = online ? this.rows : null;
    this.head.textContent = this.h.tr(rows?.length ? 'lb.top5Dist' : 'lb.title');
    this.body.textContent = '';
    // nicknames are not accounts: the best row carrying the remembered name is taken as the player's
    const nick = this.h.loadNick();
    const mine = rows && nick ? rows.findIndex((e) => e.nickname === nick) : -1;
    if (rows && rows.length > 0) {
      const ol = this.h.el('ol', 'hr-rcardlist');
      rows.slice(0, CARD_TOP).forEach((e, i) => {
        const li = this.h.el('li', `hr-rcardrow${i === mine ? ' me' : ''}`);
        li.appendChild(this.h.el('span', 'hr-rcardno', `${i + 1}`));
        li.appendChild(this.h.el('span', 'hr-rcardname', e.nickname));
        const score = this.h.el('span', 'hr-rcardscore');
        score.appendChild(this.h.el('span', undefined, formatScore('dist', e.score)));
        li.appendChild(score);
        ol.appendChild(li);
      });
      this.body.appendChild(ol);
    } else if (rows) {
      this.body.appendChild(this.h.el('div', 'hr-rcardmsg', this.h.tr('lb.empty')));
    } else if (online && this.pending) {
      this.body.appendChild(this.h.el('div', 'hr-rcardmsg', this.h.tr('lb.loading')));
    }
    const best = this.h.el('div', 'hr-rcardmine');
    const longest = cleanScore(this.h.myBest('dist'));
    best.appendChild(this.h.el('span', undefined, this.h.tr('lb.myBestDist', { n: formatScore('dist', longest) })));
    if (mine >= 0) best.appendChild(this.h.el('b', undefined, this.h.tr('lb.place', { r: mine + 1 })));
    this.body.appendChild(best);
    const can = online && longest > 0, st = this.h.bestState('dist');
    this.post.style.display = can && st !== 'sent' ? '' : 'none';
    this.post.textContent = this.h.tr(st === 'sending' ? 'lb.sending' : 'lb.postScore');
    this.post.disabled = st !== 'open';
    this.done.style.display = can && st === 'sent' ? '' : 'none';
    this.done.textContent = this.h.tr('lb.posted');
  }
}
