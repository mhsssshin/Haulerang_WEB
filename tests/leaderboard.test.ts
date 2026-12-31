// Optional online leaderboard (ADR 0004): input cleaning, offline/timeout/HTTP failures never throw, the request
// shape (slug, mode, wave, headers, query), and at most one post per run.
import { test, eq, assert } from './lib/t';
import {
  BestPosts, Leaderboard, PostLedger, boardFor, boardKey, formatScore, isOwnSite, cleanNickname, cleanScore, parseRows, topQuery,
  DIST_ALL, THROW_ALL, GAME_SLUG, LEADERBOARD_URL, LEADERBOARD_KEY, LB_TIMEOUT_MS, type LbHost,
} from '../src/leaderboard';

interface Sent { url: string; method: string; headers: Record<string, string>; body: string | undefined }
type Reply = { status: number; body?: unknown; bad?: boolean } | 'hang' | 'reject';

/** a host whose fetch answers from a script; timers fire on demand (`fire()`), the clock is settable */
function host(replies: Reply[], over: Partial<{ offline: boolean }> = {}) {
  const sent: Sent[] = [], warns: string[] = [], timers: Array<() => void> = [];
  let now = 0, aborted = 0;
  const h: LbHost = {
    fetch: (url, init) => {
      sent.push({ url, method: init.method ?? 'GET', headers: init.headers, body: init.body });
      const r = replies.shift() ?? { status: 200, body: [] };
      if (r === 'hang') return new Promise(() => undefined);
      if (r === 'reject') return Promise.reject(new Error('network down'));
      return Promise.resolve({ status: r.status, json: () => (r.bad ? Promise.reject(new Error('bad json')) : Promise.resolve(r.body)) });
    },
    offline: () => over.offline === true,
    now: () => now,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => undefined,
    abortController: () => ({ signal: {}, abort: () => { aborted++; } }),
    warn: (m) => { warns.push(m); },
  };
  return { h, sent, warns, fire: () => { for (const f of timers.splice(0)) f(); }, advance: (ms: number) => { now += ms; }, aborted: () => aborted };
}
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

test('leaderboard: nickname is trimmed, cleaned of control characters and capped at 20; blank is refused', () => {
  eq(cleanNickname('Pip'), 'Pip');
  eq(cleanNickname('a'), 'a', '1 char');
  eq(cleanNickname('x'.repeat(20)), 'x'.repeat(20), '20 chars');
  eq(cleanNickname('y'.repeat(21)), 'y'.repeat(20), '21 chars → cut to 20');
  eq(cleanNickname('   '), null, 'spaces only');
  eq(cleanNickname(''), null);
  eq(cleanNickname('\u0007\u0000\t\n'), null, 'control characters only');
  eq(cleanNickname('  Bo\u0000om\u200b  er\nang '), 'Boom er ang', 'controls and zero-width dropped, spaces collapsed');
  eq(cleanNickname('부메랑왕'), '부메랑왕');
  eq(cleanNickname('😀'.repeat(25)), '😀'.repeat(20), 'counted in characters, not UTF-16 units');
  eq(cleanNickname(42), null);
  eq(cleanNickname(null), null);
});

test('leaderboard: score is a safe non-negative integer', () => {
  eq(cleanScore(1234), 1234);
  eq(cleanScore(12.6), 13);
  eq(cleanScore(-5), 0);
  eq(cleanScore(Number.NaN), 0);
  eq(cleanScore(Number.POSITIVE_INFINITY), 0);
  eq(cleanScore('99'), 0);
  eq(cleanScore(2 ** 60), Number.MAX_SAFE_INTEGER);
});

test('leaderboard: Top 20 query and rows from the shared table (haulerang only, malformed rows dropped)', async () => {
  const q = new URL(topQuery());
  eq(`${q.origin}${q.pathname}`, LEADERBOARD_URL);
  eq(q.searchParams.get('game_slug'), `eq.${GAME_SLUG}`);
  eq(q.searchParams.get('order'), 'score.desc,created_at.asc');
  eq(q.searchParams.get('limit'), '20');
  eq(q.searchParams.get('select'), 'nickname,score,wave,created_at');
  eq(q.searchParams.get('mode'), 'eq.haulerang_dist', 'the default board is all-time distance: no Daily Run rows, no run totals');
  eq(q.searchParams.get('wave'), null);
  eq(parseRows([{ nickname: ' Pip ', score: 10.2, created_at: 'a' }, { nickname: '', score: 5 }, { nickname: 'x' }, null, 7, { nickname: 'z', score: '3' }]),
    [{ nickname: 'Pip', score: 10, createdAt: 'a' }]);
  eq(parseRows({ rows: [] }), []);
  const f = host([{ status: 200, body: [{ nickname: 'A', score: 9, wave: 0, created_at: 't' }] }]);
  const lb = new Leaderboard(f.h);
  const r = await lb.fetchTop();
  assert(r.ok && r.rows.length === 1 && r.rows[0]?.nickname === 'A', JSON.stringify(r));
  eq(f.sent[0]?.method, 'GET');
  eq(f.sent[0]?.headers['apikey'], LEADERBOARD_KEY);
  eq(f.sent[0]?.headers['Authorization'], `Bearer ${LEADERBOARD_KEY}`);
  // cached for a while, then asked again; `fresh` skips the cache
  await lb.fetchTop(); eq(f.sent.length, 1, 'cached');
  await lb.fetchTop(true); eq(f.sent.length, 2, 'fresh');
  f.advance(31_000); await lb.fetchTop(); eq(f.sent.length, 3, 'expired');
});

