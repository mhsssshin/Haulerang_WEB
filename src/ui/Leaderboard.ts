// Ranking UI (ADR 0004). The Run Summary gets one short line, "Post +N to the ranking? [Post] [Skip]"; Post opens the
// ranking panel with the nickname form next to the current Top 10, so the player sees where the run would land.
// Nothing is sent until a nickname is typed and Post pressed in that form; Skip (or just playing on) sends nothing.
// A run is posted or skipped once: the state is keyed by the Summary object, so redrawing the summary (an offer paid,
// a language change) or coming back to it never asks twice. Offline: only the local best is shown, no requests.
// It lives in a lazy chunk (ui/rankingEntry.ts), so it imports nothing at runtime from the entry chunk: the DOM helpers
// and the locale table come in through RankingHost.
import type { domButton, domEl } from './dom';
import type { LocaleKey } from '../game/data/locales';
import type { Summary } from '../game/meta/Run';
import { ALL_TIME, cleanNickname, cleanScore, NICK_MAX, PostLedger, type Board, type Leaderboard, type LbEntry, type PostState, type TopResult } from '../leaderboard';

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
  /** save.stats.bestRunBank: the offline fallback and the "my best" line */
  myBest(): number;
  /** remembered nickname (localStorage `haulerang.lb.nick`) */
  loadNick(): string;
  storeNick(n: string): void;
  /** the Run Summary is still showing this run (a late reply must not draw into another screen) */
  isCurrent(s: Summary): boolean;
  /** C3: today's UTC day number (the Daily Run board) */
  today(): number;
}

/** C3: a Daily Run posts to its day's board, every other run to the all-time board */
const boardOf = (s: Summary): Board => (s.daily ? { mode: 'daily', day: s.daily.day } : ALL_TIME);

export class RankingUi {
  private readonly posts = new PostLedger<Summary>();
  private strip: HTMLElement | null = null;
  private stripFor: Summary | null = null;
  private panel: HTMLElement | null = null;
  /** the run whose form is in the open panel (null: plain table) */
  private panelFor: Summary | null = null;
  private panelSeq = 0;
  private onPanelClose: (() => void) | null = null;
  /** what this session posted, to mark the row in the table */
  private mine: { nickname: string; score: number } | null = null;
  /** the board the open panel shows (C3: Today / All time tabs) */
  private board: Board = ALL_TIME;

  constructor(private readonly h: RankingHost) {}

  private tr(k: LocaleKey, p?: Record<string, string | number>): string { return this.h.tr(k, p); }
  get panelOpen(): boolean { return this.panel !== null; }
  /** test/QA view of a run's post state */
  postState(s: Summary): string { return this.posts.peek(s)?.kind ?? 'none'; }

  /** a run worth posting, while online: ask; otherwise there is nothing to send (counts as skipped) */
  private stateOf(s: Summary): PostState {
    return this.posts.state(s, cleanScore(s.runBank) > 0 && this.h.lb.online, this.h.loadNick());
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
    const msg = st.kind === 'ask' ? this.tr(s.daily ? 'lb.askDaily' : 'lb.ask', { n: cleanScore(s.runBank) })
      : st.kind === 'sending' ? this.tr('lb.sending')
      : st.kind === 'sent' ? (st.rank !== null ? this.tr('lb.sentRank', { r: st.rank }) : this.tr('lb.sent'))
      : st.kind === 'failed' ? this.tr('lb.fail')
      : this.tr('lb.myBest', { n: this.h.myBest() });
    const m = this.h.el('div', 'hr-lbmsg', msg); m.id = 'lbMsg';
    w.appendChild(m);
    if (st.kind === 'ask') {
      w.appendChild(this.h.button('hr-btn hr-lbbtn', this.tr('lb.submit'), 'lbPostOpen', () => this.open(undefined, s)));
      w.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.skip'), 'lbSkip', () => this.skip(s)));
    } else if (this.h.lb.online) {
      // offline: the local best is all there is, so no button that would only say "unavailable"
      w.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.view'), 'lbView', () => this.open()));
    }
  }

  private skip(s: Summary): void { if (this.posts.skip(s)) this.fillStrip(s); }

  // ── panel: Top 20, or the post form beside the Top 10 ──

