// Ranking UI (ADR 0004). Lookup is open from anywhere: the READY card shows the distance Top 5, and the panel (READY or
// Run Summary) shows one board — Distance (m) / Best Throw, All time / Today. Posting happens only in the Run Summary,
// for the run that just ended and only for what that run itself did: its longest single throw (metres; the Daily Run's
// day board when it was one) and the most coins one caught throw of the run banked. A saved all-time best is never
// posted: the scores come from the run's Summary (runRecords).
// Each of the two records is posted at most once per run: the state is keyed by the Summary object, so redrawing the
// summary (an offer paid, a language change) or coming back to it never asks twice, and a new run starts fresh. A
// failed post is not retried (the table allows no UPDATE/DELETE, so no duplicates). Nothing is sent until a nickname is
// typed and Post pressed in the form. Offline: only the local best is shown, no requests.
// It lives in a lazy chunk (ui/rankingEntry.ts), so it imports nothing at runtime from the entry chunk: the DOM helpers
// and the locale table come in through RankingHost.
import type { domButton, domEl } from './dom';
import type { LocaleKey } from '../game/data/locales';
import type { Summary } from '../game/meta/Run';
import { boardFor, boardKey, cleanNickname, cleanScore, DIST_ALL, formatScore, NICK_MAX, PostLedger, runRecords, type Board, type Leaderboard, type LbEntry, type Metric, type PostState, type TopResult } from '../leaderboard';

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
  /** the player's record, for display only (whole metres of save.bestM, or save.stats.bestThrowCoins) — never posted */
  myBest(metric: Metric): number;
  /** remembered nickname (localStorage `haulerang.lb.nick`) */
  loadNick(): string;
  storeNick(n: string): void;
  /** the Run Summary is still showing this run (a late reply must not draw into another screen) */
  isCurrent(s: Summary): boolean;
  /** C3: today's UTC day number (the Daily Run board) */
  today(): number;
}

/** one record of the finished run that can be posted: its best throw (metres) or its best coin throw */
interface Target {
  /** the PostLedger key: the run's Summary, one shot per item and run */
  key: Summary;
  metric: Metric;
  score: number;
  board: Board;
}

/** C3: a Daily Run posts to its day's board, every other run to the all-time board */
const boardOf = (s: Summary): Board => boardFor('dist', s.daily?.day ?? null);

const METRICS: readonly Metric[] = ['dist', 'throw'];
const DIGIT_LABEL: Record<Metric, string> = { dist: 'Dist', throw: 'Throw' };

export class RankingUi {
  /** per run and per record: one post per Summary object, the run's own record only */
  private readonly posts: Record<Metric, PostLedger<Summary>> = { dist: new PostLedger<Summary>(), throw: new PostLedger<Summary>() };
  private strip: HTMLElement | null = null;
  private stripFor: Summary | null = null;
  private panel: HTMLElement | null = null;
  /** the summary the open panel belongs to (its run card is shown); null: a lookup-only panel */
  private run: Summary | null = null;
  /** what the open panel's nickname form would post (null: no form) */
  private panelFor: Target | null = null;
  private panelSeq = 0;
  private onPanelClose: (() => void) | null = null;
  /** what this session posted to each board, to mark the row in the table */
  private readonly mine = new Map<string, { nickname: string; score: number }>();
  /** coin throws already sent, as run:score — the run's miss summary must not offer one of them again */
  private readonly sentThrows = new Set<string>();
  /** the board the open panel shows (metric tabs; C3: Today / All time for distance) */
  private board: Board = DIST_ALL;
  /** the distance period last picked in the open panel */
  private today = false;

  constructor(private readonly h: RankingHost) {}

  private tr(k: LocaleKey, p?: Record<string, string | number>): string { return this.h.tr(k, p); }
  get panelOpen(): boolean { return this.panel !== null; }
  /** test/QA view of a run's post state, per record */
  postState(s: Summary): { dist: string; throw: string } {
    return { dist: this.posts.dist.peek(s)?.kind ?? 'none', throw: this.posts.throw.peek(s)?.kind ?? 'none' };
  }

