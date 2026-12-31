// RankingUi (ui/Leaderboard.ts) against the real Leaderboard and a tiny element stand-in: READY is a lookup only,
// and only a finished run's Summary can post — its own best throw and best coin throw, each once, never the shown
// (saved) best.
import { test, eq, assert } from './lib/t';
import { Leaderboard, type LbHost } from '../src/leaderboard';
import { RankingUi, type RankingHost } from '../src/ui/Leaderboard';
import { t } from '../src/game/data/locales';
import type { Summary } from '../src/game/meta/Run';

// ── a tiny DOM: tags, ids, classes, children, listeners — enough for the ranking panel ──
class El {
  tag: string; id = ''; className = ''; ownText = ''; style: Record<string, string> = {};
  children: El[] = []; parent: El | null = null; attrs: Record<string, string> = {};
  listeners: Record<string, Array<(e: unknown) => void>> = {};
  type = ''; placeholder = ''; value = ''; maxLength = 0; spellcheck = true; enterKeyHint = ''; disabled = false;
  constructor(tag: string) { this.tag = tag; }
  appendChild(c: El): El { c.parent = this; this.children.push(c); return c; }
  insertBefore(c: El, ref: El): El { c.parent = this; const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; }
  remove(): void { if (this.parent) { const i = this.parent.children.indexOf(this); if (i >= 0) this.parent.children.splice(i, 1); this.parent = null; } }
  replaceWith(n: El): void { if (!this.parent) return; const i = this.parent.children.indexOf(this); if (i >= 0) { this.parent.children[i] = n; n.parent = this.parent; } }
  set textContent(v: string) { this.ownText = v; this.children = []; }
  get textContent(): string { return this.ownText + this.children.map((c) => c.textContent).join(''); }
  setAttribute(k: string, v: string): void { this.attrs[k] = v; }
  getAttribute(k: string): string | null { return this.attrs[k] ?? null; }
  get classList() {
    const self = this, tokens = (): string[] => self.className.split(' ').filter(Boolean);
    const list = {
      add: (c: string): void => { if (!tokens().includes(c)) self.className = [...tokens(), c].join(' '); },
      remove: (c: string): void => { self.className = tokens().filter((x) => x !== c).join(' '); },
      contains: (c: string): boolean => tokens().includes(c),
      toggle: (c: string, force?: boolean): boolean => { const on = force ?? !tokens().includes(c); if (on) list.add(c); else list.remove(c); return on; },
    };
    return list;
  }
  addEventListener(ev: string, fn: (e: unknown) => void): void { (this.listeners[ev] ??= []).push(fn); }
  emit(ev: string): void { for (const fn of this.listeners[ev] ?? []) fn({ stopPropagation: () => undefined, preventDefault: () => undefined, key: '' }); }
  click(): void { this.emit('click'); }
  focus(): void { /* focus is not part of these checks */ }
  blur(): void { /* … */ }
  matches(sel: string): boolean {
    if (sel.startsWith('#')) return this.id === sel.slice(1);
    if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
    return this.tag === sel;
  }
  querySelectorAll(sel: string): El[] {
    const parts = sel.split(',').map((s) => s.trim());
    const out: El[] = [];
    const walk = (e: El): void => { for (const c of e.children) { if (parts.some((p) => c.matches(p))) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel: string): El | null { return this.querySelectorAll(sel)[0] ?? null; }
  all(): El[] { return [this, ...this.children.flatMap((c) => c.all())]; }
}

function ensureDoc(): void {
  const g = globalThis as { document?: unknown };
  if (!g.document) g.document = {
    createElement: (tag: string) => new El(tag),
    createTextNode: (s: string) => { const e = new El('#text'); e.ownText = s; return e; },
  };
}

const el = (tag: string, cls?: string, text?: string): El => { const e = new El(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (cls: string, label: string, id: string, fn: () => void, disabled = false): El => {
  const b = el('button', cls, label); b.id = id; b.disabled = disabled; b.type = 'button';
  b.addEventListener('click', () => { if (!b.disabled) fn(); });
  return b;
};

const ROWS = Array.from({ length: 20 }, (_, i) => ({ nickname: `P${i + 1}`, score: 3000 - i * 100, createdAt: 't' }));
const flush = async (n = 6): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

interface Posted { method: string; body: Record<string, unknown> | null }
function setup(o: { online?: boolean; best?: { dist: number; throw: number }; nick?: string; fail?: boolean } = {}) {
  ensureDoc();
  const state = { online: o.online !== false, nick: o.nick ?? '', fail: o.fail === true, posted: [] as Posted[], gets: 0, now: 0 };
  const lbHost: LbHost = {
    fetch: (url, init) => {
      const method = init.method ?? 'GET';
      if (method === 'POST') {
        state.posted.push({ method, body: JSON.parse(init.body ?? '{}') as Record<string, unknown> });
        if (state.fail) return Promise.resolve({ status: 500, json: () => Promise.resolve(null) });
        const b = JSON.parse(init.body ?? '{}') as { nickname: string; score: number };
        ROWS.push({ nickname: b.nickname, score: b.score, createdAt: 't' }); ROWS.sort((a, c) => c.score - a.score);
        return Promise.resolve({ status: 201, json: () => Promise.resolve(null) });
      }
      state.gets++;
      const q = new URL(url);
      const body = q.searchParams.get('mode') === 'eq.haulerang_throw' ? ROWS : ROWS;
      return Promise.resolve({ status: 200, json: () => Promise.resolve(body) });
    },
    offline: () => !state.online,
    now: () => state.now,
    setTimeout: () => 0, clearTimeout: () => undefined,
    abortController: () => null,
    warn: () => undefined,
  };
  const root = new El('div'); root.className = '';
  const best = o.best ?? { dist: 9999, throw: 8888 };
  let current: Summary | null = null;
  const host: RankingHost = {
    root: root as unknown as HTMLElement,
    lb: new Leaderboard(lbHost),
    tr: (k, p) => t('en', k, p),
    el: el as unknown as RankingHost['el'],
    button: button as unknown as RankingHost['button'],
    myBest: (m) => best[m],
    loadNick: () => state.nick,
    storeNick: (n) => { state.nick = n; },
    isCurrent: (s) => s === current,
    today: () => 20813,
  };
  const ui = new RankingUi(host);
  const show = (s: Summary): El => { current = s; const w = ui.summaryStrip(s); root.appendChild(w as unknown as El); return w as unknown as El; };
  return { ui, root, state, show, best };
}

const summary = (o: Partial<Summary> = {}): Summary => ({
  runBank: 120, dropped: 20, bestStreak: 2, distanceM: 237.6, runBestM: 999, bestThrowCoins: 456.2, runId: 1,
  cause: { key: 'cause.stall', params: {} }, nextGoal: null, affordable: [], ...o,
});
const byId = (root: El, id: string): El | null => root.all().find((e) => e.id === id) ?? null;
const ids = (root: El): string[] => root.all().map((e) => e.id).filter(Boolean);

test('ranking ui: READY opens a lookup-only panel — no post button, no form, no run card, only GETs', () => {
  const s = setup();
  let closed = 0;
  s.ui.open(() => { closed++; });
  eq(s.state.gets, 1, 'the table loads');
  eq(s.state.posted.length, 0, 'nothing sent');
  eq(s.ui.postState(summary()), { dist: 'none', throw: 'none' }, 'no run, no post state');
  const panel = byId(s.root, 'rankPanel');
  assert(panel !== null, 'panel built');
  assert(ids(panel as El).every((id) => !id.startsWith('lbPost')), 'no post control in a READY panel: ' + ids(panel as El).join(','));
  eq([byId(panel as El, 'lbForm'), byId(panel as El, 'lbRun'), byId(panel as El, 'lbPostBest')], [null, null, null]);
  eq(ids(panel as El).filter((id) => id.startsWith('lb')).join(), '', 'no ranking-post control anywhere');
  eq(['rankMetricDist', 'rankMetricThrow', 'rankTabToday', 'rankTabAll', 'rankBack'].every((id) => byId(panel as El, id) !== null), true, 'tabs and Back only');
  (byId(panel as El, 'rankBack') as El).click();
  eq([closed, byId(s.root, 'rankPanel')], [1, null], 'Back closes it and runs the opener callback');
});

test('ranking ui: the summary posts this run\'s own best throw and best coin throw, once each — never the shown saved best', async () => {
  const s = setup({ best: { dist: 9999, throw: 8888 } });
  const run = summary({ distanceM: 237.6, bestThrowCoins: 456.2 });
  const strip = s.show(run);
  eq(byId(strip, 'lbMsg')?.textContent, "Post this run's records to the ranking?", 'both records on offer');
  eq(ids(strip).filter((id) => id !== 'lbStrip' && id !== 'lbMsg').join(), 'lbPostOpen,lbSkip');

  (byId(strip, 'lbPostOpen') as El).click();
  const panel = byId(s.root, 'rankPanel') as El;
  assert(panel !== null, 'panel opened from the summary');
  eq([byId(panel, 'lbRun') !== null, byId(panel, 'lbRunDist') !== null, byId(panel, 'lbRunThrow') !== null], [true, true, true], 'this run\'s two records');
  assert(ids(panel).every((id) => id !== 'lbPostBest'), 'no READY CTA');
  eq(ids(panel).filter((id) => id.startsWith('lbPost')).join(), 'lbPostDist,lbPostThrow');
  eq([byId(panel, 'lbRunDist')?.textContent.startsWith("This run's best throw238 m"), byId(panel, 'lbRunDist')?.textContent.includes('9,999')], [true, false], 'the run\'s distance, not the saved 9,999 m');
  eq([byId(panel, 'lbRunThrow')?.textContent.startsWith("This run's best coin throw 456"), byId(panel, 'lbRunThrow')?.textContent.includes('8,888')], [true, false], 'the run\'s coin throw, not the saved 8,888');

  // post the distance: nickname form → one POST of runBestM
  (byId(panel, 'lbPostDist') as El).click();
  eq(byId(panel, 'lbForm')?.querySelector('.hr-lbask')?.textContent, "Post this run's best throw, 238 m, to the ranking?");
  const input = byId(panel, 'lbNick') as El, post = byId(panel, 'lbPost') as El;
  eq(post.disabled, true, 'no nickname, no post');
  input.value = 'Pip'; input.emit('input');
  eq(post.disabled, false);
  post.click();
  eq(s.ui.postState(run), { dist: 'sending', throw: 'ask' }, 'claimed at once; the coin record stays open');
  await flush();
  eq(s.state.posted.length, 1);
  eq(s.state.posted[0]?.body, { game_slug: 'haulerang', mode: 'haulerang_dist', nickname: 'Pip', score: 238, wave: 0 }, 'this throw\'s metres, rounded — not the saved best nor the run\'s best');
  eq(s.ui.postState(run), { dist: 'sent', throw: 'ask' });
  eq([byId(panel, 'lbForm'), byId(panel, 'lbPostDist'), byId(panel, 'lbDoneDist')?.textContent, byId(panel, 'lbPostThrow') !== null], [null, null, 'Posted!', true], 'only the posted record says Posted!; the coin record is still offered');

  // the other record: its own form and its own POST of bestThrowCoins
  (byId(panel, 'lbPostThrow') as El).click();
  eq(byId(panel, 'lbForm')?.querySelector('.hr-lbask')?.textContent, "Post this run's best coin throw, 456 coins, to the ranking?");
  const input2 = byId(panel, 'lbNick') as El, post2 = byId(panel, 'lbPost') as El;
  input2.value = 'Pip'; input2.emit('input'); post2.click();
  await flush();
  eq(s.state.posted.length, 2);
  eq(s.state.posted[1]?.body, { game_slug: 'haulerang', mode: 'haulerang_throw', nickname: 'Pip', score: 456, wave: 0 }, 'bestThrowCoins — not the saved best');
  eq(s.ui.postState(run), { dist: 'sent', throw: 'sent' });
  eq([byId(panel, 'lbPostDist'), byId(panel, 'lbPostThrow'), byId(panel, 'lbDoneThrow')?.textContent], [null, null, 'Posted!'], 'both posted: no post button left');

  // Back → the summary line says so and only offers the lookup; there is no way to send again for this run
  (byId(panel, 'rankBack') as El).click();
  eq(byId(strip, 'lbMsg')?.textContent, 'Posted to the ranking!', 'both records posted');
  eq(ids(strip).filter((id) => id !== 'lbStrip' && id !== 'lbMsg').join(), 'lbView');
  (byId(strip, 'lbView') as El).click();
  const look = byId(s.root, 'rankPanel') as El;
  eq([byId(look, 'lbRun'), byId(look, 'lbForm'), ids(look).some((id) => id.startsWith('lbPost'))], [null, null, false], 'after posting, the summary panel is lookup only');
  eq(s.state.posted.length, 2, 'still two POSTs');
  eq(s.ui.postState(run), { dist: 'sent', throw: 'sent' }, 'same Summary object keeps its state');
});

test('ranking ui: a coin-less run offers only its distance; Skip posts nothing; a Daily Run throw posts to that day\'s board', async () => {
  const s = setup();
  const run = summary({ distanceM: 150.4, bestThrowCoins: 0 });
  const strip = s.show(run);
  eq(byId(strip, 'lbMsg')?.textContent, "Post this run's best throw, 150 m, to the ranking?", 'one record: its question names it');
  (byId(strip, 'lbPostOpen') as El).click();
  let panel = byId(s.root, 'rankPanel') as El;
  eq([byId(panel, 'lbRunDist') !== null, byId(panel, 'lbRunThrow'), byId(panel, 'lbPostThrow')], [true, null, null], 'nothing caught: no coin row');
  (byId(panel, 'rankBack') as El).click();
  (byId(strip, 'lbSkip') as El).click();
  eq(s.ui.postState(run), { dist: 'skipped', throw: 'skipped' });
  eq(s.state.posted.length, 0, 'Skip sends nothing');
  eq(byId(strip, 'lbMsg')?.textContent, 'My longest throw: 9,999 m', 'the local best is all there is');
  eq(ids(strip).filter((id) => id !== 'lbStrip' && id !== 'lbMsg').join(), 'lbView');

  // a Daily Run, with a catch: distance → the day board (wave = day), coins → the all-time coin board
  const daily = setup();
  const day = summary({ distanceM: 120.4, bestThrowCoins: 30, daily: { day: 20813 } });
  const strip2 = daily.show(day);
  (byId(strip2, 'lbPostOpen') as El).click();
  panel = byId(daily.root, 'rankPanel') as El;
  eq(byId(panel, 'lbForm')?.querySelector('.hr-lbask')?.textContent ?? panel.querySelector('#rankSub')?.textContent, "Today's Daily Run — longest single throw, all players");
  (byId(panel, 'lbPostDist') as El).click();
  eq(byId(panel, 'lbForm')?.querySelector('.hr-lbask')?.textContent, "Post this run's best throw, 120 m, to today's Daily Run ranking?");
  const input = byId(panel, 'lbNick') as El;
  input.value = 'Pip'; input.emit('input'); (byId(panel, 'lbPost') as El).click();
  await flush();
  eq(daily.state.posted[0]?.body, { game_slug: 'haulerang', mode: 'haulerang_dist_daily', nickname: 'Pip', score: 120, wave: 20813 });
  (byId(panel, 'lbPostThrow') as El).click();
  const input2 = byId(panel, 'lbNick') as El;
  input2.value = 'Pip'; input2.emit('input'); (byId(panel, 'lbPost') as El).click();
  await flush();
  eq(daily.state.posted[1]?.body, { game_slug: 'haulerang', mode: 'haulerang_throw', nickname: 'Pip', score: 30, wave: 0 });
});

test('ranking ui: a coin throw posted from its summary is not offered again by the run\'s miss summary', async () => {
  const s = setup({ nick: 'Pip' });
  const caught = summary({ distanceM: 100, bestThrowCoins: 70 });
  (byId(s.show(caught), 'lbPostOpen') as El).click();
  const panel = byId(s.root, 'rankPanel') as El;
  (byId(panel, 'lbPostThrow') as El).click();
  (byId(panel, 'lbNick') as El).value = 'Pip'; (byId(panel, 'lbNick') as El).emit('input');
  (byId(panel, 'lbPost') as El).click();
  await flush();
  s.ui.close();
  const miss = summary({ distanceM: 150, bestThrowCoins: 70 });
  s.show(miss);
  eq(s.ui.postState(miss), { dist: 'ask', throw: 'skipped' }, 'only this throw\'s distance is left');
  const later = summary({ distanceM: 150, bestThrowCoins: 70, runId: 2 });
  s.show(later);
  eq(s.ui.postState(later), { dist: 'ask', throw: 'ask' }, 'another run\'s record is its own');
});

test('ranking ui: a failed post is final for that record (no retry); the other record can still go, and the strip says so', async () => {
  const s = setup({ fail: true });
  const run = summary({ distanceM: 90.2, bestThrowCoins: 44 });
  const strip = s.show(run);
  (byId(strip, 'lbPostOpen') as El).click();
  const panel = byId(s.root, 'rankPanel') as El;
  (byId(panel, 'lbPostDist') as El).click();
  const input = byId(panel, 'lbNick') as El;
  input.value = 'Pip'; input.emit('input'); (byId(panel, 'lbPost') as El).click();
  await flush();
  eq(byId(panel, 'lbFormMsg')?.textContent, "Couldn't post online. Your record stays on this device.", 'the form says it failed');
  eq(s.ui.postState(run), { dist: 'failed', throw: 'ask' }, 'distance is spent; the coins are still on offer');
  eq([byId(strip, 'lbMsg')?.textContent, (strip as El).className.includes('ask')], ["Post this run's best coin throw, 44 coins, to the ranking?", true]);
  (byId(panel, 'rankBack') as El).click();
  (byId(strip, 'lbSkip') as El).click();
  eq(s.ui.postState(run), { dist: 'failed', throw: 'skipped' });
  eq([(strip as El).className.includes('failed'), byId(strip, 'lbMsg')?.textContent], [true, "Couldn't post online. Your record stays on this device."]);
  (byId(strip, 'lbView') as El).click();
  const look = byId(s.root, 'rankPanel') as El;
  eq([byId(look, 'lbRun'), byId(look, 'lbForm'), ids(look).some((id) => id.startsWith('lbPost'))], [null, null, false], 'no retry from the lookup panel');
  eq(s.state.posted.length, 1, 'one attempt only');

  // offline: nothing is offered and nothing is sent
  const off = setup({ online: false });
  const runOff = summary();
  const stripOff = off.show(runOff);
  eq([byId(stripOff, 'lbMsg')?.textContent, ids(stripOff).filter((id) => id !== 'lbStrip' && id !== 'lbMsg').length], ['My longest throw: 9,999 m', 0]);
  eq(off.ui.postState(runOff), { dist: 'skipped', throw: 'skipped' });
  eq([off.state.gets, off.state.posted.length], [0, 0], 'offline: no request at all');
});