  /** `onClose` runs once when Back is pressed; `post` opens the nickname form for that run */
  open(onClose?: () => void, post?: Summary): void {
    this.close();
    this.onPanelClose = onClose ?? null;
    const form = post && this.posts.peek(post)?.kind === 'ask' ? post : null;
    this.panelFor = form;
    // the Run Summary under it is hidden by CSS (#ui:has(#rankPanel) #summary), also when it is redrawn meanwhile
    const p = this.h.el('div', `hr-panel hr-rank${form ? ' posting' : ''}`); p.id = 'rankPanel';
    p.appendChild(this.h.el('h2', undefined, this.tr('lb.title')));
    this.board = post ? boardOf(post) : ALL_TIME;
    const sub = this.h.el('div', 'hr-ranksub', this.tr(this.board.mode === 'daily' ? 'lb.subDaily' : 'lb.sub')); sub.id = 'rankSub';
    // C3: Today (the Daily Run board) / All time; hidden while the post form is up (it posts to its run's board)
    const tabs = this.h.el('div', 'hr-ranktabs'); tabs.id = 'rankTabs';
    const tab = (b: Board, key: LocaleKey, id: string): HTMLButtonElement => {
      const t = this.h.button(`hr-btn alt hr-ranktab${this.board.mode === b.mode ? ' on' : ''}`, this.tr(key), id, () => this.showBoard(b));
      return t;
    };
    tabs.appendChild(tab({ mode: 'daily', day: this.h.today() }, 'lb.tabToday', 'rankTabToday'));
    tabs.appendChild(tab(ALL_TIME, 'lb.tabAll', 'rankTabAll'));
    const head = this.h.el('div', 'hr-rankhead'); head.appendChild(sub); head.appendChild(tabs);
    p.appendChild(head);
    const body = this.h.el('div', 'hr-rankbody');
    const table = this.h.el('div', 'hr-rankwrap'); table.id = 'rankBody';
    table.appendChild(this.h.el('div', 'hr-rankmsg', this.tr('lb.loading')));
    if (form) body.appendChild(this.formCard(form));
    body.appendChild(table);
    p.appendChild(body);
    const foot = this.h.el('div', 'hr-rankfoot');
    const best = this.h.el('div', 'hr-rankbest'); best.id = 'rankBest';
    best.appendChild(this.h.el('span', 'hr-coin')); best.appendChild(document.createTextNode(` ${this.tr('lb.myBest', { n: this.h.myBest() })}`));
    foot.appendChild(best);
    foot.appendChild(this.h.button('hr-btn', this.tr('btn.back'), 'rankBack', () => this.close(true)));
    p.appendChild(foot);
    this.h.root.appendChild(p);
    this.panel = p;
    const seq = ++this.panelSeq;
    // the table loads in the background; the panel is usable (Back, the form) at once
    void this.h.lb.fetchTop(false, this.board).then((r) => { if (seq === this.panelSeq) this.fillTable(table, r, form ? 10 : 20); });
    if (form) {
      const input = p.querySelector<HTMLInputElement>('#lbNick');
      // desktop: straight into the field; touch keeps the keyboard closed until the player taps it
      if (input && !this.h.root.classList.contains('hr-mobile')) input.focus({ preventScroll: true });
    }
  }

  /** C3: switch the open panel's table to another board */
  private showBoard(b: Board): void {
    const p = this.panel;
    if (!p || this.panelFor) return;
    this.board = b;
    p.querySelector('#rankTabToday')?.classList.toggle('on', b.mode === 'daily');
    p.querySelector('#rankTabAll')?.classList.toggle('on', b.mode !== 'daily');
    const sub = p.querySelector('#rankSub');
    if (sub) { sub.textContent = this.tr(b.mode === 'daily' ? 'lb.subDaily' : 'lb.sub'); sub.classList.remove('sent'); }
    const box = p.querySelector<HTMLElement>('#rankBody');
    if (!box) return;
    box.textContent = ''; box.appendChild(this.h.el('div', 'hr-rankmsg', this.tr('lb.loading')));
    const seq = ++this.panelSeq;
    void this.h.lb.fetchTop(false, b).then((r) => { if (seq === this.panelSeq) this.fillTable(box, r, 20); });
  }

  private formCard(s: Summary): HTMLElement {
    const st = this.posts.peek(s);
    const card = this.h.el('div', 'hr-lbform'); card.id = 'lbForm';
    const head = this.h.el('div', 'hr-lbhead'); head.appendChild(trophy());
    head.appendChild(this.h.el('div', 'hr-lbask', this.tr(s.daily ? 'lb.askDaily' : 'lb.ask', { n: cleanScore(s.runBank) })));
    card.appendChild(head);
    const input = this.h.el('input', 'hr-lbnick'); input.id = 'lbNick';
    input.type = 'text'; input.maxLength = NICK_MAX; input.placeholder = this.tr('lb.nick');
    input.value = st && st.kind === 'ask' ? st.draft : '';
    input.setAttribute('autocomplete', 'nickname'); input.spellcheck = false; input.enterKeyHint = 'send';
    input.setAttribute('aria-label', this.tr('lb.nick'));
    const post = this.h.button('hr-btn hr-lbbtn', this.tr('lb.submit'), 'lbPost', () => this.post(s, input.value));
    const sync = (): void => { const cur = this.posts.peek(s); if (cur?.kind === 'ask') cur.draft = input.value; post.disabled = cleanNickname(input.value) === null; };
    // typing must never reach the throw button, pause (P) or mute (M)
    for (const ev of ['keydown', 'keyup', 'keypress'] as const) input.addEventListener(ev, (e) => {
      e.stopPropagation();
      if (ev === 'keydown' && (e as KeyboardEvent).key === 'Enter' && !post.disabled) { e.preventDefault(); this.post(s, input.value); }
    });
    input.addEventListener('pointerdown', (e) => e.stopPropagation());
    input.addEventListener('input', sync);
    sync();
    card.appendChild(input);
    const row = this.h.el('div', 'hr-lbrow');
    row.appendChild(post);
    row.appendChild(this.h.button('hr-btn alt hr-lbbtn', this.tr('lb.skip'), 'lbSkipForm', () => { this.skip(s); this.close(true); }));
    card.appendChild(row);
    const note = this.h.el('div', 'hr-lbnote', this.tr('lb.notice')); note.id = 'lbNotice';
    card.appendChild(note);
    return card;
  }