  private runScore(s: Summary, metric: Metric): number { return cleanScore(metric === 'dist' ? s.distanceM : s.bestThrowCoins); }

  private target(s: Summary, metric: Metric): Target {
    return { key: s, metric, score: this.runScore(s, metric), board: metric === 'throw' ? boardFor('throw') : boardOf(s) };
  }

  /** the player's shown record (display only — it is never what a post sends) */
  private best(metric: Metric): number { return cleanScore(this.h.myBest(metric)); }

  /** a record of this run can still be posted while online and worth posting */
  private eligible(s: Summary, metric: Metric): boolean {
    if (metric === 'throw' && this.sentThrows.has(`${s.runId}:${this.runScore(s, metric)}`)) return false;
    return this.runScore(s, metric) > 0 && this.h.lb.online;
  }

  private stateOf(s: Summary, metric: Metric): PostState {
    return this.posts[metric].state(s, this.eligible(s, metric), this.h.loadNick());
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
    const st = { dist: this.stateOf(s, 'dist'), throw: this.stateOf(s, 'throw') };
    const pending = METRICS.filter((m) => st[m].kind === 'ask');
    const cls = pending.length > 0 ? 'ask'
      : st.dist.kind === 'sending' || st.throw.kind === 'sending' ? 'sending'
      : st.dist.kind === 'failed' || st.throw.kind === 'failed' ? 'failed'
      : st.dist.kind === 'sent' || st.throw.kind === 'sent' ? 'sent' : 'skipped';
    w.className = `hr-lbstrip ${cls}`;
    let msg: string;
    if (pending.length === 1) msg = this.askText(this.target(s, pending[0] as Metric));
    else if (pending.length > 1) msg = this.tr('lb.askRun');
    else if (cls === 'sending') msg = this.tr('lb.sending');
    else if (cls === 'failed') msg = this.tr('lb.fail');
    else if (cls === 'sent') {
      const sent = METRICS.map((m) => st[m]).filter((x): x is Extract<PostState, { kind: 'sent' }> => x.kind === 'sent');
      msg = sent.length === 1 && sent[0]?.rank !== null && sent[0]?.rank !== undefined ? this.tr('lb.sentRank', { r: sent[0].rank }) : this.tr('lb.sent');
    } else msg = this.tr('lb.myBestDist', { n: formatScore('dist', this.best('dist')) });
    const m = this.h.el('div', 'hr-lbmsg', msg); m.id = 'lbMsg';
    w.appendChild(m);
    if (pending.length > 0) {
      w.appendChild(this.h.button('hr-btn hr-lbbtn hr-lbmain', this.tr('lb.submit'), 'lbPostOpen', () => this.open(undefined, s)));
      w.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.skip'), 'lbSkip', () => this.skipRun(s)));
    } else if (this.h.lb.online) {
      // offline: the local best is all there is, so no button that would only say "unavailable"
      w.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.view'), 'lbView', () => this.open()));
    }
  }

  private askText(t: Target): string {
    const key: LocaleKey = t.metric === 'throw' ? 'lb.askThrow' : t.board.day !== null ? 'lb.askDaily' : 'lb.askDist';
    return this.tr(key, { n: formatScore(t.board.metric, t.score) });
  }

  /** Skip: neither record of this run is posted */
  private skipRun(s: Summary): void {
    const a = this.posts.dist.skip(s), b = this.posts.throw.skip(s);
    if (a || b) this.fillStrip(s);
  }

  // ── panel: Top 20 lookup, or this run's records beside the Top 10 ──

  /**
   * `onClose` runs once when Back is pressed. With `post` (a finished run's Summary) the panel shows that run's run
   * card — its own best throw and best coin throw, each with a one-shot Post that opens the nickname form; nothing of
   * the saved best is offered. Without it (from READY) the panel is lookup only.
   */
  open(onClose?: () => void, post?: Summary): void {
    this.close();
    this.onPanelClose = onClose ?? null;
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
    const card = post ? this.runCard(post) : null;
    this.run = card ? post ?? null : null;
    if (card) body.appendChild(card);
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
    // the table loads in the background; the panel is usable (Back, the run card) at once
    this.loadTable();
  }