test('leaderboard: submit sends one INSERT with slug, mode, wave 0, cleaned nickname and integer score', async () => {
  const f = host([{ status: 201 }]);
  const r = await new Leaderboard(f.h).submitScore('  Pip\u0007 ', 471.6);
  assert(r.ok, JSON.stringify(r));
  eq(f.sent.length, 1);
  const s = f.sent[0];
  eq(s?.url, LEADERBOARD_URL);
  eq(s?.method, 'POST');
  eq(s?.headers['Content-Type'], 'application/json');
  eq(s?.headers['Prefer'], 'return=minimal');
  eq(JSON.parse(s?.body ?? '{}'), { game_slug: 'haulerang', mode: 'haulerang_dist', nickname: 'Pip', score: 472, wave: 0 });
  // a blank name never leaves the page
  const g = host([]);
  eq(await new Leaderboard(g.h).submitScore('   ', 10), { ok: false, reason: 'invalid' });
  eq(g.sent.length, 0);
});

test('leaderboard: offline (SDK offline mode, no network, not on CrazyGames) makes no request at all', async () => {
  const f = host([], { offline: true });
  const lb = new Leaderboard(f.h);
  eq(lb.online, false);
  eq(await lb.fetchTop(), { ok: false, reason: 'offline' });
  eq(await lb.submitScore('Pip', 10), { ok: false, reason: 'offline' });
  eq(f.sent.length, 0);
  const g = host([]); g.h.offline = () => { throw new Error('boom'); };
  eq(new Leaderboard(g.h).online, false, 'a throwing check counts as offline');
});

test('leaderboard: timeout, network error, non-2xx and bad JSON resolve to a failure without throwing; one warning', async () => {
  const f = host(['hang', 'reject', { status: 500 }, { status: 401 }, { status: 200, bad: true }]);
  const lb = new Leaderboard(f.h);
  const pending = lb.fetchTop();
  await flush(); f.fire();   // the 3.5 s timer
  eq(await pending, { ok: false, reason: 'failed' }, 'timeout');
  eq(f.aborted(), 1, 'the hanging request is aborted');
  assert(LB_TIMEOUT_MS >= 3000 && LB_TIMEOUT_MS <= 4000, 'timeout 3–4 s');
  eq(await lb.fetchTop(true), { ok: false, reason: 'failed' }, 'network error');
  eq(await lb.submitScore('Pip', 5), { ok: false, reason: 'failed' }, 'HTTP 500');
  eq(await lb.submitScore('Pip', 5), { ok: false, reason: 'failed' }, 'HTTP 401');
  eq(await lb.fetchTop(true), { ok: false, reason: 'failed' }, 'bad JSON');
  eq(f.warns.length, 1, `warns once per session, got ${JSON.stringify(f.warns)}`);
});

test('leaderboard: a run is posted or skipped at most once (redraws and returns find the same state)', () => {
  const led = new PostLedger<object>();
  const run = {}, next = {};
  eq(led.state(run, true, 'Pip'), { kind: 'ask', draft: 'Pip' });
  eq(led.state(run, true, 'Other').kind, 'ask', 'a redraw keeps the first state');
  assert(led.claim(run), 'first post goes out');
  assert(!led.claim(run), 'a second press while sending is ignored');
  led.finish(run, { kind: 'sent', rank: 3 });
  assert(!led.claim(run) && !led.skip(run), 'nothing after it was sent');
  eq(led.peek(run), { kind: 'sent', rank: 3 });
  led.finish(run, { kind: 'failed' });
  eq(led.peek(run)?.kind, 'sent', 'finish only from sending');
  // skipped runs stay skipped; a failed post is not retried (the table allows no UPDATE/DELETE, so no duplicates)
  const s2 = {};
  led.state(s2, true, '');
  assert(led.skip(s2) && !led.claim(s2) && !led.skip(s2));
  const s3 = {};
  led.state(s3, true, ''); led.claim(s3); led.finish(s3, { kind: 'failed' });
  assert(!led.claim(s3), 'no retry after a failure');
  // a run with nothing to post (0 coins or offline) never asks
  eq(led.state(next, false, 'Pip'), { kind: 'skipped' });
  assert(!led.claim(next));
});

