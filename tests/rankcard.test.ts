// The READY "current ranking" card (ui/RankingCard.ts) with a tiny element stand-in and the real Leaderboard: loading,
// Top 5, the player's place, quiet offline/failure fallbacks, one request per cache period, EN/KO.
import { test, eq, assert } from './lib/t';
import { Leaderboard, LB_CACHE_MS, type LbHost } from '../src/leaderboard';
import { RankingCard, CARD_TOP, type RankingCardHost } from '../src/ui/RankingCard';
import { t } from '../src/game/data/locales';
import type { LocaleId } from '../src/game/data/ids';

class El {
  id = ''; className = ''; type = ''; style: Record<string, string> = {}; children: El[] = []; own = '';
  click: () => void = () => undefined;
  disabled = false;
  appendChild(c: El): El { this.children.push(c); return c; }
  set textContent(v: string) { this.own = v; this.children = []; }
  get textContent(): string { return this.own + this.children.map((c) => c.textContent).join(''); }
  all(cls: string): El[] { return [...(this.className.split(' ').includes(cls) ? [this] : []), ...this.children.flatMap((c) => c.all(cls))]; }
}

const ROWS = Array.from({ length: 8 }, (_, i) => ({ nickname: `P${i + 1}`, score: 9000 - i * 100, wave: 0, created_at: 't' }));
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function setup(o: { offline?: boolean; status?: number; rows?: unknown; nick?: string; best?: number; locale?: LocaleId; hang?: boolean } = {}) {
  const state = { offline: o.offline === true, status: o.status ?? 200, now: 0, sent: [] as string[], opened: 0, postBest: false, best: 'open' as 'open' | 'sending' | 'sent' };
  const lbHost: LbHost = {
    fetch: (url, init) => {
      state.sent.push(`${init.method ?? 'GET'} ${url}`);
      if (o.hang) return new Promise(() => undefined);
      return Promise.resolve({ status: state.status, json: () => Promise.resolve(o.rows ?? ROWS) });
    },
    offline: () => state.offline,
    now: () => state.now,
    setTimeout: () => 0, clearTimeout: () => undefined,
    abortController: () => null,
    warn: () => undefined,
  };
  const root = new El();
  const host: RankingCardHost = {
    root: root as unknown as HTMLElement,
    lb: new Leaderboard(lbHost),
    tr: (k, p) => t(o.locale ?? 'en', k, p),
    el: ((_tag: string, cls?: string, text?: string) => { const e = new El(); e.className = cls ?? ''; if (text !== undefined) e.textContent = text; return e; }) as unknown as RankingCardHost['el'],
    button: ((cls: string, label: string, id: string, fn: () => void) => { const e = new El(); e.className = cls; e.textContent = label; e.id = id; e.click = fn; return e; }) as unknown as RankingCardHost['button'],
    myBest: (metric) => (metric === 'dist' ? o.best ?? 55 : 999),
    loadNick: () => o.nick ?? '',
    openRanking: (postBest) => { state.opened++; state.postBest = postBest === true; },
    bestState: () => state.best,
    now: () => state.now,
  };
  const card = new RankingCard(host);
  const box = root.children[0] as El;
  const text = (cls: string): string[] => box.all(cls).map((e) => e.textContent);
  return { card, box, state, text };
}

test('rank card: hidden until READY; loading, then the distance Top 5 in metres and my best; the title opens the panel', async () => {
  const s = setup();
  eq(s.box.style['display'], 'none');
  eq(s.state.sent.length, 0, 'nothing is asked before it is shown');
  s.card.show(true);
  eq(s.box.style['display'], '');
  eq(s.text('hr-rcardmsg'), ['Loading…']);
  eq(s.text('hr-rcardmine'), ['My longest throw: 55 m']);
  await flush();
  eq(s.box.all('hr-rcardrow').length, CARD_TOP);
  eq(s.text('hr-rcardname'), ['P1', 'P2', 'P3', 'P4', 'P5']);
  eq(s.text('hr-rcardscore')[0], '9,000 m');
  eq(s.box.all('hr-coin').length, 0, 'metres, no coin icon');
  eq(s.text('hr-rcardhead'), ['DISTANCE (m) · TOP 5']);
  eq(s.text('hr-rcardmsg'), []);
  eq(s.text('hr-rcardmine'), ['My longest throw: 55 m'], 'no nickname, no place');
  assert(s.state.sent.length === 1 && (s.state.sent[0] ?? '').startsWith('GET ') && (s.state.sent[0] ?? '').includes('mode=eq.haulerang_dist&'), s.state.sent.join());
  (s.box.all('hr-rcardhead')[0] as El).click();
  eq(s.state.opened, 1);
});

