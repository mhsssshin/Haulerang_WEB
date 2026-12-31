// Ranking UI (ADR 0004). The Run Summary gets one short line, "Post this run's best throw? [Post] [Skip]"; Post opens
// the ranking panel with the nickname form next to the current Top 10, so the player sees where the run would land.
// Nothing is sent until a nickname is typed and Post pressed in that form; Skip (or just playing on) sends nothing.
// A run is posted or skipped once: the state is keyed by the Summary object, so redrawing the summary (an offer paid,
// a language change) or coming back to it never asks twice. Offline: only the local best is shown, no requests.
// Two metrics, both single-throw records: distance (m, all time or today's Daily Run) and coins from one throw (all
// time). The panel opened from READY has a big "Post to Ranking" button for the shown metric's record (all-time board):
// a record this session already posted to that board is never sent again from there, a failed post can be tried again,
// a higher record opens it anew. Each board locks on its own (BestPosts).
// It lives in a lazy chunk (ui/rankingEntry.ts), so it imports nothing at runtime from the entry chunk: the DOM helpers
// and the locale table come in through RankingHost.
import type { domButton, domEl } from './dom';
import type { LocaleKey } from '../game/data/locales';
import type { Summary } from '../game/meta/Run';
import { BestPosts, boardFor, boardKey, cleanNickname, cleanScore, DIST_ALL, formatScore, NICK_MAX, PostLedger, type Board, type Leaderboard, type LbEntry, type LockState, type Metric, type PostState, type TopResult } from '../leaderboard';

const TROPHY = '<svg viewBox="0 0 24 24"><path d="M7 3.5h10v5a5 5 0 0 1-10 0z" fill="#ffd23f" stroke="#4a2c16" stroke-width="1.6" stroke-linejoin="round"/><path d="M7 5.5H3.8c0 3 1.400 4.600 3.700 5M17 5.5h3.200c0 3-1.400 4.600-3.700 5" fill="none" stroke="#4a2c16" stroke-width="1.6" stroke-linecap="round"/><path d="M12 13.500v3.500M8.500 20.500h7l-.8-3.500H9.300z" fill="#c9783a" stroke="#4a2c16" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function trophy(cls = 'hr-ico'): HTMLElement {
  const s = document.createElement('span'); s.className = cls; s.setAttribute('aria-hidden', 'true'); s.innerHTML = TROPHY; return s;
}

export interface RankingHost {
  root: HTMLElement;
  lb: Leaderboard;
  /** the current language's text for a key (locales.ts) */
  tr(k: LocaleKey, p?: Record<string, string | number>): string;
  el: typeof domEl;
  button: typeof domButton;
  /** the player's record for a metric (whole metres of save.bestM, or save.stats.bestThrowCoins) */
  myBest(metric: Metric): number;
  /** remembered nickname (localStorage `haulerang.lb.nick`) */
  loadNick(): string;
  storeNick(n: string): void;
  /** the Run Summary is still showing this run (a late reply must not draw into another screen) */
  isCurrent(s: Summary): boolean;
  /** C3: today's UTC day number (the Daily Run board) */
  today(): number;
  /** a post started or finished: whoever shows the record's post state (the READY card) redraws */
  bestChanged?(): void;
}

/** what a post sends: a finished run's longest throw (from its summary) or a record (from READY) */
interface Target {
  /** the PostLedger key */
  key: object;
  score: number;
  board: Board;
  run: Summary | null;
}

export type BestState = LockState;

/** C3: a Daily Run posts to its day's board, every other run to the all-time board */
const boardOf = (s: Summary): Board => boardFor('dist', s.daily?.day ?? null);

export class RankingUi {
  private readonly posts = new PostLedger<object>();
  /** record posts from READY: one ledger key per board and score, dropped again when its POST fails */
  private readonly bestKeys = new Map<string, object>();
  /** what is on its way to, or already on, each board this session (from a summary or from READY) */
  private readonly locks = new BestPosts();
  private strip: HTMLElement | null = null;
  private stripFor: Summary | null = null;
  private panel: HTMLElement | null = null;
  /** what the open panel's form would post (null: plain table) */
  private panelFor: Target | null = null;
  /** the open panel offers to post the player's record (opened from READY, online) */
  private offerBest = false;
  private panelSeq = 0;
  private onPanelClose: (() => void) | null = null;
  /** what this session posted to each board, to mark the row in the table */
  private readonly mine = new Map<string, { nickname: string; score: number }>();
  /** the board the open panel shows (metric tabs; C3: Today / All time for distance) */
  private board: Board = DIST_ALL;
  /** the distance period last picked in the open panel */
  private today = false;