test('leaderboard: the owner portal counts as an online host, nothing else does', () => {
  assert(isOwnSite('mhsssshin.github.io') && isOwnSite('MHSSSSHIN.github.io'), 'portal host');
  assert(!isOwnSite('github.io') && !isOwnSite('evil.mhsssshin.github.io.example') && !isOwnSite('localhost') && !isOwnSite('crazygames.com'), 'other hosts');
});

test('leaderboard: each board is its own mode (distance, coins per throw, Daily Run distance with wave = day) and caches apart', async () => {
  const daily = boardFor('dist', 20813);
  const table: Array<[typeof DIST_ALL, string, string | null, number]> = [
    [DIST_ALL, 'haulerang_dist', null, 0], [THROW_ALL, 'haulerang_throw', null, 0], [daily, 'haulerang_dist_daily', 'eq.20813', 20813],
  ];
  const f = host([]);
  const lb = new Leaderboard(f.h);
  for (const [board, mode, wave] of table) {
    const u = new URL(topQuery(board));
    eq([u.searchParams.get('game_slug'), u.searchParams.get('mode'), u.searchParams.get('wave'), u.searchParams.get('order'), u.searchParams.get('limit')],
      [`eq.${GAME_SLUG}`, `eq.${mode}`, wave, 'score.desc,created_at.asc', '20']);
    await lb.fetchTop(false, board); await lb.fetchTop(false, board);
  }
  eq(f.sent.length, 3, 'three boards, three requests, each cached');
  eq(f.sent.map((s) => new URL(s.url).searchParams.get('mode')), table.map(([, mode]) => `eq.${mode}`));
  for (const [board, mode, , wave] of table) {
    const g = host([{ status: 201 }]);
    const r = await new Leaderboard(g.h).submitScore('Pip', 300, board);
    assert(r.ok, JSON.stringify(r));
    eq(g.sent[0]?.method, 'POST');
    eq(JSON.parse(g.sent[0]?.body ?? '{}'), { game_slug: 'haulerang', mode, nickname: 'Pip', score: 300, wave });
  }
  eq(boardFor('throw', 20813), THROW_ALL, 'coins per throw have no daily board');
  eq([boardKey(DIST_ALL), boardKey(THROW_ALL), boardKey(daily)], ['dist:all', 'throw:all', 'dist:20813']);
});

test('leaderboard: metres carry their unit, coins are the bare number', () => {
  eq(formatScore('dist', 1728), '1,728 m');
  eq(formatScore('throw', 1234), '1,234');
  eq(formatScore('dist', 0), '0 m');
  eq([formatScore('dist', -3), formatScore('throw', Number.NaN)], ['0 m', '0']);
});

test('leaderboard: the post lock is per board and score: a posted distance leaves the coin and daily boards open', () => {
  const locks = new BestPosts();
  const daily = boardFor('dist', 20813);
  assert(locks.claim(DIST_ALL, 1728));
  eq(locks.state(DIST_ALL, 1728), 'sending');
  assert(!locks.claim(DIST_ALL, 1728), 'not twice while sending');
  locks.finish(DIST_ALL, 1728, true);
  eq(locks.state(DIST_ALL, 1728), 'sent');
  assert(!locks.claim(DIST_ALL, 1728), 'not again');
  locks.finish(DIST_ALL, 1728, false);
  eq(locks.state(DIST_ALL, 1728), 'sent', 'finish only from sending');
  eq([locks.state(THROW_ALL, 1234), locks.state(THROW_ALL, 1728), locks.state(daily, 1728)], ['open', 'open', 'open']);
  eq(locks.state(DIST_ALL, 1800), 'open', 'a higher record opens again');
  assert(locks.claim(THROW_ALL, 1234));
  locks.finish(THROW_ALL, 1234, false);
  eq(locks.state(THROW_ALL, 1234), 'open', 'a failure can be retried');
  assert(locks.claim(daily, 1728));
  locks.finish(daily, 1728, true);
  eq([locks.state(daily, 1728), locks.state(DIST_ALL, 1800)], ['sent', 'open']);
});