  private fillTable(box: HTMLElement, r: TopResult, max: number): void {
    if (!this.panel) return;
    box.textContent = '';
    if (!r.ok) { const m = this.h.el('div', 'hr-rankmsg off', this.tr('lb.offline')); m.id = 'rankOffline'; box.appendChild(m); return; }
    if (r.rows.length === 0) { const m = this.h.el('div', 'hr-rankmsg', this.tr('lb.empty')); m.id = 'rankEmpty'; box.appendChild(m); return; }
    box.appendChild(this.table(r.rows.slice(0, max)));
  }

  private table(rows: readonly LbEntry[]): HTMLElement {
    const wrap = this.h.el('div', 'hr-ranktable'); wrap.id = 'rankTable';
    // two columns of ten so twenty rows fit a 16:9 screen without scrolling
    const cols = [rows.slice(0, 10), rows.slice(10, 20)].filter((c) => c.length > 0);
    let marked = false;
    cols.forEach((col, ci) => {
      const ol = this.h.el('ol', 'hr-rankcol');
      col.forEach((e, i) => {
        const n = ci * 10 + i + 1;
        const me = !marked && this.mine !== null && e.nickname === this.mine.nickname && e.score === this.mine.score;
        if (me) marked = true;
        const li = this.h.el('li', `hr-rankrow${n <= 3 ? ` top${n}` : ''}${me ? ' me' : ''}`);
        li.appendChild(this.h.el('span', 'hr-rankno', `${n}`));
        const name = this.h.el('span', 'hr-rankname', e.nickname);
        if (me) name.appendChild(this.h.el('em', undefined, this.tr('lb.you')));
        li.appendChild(name);
        const sc = this.h.el('span', 'hr-rankscore'); sc.appendChild(this.h.el('span', 'hr-coin')); sc.appendChild(document.createTextNode(` ${e.score.toLocaleString('en-US')}`));
        li.appendChild(sc);
        ol.appendChild(li);
      });
      wrap.appendChild(ol);
    });
    return wrap;
  }

  private post(s: Summary, raw: string): void {
    const nick = cleanNickname(raw);
    if (!nick || !this.posts.claim(s)) return;   // once per run; empty names never leave the page
    const score = cleanScore(s.runBank), board = boardOf(s);
    this.h.storeNick(nick);
    this.fillStrip(s);
    const form = this.panelFor === s ? this.panel?.querySelector<HTMLElement>('#lbForm') : null;
    if (form) {
      form.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((b) => { b.disabled = true; });
      const btn = form.querySelector('#lbPost'); if (btn) btn.textContent = this.tr('lb.sending');
    }
    void this.h.lb.submitScore(nick, score, board).then(async (r) => {
      if (!r.ok) {
        this.posts.finish(s, { kind: 'failed' });
        if (this.h.isCurrent(s)) this.fillStrip(s);
        if (this.panelFor === s && this.panel) {
          const f = this.panel.querySelector('#lbForm');
          if (f) { f.textContent = ''; f.appendChild(trophy()); const m = this.h.el('div', 'hr-lbmsg failed', this.tr('lb.fail')); m.id = 'lbFormMsg'; f.appendChild(m); }
        }
        return;
      }
      this.mine = { nickname: nick, score };
      const top = await this.h.lb.fetchTop(true, board);
      const i = top.ok ? top.rows.findIndex((e) => e.nickname === nick && e.score === score) : -1;
      const rank = i >= 0 ? i + 1 : null;
      this.posts.finish(s, { kind: 'sent', rank });
      if (this.h.isCurrent(s)) this.fillStrip(s);
      // the open form turns into the full table with the new row marked
      if (this.panelFor === s && this.panel) {
        this.panel.classList.remove('posting');
        this.panel.querySelector('#lbForm')?.remove();
        const sub = this.panel.querySelector('#rankSub');
        if (sub) { sub.textContent = rank !== null ? this.tr('lb.sentRank', { r: rank }) : this.tr('lb.sentOut'); sub.classList.add('sent'); }
        const box = this.panel.querySelector<HTMLElement>('#rankBody');
        this.panelSeq++;   // a slower first load of the Top 10 must not replace this table
        if (box) this.fillTable(box, top, 20);
        this.panelFor = null;
      }
    });
  }

  /** `fromBack`: the player closed it (runs the opener's callback); otherwise a screen change took it away */
  close(fromBack = false): void {
    if (!this.panel) return;
    this.panel.remove(); this.panel = null; this.panelFor = null; this.panelSeq++;
    const cb = this.onPanelClose; this.onPanelClose = null;
    if (fromBack && cb) cb();
  }

  /** the summary went away (throw again, workshop): forget the line; the per-run state stays with its Summary */
  dropStrip(): void { this.strip = null; this.stripFor = null; }
}