  constructor(private readonly h: RankingHost) {}

  private tr(k: LocaleKey, p?: Record<string, string | number>): string { return this.h.tr(k, p); }
  get panelOpen(): boolean { return this.panel !== null; }
  /** test/QA view of a run's post state */
  postState(s: Summary): string { return this.posts.peek(s)?.kind ?? 'none'; }

  private runTarget(s: Summary): Target { return { key: s, score: cleanScore(s.runBestM), board: boardOf(s), run: s }; }

  private best(metric: Metric): number { return cleanScore(this.h.myBest(metric)); }

  private bestTarget(metric: Metric): Target {
    const score = this.best(metric), board = boardFor(metric), id = `${boardKey(board)}:${score}`;
    let key = this.bestKeys.get(id);
    if (!key) { key = { id }; this.bestKeys.set(id, key); }
    this.posts.state(key, true, this.h.loadNick());
    return { key, score, board, run: null };
  }

  /** where the current record stands on its all-time board this session */
  bestState(metric: Metric = 'dist'): BestState { return this.locks.state(boardFor(metric), this.best(metric)); }

  /** a run worth posting, while online: ask; otherwise there is nothing to send (counts as skipped) */
  private stateOf(s: Summary): PostState {
    return this.posts.state(s, cleanScore(s.runBestM) > 0 && this.h.lb.online, this.h.loadNick());
  }

  // ── Run Summary line ──

  /** the line for this summary (rebuilt on every summary redraw, keeping the run's state) */
  summaryStrip(s: Summary): HTMLElement {
    const w = this.h.el('div', 'hr-lbstrip'); w.id = 'lbStrip';
    this.strip = w; this.stripFor = s;
    this.fillStrip(s);
    return w;
  }

  private fillStrip(s: Summary): void {
    const w = this.strip;
    if (!w || this.stripFor !== s) return;
    w.textContent = '';
    w.appendChild(trophy());
    const st = this.stateOf(s);
    w.className = `hr-lbstrip ${st.kind}`;
    const msg = st.kind === 'ask' ? this.askText(this.runTarget(s))
      : st.kind === 'sending' ? this.tr('lb.sending')
      : st.kind === 'sent' ? (st.rank !== null ? this.tr('lb.sentRank', { r: st.rank }) : this.tr('lb.sent'))
      : st.kind === 'failed' ? this.tr('lb.fail')
      : this.tr('lb.myBestDist', { n: formatScore('dist', this.best('dist')) });
    const m = this.h.el('div', 'hr-lbmsg', msg); m.id = 'lbMsg';
    w.appendChild(m);
    if (st.kind === 'ask') {
      w.appendChild(this.h.button('hr-btn hr-lbbtn hr-lbmain', this.tr('lb.submit'), 'lbPostOpen', () => this.open(undefined, s)));
      w.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.skip'), 'lbSkip', () => this.skip(s)));
    } else if (this.h.lb.online) {
      // offline: the local best is all there is, so no button that would only say "unavailable"
      w.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.view'), 'lbView', () => this.open()));
    }
  }

  private askText(t: Target): string {
    const coins = t.board.metric === 'throw';
    // no run: the player's all-time record from READY, not "this run's"
    const key: LocaleKey = t.run === null ? (coins ? 'lb.askBestThrow' : 'lb.askBestDist')
      : coins ? 'lb.askThrow' : t.board.day !== null ? 'lb.askDaily' : 'lb.askDist';
    return this.tr(key, { n: formatScore(t.board.metric, t.score) });
  }

  private skip(s: Summary): void { if (this.posts.skip(s)) this.fillStrip(s); }

  // ── panel: Top 20, or the post form beside the Top 10 ──