  private loadTable(): void {
    const box = this.panel?.querySelector<HTMLElement>('#rankBody');
    if (!box) return;
    const seq = ++this.panelSeq, board = this.board;
    void this.h.lb.fetchTop(false, board).then((r) => { if (seq === this.panelSeq) this.fillTable(box, r, board, this.panelFor || this.run ? 10 : 20); });
  }

  /** the panel opened from a Run Summary: this run's own records, each posted at most once and on its own */
  private runCard(s: Summary): HTMLElement | null {
    const rows = runRecords(s);
    if (rows.length === 0) return null;
    const box = this.h.el('div', 'hr-lbrun'); box.id = 'lbRun';
    const head = this.h.el('div', 'hr-lbrunhead');
    head.appendChild(trophy());
    const title = this.h.el('span', undefined, this.tr('lb.runTitle')); title.id = 'lbRunTitle';
    head.appendChild(title);
    box.appendChild(head);
    for (const metric of METRICS) {
      if (rows.some((r) => r.metric === metric)) box.appendChild(this.runRow(this.target(s, metric)));
    }
    return box;
  }

  private runRow(t: Target): HTMLElement {
    const st = this.stateOf(t.key, t.metric);
    const row = this.h.el('div', `hr-lbrunrow ${st.kind}`); row.id = `lbRun${DIGIT_LABEL[t.metric]}`;
    row.appendChild(this.h.el('span', 'hr-lbrunlabel', this.tr(t.metric === 'dist' ? 'lb.runDist' : 'lb.runThrow')));
    const score = this.h.el('b', 'hr-lbrunscore');
    if (t.metric === 'throw') score.appendChild(this.h.el('span', 'hr-coin'));
    score.appendChild(document.createTextNode(`${t.metric === 'throw' ? ' ' : ''}${formatScore(t.metric, t.score)}`));
    row.appendChild(score);
    if (st.kind === 'ask') {
      row.appendChild(this.h.button('hr-btn hr-lbbtn hr-lbrunpost', this.tr('lb.submit'), `lbPost${DIGIT_LABEL[t.metric]}`, () => this.openForm(t)));
    } else if (st.kind === 'sending') {
      row.appendChild(this.h.el('span', 'hr-lbrunstate', this.tr('lb.sending')));
    } else if (st.kind === 'sent') {
      const done = this.h.el('span', 'hr-lbrunstate done', this.tr('lb.posted')); done.id = `lbDone${DIGIT_LABEL[t.metric]}`;
      row.appendChild(done);
    } else if (st.kind === 'failed') {
      row.appendChild(this.h.el('span', 'hr-lbrunstate failed', this.tr('lb.fail')));
    }
    return row;
  }

  /** swap the run card for the updated one (a record just went up) */
  private redrawRun(s: Summary): void {
    if (this.run !== s || !this.panel) return;
    const old = this.panel.querySelector('#lbRun');
    const card = old ? this.runCard(s) : null;
    if (old && card) old.replaceWith(card);
  }