test('rank card: the remembered nickname is marked in the Top 5, or gets its place from the rest of the Top 20', async () => {
  const top = setup({ nick: 'P2' });
  top.card.show(true); await flush();
  eq(top.box.all('me').map((e) => e.all('hr-rcardname')[0]?.textContent), ['P2']);
  eq(top.text('hr-rcardmine'), ['My longest throw: 55 m#2']);
  const low = setup({ nick: 'P7', locale: 'ko' });
  low.card.show(true); await flush();
  eq(low.box.all('me').length, 0);
  eq(low.text('hr-rcardmine'), ['내 최고 기록: 55 m7위']);
  eq(low.text('hr-rcardhead'), ['거리 (m) · TOP 5']);
  const none = setup({ nick: 'Nobody' });
  none.card.show(true); await flush();
  eq(none.text('hr-rcardmine'), ['My longest throw: 55 m']);
  const empty = setup({ rows: [] });
  empty.card.show(true); await flush();
  eq(empty.text('hr-rcardmsg'), ['No scores yet. Be the first!']);
});

test('rank card: offline and failed loads show only my best, and READY does not ask again until the cache period is over', async () => {
  const off = setup({ offline: true });
  off.card.show(true); await flush();
  eq(off.state.sent.length, 0);
  eq(off.box.all('hr-rcardbody')[0]?.textContent, 'My longest throw: 55 m');
  eq(off.text('hr-rcardhead'), ['RANKING']);

  const bad = setup({ status: 500 });
  bad.card.show(true); await flush();
  eq(bad.box.all('hr-rcardbody')[0]?.textContent, 'My longest throw: 55 m', 'no error text, no spinner');
  for (let i = 0; i < 5; i++) { bad.card.show(false); bad.card.show(true); }
  await flush();
  eq(bad.state.sent.length, 1, 'no retry storm');
  bad.state.status = 200; bad.state.now = LB_CACHE_MS;
  bad.card.show(true); await flush();
  eq(bad.state.sent.length, 2);
  eq(bad.box.all('hr-rcardrow').length, CARD_TOP);
});

test('rank card: one request while it is pending or cached; a hidden card is not redrawn', async () => {
  const slow = setup({ hang: true });
  slow.card.show(true); slow.card.show(true); slow.card.show(true);
  eq(slow.state.sent.length, 1, 'pending');
  const s = setup();
  s.card.show(true); s.card.show(false); await flush();
  eq(s.box.all('hr-rcardrow').length, 0);
  eq(s.box.style['display'], 'none');
  s.card.show(true); await flush();
  eq(s.box.all('hr-rcardrow').length, CARD_TOP);
  eq(s.state.sent.length, 1, 'cached');
});

test('rank card: the post button shows online with a best run, opens the form, and gives way to one done line once posted', async () => {
  const s = setup();
  const btn = (): El => s.box.all('hr-rcardpost')[0] as El;
  const done = (): El => s.box.all('hr-rcarddone')[0] as El;
  s.card.show(true); await flush();
  eq([btn().style['display'], btn().textContent, btn().disabled], ['', 'Post Score', false]);
  eq(done().style['display'], 'none');
  btn().click();
  eq([s.state.opened, s.state.postBest], [1, true]);
  s.state.best = 'sending'; s.card.redraw();
  eq([btn().style['display'], btn().disabled, done().style['display']], ['', true, 'none'], 'sending: the button stays, locked');
  s.state.best = 'sent'; s.card.redraw();
  eq([btn().style['display'], btn().disabled], ['none', true], 'no big dead button');
  eq([done().id, done().style['display'], done().textContent], ['rankCardDone', '', 'Posted!']);
  s.state.best = 'open'; s.card.redraw();
  eq([btn().style['display'], btn().disabled, done().style['display']], ['', false, 'none'], 'a new best opens it again');
  for (const o of [{ offline: true }, { best: 0 }]) {
    const none = setup(o);
    none.state.best = 'sent';
    none.card.show(true); await flush();
    eq((none.box.all('hr-rcardpost')[0] as El).style['display'], 'none', JSON.stringify(o));
    eq((none.box.all('hr-rcarddone')[0] as El).style['display'], 'none', JSON.stringify(o));
  }
});