  /**
   * `onClose` runs once when Back is pressed; `post` opens the nickname form for that run. From READY (an `onClose` and
   * no run) the panel offers to post the shown metric's record, and `postBest` starts with the distance form open.
   */
  open(onClose?: () => void, post?: Summary, postBest = false): void {
    this.close();
    this.onPanelClose = onClose ?? null;
    const form = post && this.posts.peek(post)?.kind === 'ask' ? this.runTarget(post) : null;
    this.offerBest = !post && !!onClose && this.h.lb.online;
    // the Run Summary under it is hidden by CSS (#ui:has(#rankPanel) #summary), also when it is redrawn meanwhile
    const p = this.h.el('div', 'hr-panel hr-rank'); p.id = 'rankPanel';
    p.appendChild(this.h.el('h2', undefined, this.tr('lb.title')));
    // what is ranked, then (distance only) C3: Today (the Daily Run board) / All time. All hidden while the post form
    // is up: it posts to one board
    const metrics = this.h.el('div', 'hr-rankmetrics'); metrics.id = 'rankMetrics';
    metrics.appendChild(this.h.button('hr-btn alt hr-rankmetric', this.tr('lb.tabDist'), 'rankMetricDist', () => this.showBoard(boardFor('dist', this.today ? this.h.today() : null))));
    metrics.appendChild(this.h.button('hr-btn alt hr-rankmetric', this.tr('lb.tabThrow'), 'rankMetricThrow', () => this.showBoard(boardFor('throw'))));
    const sub = this.h.el('div', 'hr-ranksub'); sub.id = 'rankSub';
    const tabs = this.h.el('div', 'hr-ranktabs'); tabs.id = 'rankTabs';
    tabs.appendChild(this.h.button('hr-btn alt hr-ranktab', this.tr('lb.tabToday'), 'rankTabToday', () => this.showBoard(boardFor('dist', this.h.today()))));
    tabs.appendChild(this.h.button('hr-btn alt hr-ranktab', this.tr('lb.tabAll'), 'rankTabAll', () => this.showBoard(DIST_ALL)));
    const head = this.h.el('div', 'hr-rankhead'); head.appendChild(metrics); head.appendChild(sub); head.appendChild(tabs);
    p.appendChild(head);
    const body = this.h.el('div', 'hr-rankbody');
    const table = this.h.el('div', 'hr-rankwrap'); table.id = 'rankBody';
    table.appendChild(this.h.el('div', 'hr-rankmsg', this.tr('lb.loading')));
    body.appendChild(table);
    p.appendChild(body);
    const foot = this.h.el('div', 'hr-rankfoot');
    const best = this.h.el('div', 'hr-rankbest'); best.id = 'rankBest';
    foot.appendChild(best);
    foot.appendChild(this.h.button('hr-btn', this.tr('btn.back'), 'rankBack', () => this.close(true)));
    p.appendChild(foot);
    this.h.root.appendChild(p);
    this.panel = p;
    this.selectBoard(post ? boardOf(post) : DIST_ALL);
    const target = form ?? (postBest && this.offerBest && this.best('dist') > 0 && this.bestState() === 'open' ? this.bestTarget('dist') : null);
    if (target) this.showForm(target);
    this.syncBestButton();
    // the table loads in the background; the panel is usable (Back, the form) at once
    this.loadTable();
  }

  private loadTable(): void {
    const box = this.panel?.querySelector<HTMLElement>('#rankBody');
    if (!box) return;
    const seq = ++this.panelSeq, board = this.board;
    void this.h.lb.fetchTop(false, board).then((r) => { if (seq === this.panelSeq) this.fillTable(box, r, board, this.panelFor ? 10 : 20); });
  }

  /** the nickname form beside the table of the board it posts to */
  private showForm(t: Target): void {
    const p = this.panel, body = p?.querySelector('.hr-rankbody'), table = p?.querySelector('#rankBody');
    if (!p || !body || !table) return;
    p.querySelector('#lbForm')?.remove();
    this.panelFor = t;
    p.classList.add('posting');
    body.insertBefore(this.formCard(t), table);
    const input = p.querySelector<HTMLInputElement>('#lbNick');
    // desktop: straight into the field; touch keeps the keyboard closed until the player taps it
    if (input && !this.h.root.classList.contains('hr-mobile')) input.focus({ preventScroll: true });
  }

  /** the big button beside Back: post the shown metric's record. Gone while a form is up, "Posted!" once it is on the board */
  private syncBestButton(): void {
    const p = this.panel, foot = p?.querySelector('.hr-rankfoot');
    if (!p || !foot) return;
    p.querySelector('#lbPostBest')?.remove();
    const form = this.panelFor;
    const metric = this.board.metric;
    if (!this.offerBest || this.best(metric) <= 0 || (form && this.posts.peek(form.key)?.kind !== 'failed')) return;
    const st = this.bestState(metric);
    const label = this.tr(st === 'sent' ? 'lb.posted' : st === 'sending' ? 'lb.sending' : 'lb.postBest');
    const b = this.h.button('hr-btn hr-lbpost', label, 'lbPostBest', () => {
      this.selectBoard(boardFor(metric));
      this.showForm(this.bestTarget(metric));
      this.syncBestButton();
      this.loadTable();
    }, st !== 'open');
    foot.insertBefore(b, foot.querySelector('#rankBack'));
  }