  /** the nickname form for one record of this run, beside the table of the board it posts to */
  private openForm(t: Target): void {
    if (!this.panel || this.panelFor) return;
    this.selectBoard(t.board);
    this.showForm(t);
    this.loadTable();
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

  /** switch the open panel to another board */
  private showBoard(b: Board): void {
    if (!this.panel || this.panelFor) return;
    this.selectBoard(b);
    const box = this.panel.querySelector<HTMLElement>('#rankBody');
    if (!box) return;
    box.textContent = ''; box.appendChild(this.h.el('div', 'hr-rankmsg', this.tr('lb.loading')));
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
    const st = this.posts[t.metric].peek(t.key);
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
    const sync = (): void => { const cur = this.posts[t.metric].peek(t.key); if (cur?.kind === 'ask') cur.draft = input.value; post.disabled = cleanNickname(input.value) === null; };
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
    row.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.skip'), 'lbSkipForm', () => {
      if (this.posts[t.metric].skip(t.key) && this.h.isCurrent(t.key)) this.fillStrip(t.key);
      this.close(true);
    }));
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
    // twenty rows as two columns of ten so they fit a 16:9 screen; a shorter table (the run card's Top 10, the form's
    // Top 10) splits in half, two columns of five, so the panel never scrolls
    const half = rows.length > 10 ? 10 : Math.ceil(rows.length / 2);
    const cols = [rows.slice(0, half), rows.slice(half)].filter((c) => c.length > 0);
    let marked = false;
    cols.forEach((col, ci) => {
      const ol = this.h.el('ol', 'hr-rankcol');
      const start = ci === 0 ? 0 : half;
      col.forEach((e, i) => {
        const n = start + i + 1;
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
    // once per run and record; empty names never leave the page
    if (!nick || !this.posts[t.metric].claim(t.key)) return;
    this.h.storeNick(nick);
    if (this.h.isCurrent(t.key)) this.fillStrip(t.key);
    const form = this.panelFor === t ? this.panel?.querySelector<HTMLElement>('#lbForm') : null;
    if (form) {
      form.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((b) => { b.disabled = true; });
      const btn = form.querySelector('#lbPost'); if (btn) btn.textContent = this.tr('lb.sending');
    }
    void this.h.lb.submitScore(nick, t.score, t.board).then(async (r) => {
      if (!r.ok) {
        this.posts[t.metric].finish(t.key, { kind: 'failed' });
        if (this.h.isCurrent(t.key)) this.fillStrip(t.key);
        if (this.panelFor === t && this.panel) {
          const f = this.panel.querySelector('#lbForm');
          if (f) { f.textContent = ''; f.appendChild(trophy()); const m = this.h.el('div', 'hr-lbmsg failed', this.tr('lb.fail')); m.id = 'lbFormMsg'; f.appendChild(m); }
        }
        return;
      }
      this.mine.set(boardKey(t.board), { nickname: nick, score: t.score });
      if (t.metric === 'throw') this.sentThrows.add(`${t.key.runId}:${t.score}`);
      const top = await this.h.lb.fetchTop(true, t.board);
      const i = top.ok ? top.rows.findIndex((e) => e.nickname === nick && e.score === t.score) : -1;
      const rank = i >= 0 ? i + 1 : null;
      this.posts[t.metric].finish(t.key, { kind: 'sent', rank });
      if (this.h.isCurrent(t.key)) this.fillStrip(t.key);
      // the open form turns back into the run card (this record now posted) and the full table with the new row marked
      if (this.panelFor === t && this.panel) {
        this.panel.classList.remove('posting');
        this.panel.querySelector('#lbForm')?.remove();
        const sub = this.panel.querySelector('#rankSub');
        if (sub) { sub.textContent = rank !== null ? this.tr('lb.sentRank', { r: rank }) : this.tr('lb.sentOut'); sub.classList.add('sent'); }
        const box = this.panel.querySelector<HTMLElement>('#rankBody');
        this.panelSeq++;   // a slower first load of the Top 10 must not replace this table
        if (box) this.fillTable(box, top, t.board, this.run ? 10 : 20);
        this.panelFor = null;
        this.redrawRun(t.key);
      }
    });
  }

  /** `fromBack`: the player closed it (runs the opener's callback); otherwise a screen change took it away */
  close(fromBack = false): void {
    if (!this.panel) return;
    this.panel.remove(); this.panel = null; this.panelFor = null; this.run = null; this.panelSeq++;
    const cb = this.onPanelClose; this.onPanelClose = null;
    if (fromBack && cb) cb();
  }

  /** the summary went away (throw again, workshop): forget the line; the per-run state stays with its Summary */
  dropStrip(): void { this.strip = null; this.stripFor = null; }
}