  /** switch the open panel to another board */
  private showBoard(b: Board): void {
    if (!this.panel || this.panelFor) return;
    this.selectBoard(b);
    const box = this.panel.querySelector<HTMLElement>('#rankBody');
    if (!box) return;
    box.textContent = ''; box.appendChild(this.h.el('div', 'hr-rankmsg', this.tr('lb.loading')));
    this.syncBestButton();
    this.loadTable();
  }

  /** the tabs, the subtitle and "my best" for a board (the caller loads the table) */
  private selectBoard(b: Board): void {
    const p = this.panel;
    if (!p) return;
    this.board = b;
    const dist = b.metric === 'dist';
    if (dist) this.today = b.day !== null;
    p.querySelector('#rankMetricDist')?.classList.toggle('on', dist);
    p.querySelector('#rankMetricThrow')?.classList.toggle('on', !dist);
    p.querySelector('#rankTabToday')?.classList.toggle('on', b.day !== null);
    p.querySelector('#rankTabAll')?.classList.toggle('on', b.day === null);
    const tabs = p.querySelector<HTMLElement>('#rankTabs');
    if (tabs) tabs.style.display = dist ? '' : 'none';
    const sub = p.querySelector('#rankSub');
    if (sub) { sub.textContent = this.tr(!dist ? 'lb.subThrow' : b.day !== null ? 'lb.subDaily' : 'lb.subDist'); sub.classList.remove('sent'); }
    const best = p.querySelector('#rankBest');
    if (!best) return;
    best.textContent = '';
    if (!dist) best.appendChild(this.h.el('span', 'hr-coin'));
    const n = formatScore(b.metric, this.best(b.metric));
    best.appendChild(document.createTextNode(dist ? this.tr('lb.myBestDist', { n }) : ` ${this.tr('lb.myBestThrow', { n })}`));
  }

  private formCard(t: Target): HTMLElement {
    const st = this.posts.peek(t.key);
    const card = this.h.el('div', 'hr-lbform'); card.id = 'lbForm';
    const head = this.h.el('div', 'hr-lbhead'); head.appendChild(trophy());
    head.appendChild(this.h.el('div', 'hr-lbask', this.askText(t)));
    card.appendChild(head);
    const input = this.h.el('input', 'hr-lbnick'); input.id = 'lbNick';
    input.type = 'text'; input.maxLength = NICK_MAX; input.placeholder = this.tr('lb.nick');
    input.value = st && st.kind === 'ask' ? st.draft : '';
    input.setAttribute('autocomplete', 'nickname'); input.spellcheck = false; input.enterKeyHint = 'send';
    input.setAttribute('aria-label', this.tr('lb.nick'));
    const post = this.h.button('hr-btn hr-lbbtn', this.tr('lb.submit'), 'lbPost', () => this.post(t, input.value));
    const sync = (): void => { const cur = this.posts.peek(t.key); if (cur?.kind === 'ask') cur.draft = input.value; post.disabled = cleanNickname(input.value) === null; };
    // typing must never reach the throw button, pause (P) or mute (M)
    for (const ev of ['keydown', 'keyup', 'keypress'] as const) input.addEventListener(ev, (e) => {
      e.stopPropagation();
      if (ev === 'keydown' && (e as KeyboardEvent).key === 'Enter' && !post.disabled) { e.preventDefault(); this.post(t, input.value); }
    });
    input.addEventListener('pointerdown', (e) => e.stopPropagation());
    input.addEventListener('input', sync);
    sync();
    card.appendChild(input);
    const row = this.h.el('div', 'hr-lbrow');
    row.appendChild(post);
    row.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.skip'), 'lbSkipForm', () => { if (t.run) this.skip(t.run); this.close(true); }));
    card.appendChild(row);
    const note = this.h.el('div', 'hr-lbnote', this.tr('lb.notice')); note.id = 'lbNotice';
    card.appendChild(note);
    return card;
  }

  private fillTable(box: HTMLElement, r: TopResult, board: Board, max: number): void {
    if (!this.panel) return;
    box.textContent = '';
    if (!r.ok) { const m = this.h.el('div', 'hr-rankmsg off', this.tr('lb.offline')); m.id = 'rankOffline'; box.appendChild(m); return; }
    if (r.rows.length === 0) { const m = this.h.el('div', 'hr-rankmsg', this.tr('lb.empty')); m.id = 'rankEmpty'; box.appendChild(m); return; }
    box.appendChild(this.table(r.rows.slice(0, max), board));
  }

  private table(rows: readonly LbEntry[], board: Board): HTMLElement {
    const mine = this.mine.get(boardKey(board));
    const wrap = this.h.el('div', 'hr-ranktable'); wrap.id = 'rankTable';
    // two columns of ten so twenty rows fit a 16:9 screen without scrolling
    const cols = [rows.slice(0, 10), rows.slice(10, 20)].filter((c) => c.length > 0);
    let marked = false;
    cols.forEach((col, ci) => {
      const ol = this.h.el('ol', 'hr-rankcol');
      col.forEach((e, i) => {
        const n = ci * 10 + i + 1;
        const me = !marked && mine !== undefined && e.nickname === mine.nickname && e.score === mine.score;
        if (me) marked = true;
        const li = this.h.el('li', `hr-rankrow${n <= 3 ? ` top${n}` : ''}${me ? ' me' : ''}`);
        li.appendChild(this.h.el('span', 'hr-rankno', `${n}`));
        const name = this.h.el('span', 'hr-rankname', e.nickname);
        if (me) name.appendChild(this.h.el('em', undefined, this.tr('lb.you')));
        li.appendChild(name);
        const sc = this.h.el('span', 'hr-rankscore'), coins = board.metric === 'throw';
        if (coins) sc.appendChild(this.h.el('span', 'hr-coin'));
        sc.appendChild(document.createTextNode(`${coins ? ' ' : ''}${formatScore(board.metric, e.score)}`));
        li.appendChild(sc);
        ol.appendChild(li);
      });
      wrap.appendChild(ol);
    });
    return wrap;
  }

  private post(t: Target, raw: string): void {
    const nick = cleanNickname(raw);
    const { key, score, board, run } = t;
    // a record is not sent while (or after) the same score went up to that board from a summary
    if (!nick || (!run && this.locks.state(board, score) !== 'open') || !this.posts.claim(key)) return;   // once per run; empty names never leave the page
    const held = this.locks.claim(board, score);
    this.h.storeNick(nick);
    if (run) this.fillStrip(run);
    this.h.bestChanged?.();
    const form = this.panelFor?.key === key ? this.panel?.querySelector<HTMLElement>('#lbForm') : null;
    if (form) {
      form.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((b) => { b.disabled = true; });
      const btn = form.querySelector('#lbPost'); if (btn) btn.textContent = this.tr('lb.sending');
    }
    void this.h.lb.submitScore(nick, score, board).then(async (r) => {
      if (!r.ok) {
        this.posts.finish(key, { kind: 'failed' });
        if (held) this.locks.finish(board, score, false);
        if (!run) this.bestKeys.delete(`${boardKey(board)}:${score}`);   // the next press gets a fresh ledger entry: try again
        if (run && this.h.isCurrent(run)) this.fillStrip(run);
        this.h.bestChanged?.();
        if (this.panelFor?.key === key && this.panel) {
          const f = this.panel.querySelector('#lbForm');
          if (f) { f.textContent = ''; f.appendChild(trophy()); const m = this.h.el('div', 'hr-lbmsg failed', this.tr('lb.fail')); m.id = 'lbFormMsg'; f.appendChild(m); }
        }
        this.syncBestButton();
        return;
      }
      this.mine.set(boardKey(board), { nickname: nick, score });
      if (held) this.locks.finish(board, score, true);
      this.h.bestChanged?.();
      const top = await this.h.lb.fetchTop(true, board);
      const i = top.ok ? top.rows.findIndex((e) => e.nickname === nick && e.score === score) : -1;
      const rank = i >= 0 ? i + 1 : null;
      this.posts.finish(key, { kind: 'sent', rank });
      if (run && this.h.isCurrent(run)) this.fillStrip(run);
      // the open form turns into the full table with the new row marked
      if (this.panelFor?.key === key && this.panel) {
        this.panel.classList.remove('posting');
        this.panel.querySelector('#lbForm')?.remove();
        const sub = this.panel.querySelector('#rankSub');
        if (sub) { sub.textContent = rank !== null ? this.tr('lb.sentRank', { r: rank }) : this.tr('lb.sentOut'); sub.classList.add('sent'); }
        const box = this.panel.querySelector<HTMLElement>('#rankBody');
        this.panelSeq++;   // a slower first load of the Top 10 must not replace this table
        if (box) this.fillTable(box, top, board, 20);
        this.panelFor = null;
      }
      this.syncBestButton();
    });
  }

  /** `fromBack`: the player closed it (runs the opener's callback); otherwise a screen change took it away */
  close(fromBack = false): void {
    if (!this.panel) return;
    this.panel.remove(); this.panel = null; this.panelFor = null; this.offerBest = false; this.panelSeq++;
    const cb = this.onPanelClose; this.onPanelClose = null;
    if (fromBack && cb) cb();
  }

  /** the summary went away (throw again, workshop): forget the line; the per-run state stays with its Summary */
  dropStrip(): void { this.strip = null; this.stripFor = null; }
}
