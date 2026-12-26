import { test, eq, assert } from './lib/t';
import { defaultSave } from '../src/core/saveSchema';
import { dayKey } from '../src/core/dayKey';
import { visitDay, basketClaimable, claimBasket, dayNumber } from '../src/game/meta/Daily';
import { basketCoins } from '../src/game/meta/Economy';
import { ordersForDay, ensureOrdersDay, rerollOrders, applyOrderThrow, payOrder, orderCoins, orderOffered } from '../src/game/meta/Orders';
import { STARTER_ORDERS } from '../src/game/data/orders';
/** C1: every order unlocked (the pre-C1 behaviour these tests were written for) */
const LATE = { relics: 5, bestM: 9999 };
import { ORDERS, ORDER_BY_ID } from '../src/game/data/orders';
import { LOCALES } from '../src/game/data/locales';
import type { ThrowResult, HaulItem } from '../src/game/data/types';

const MIDNIGHT = Date.UTC(2026, 11, 14, 0, 0, 0);
const result = (o: Partial<ThrowResult> = {}): ThrowResult => ({
  seed: 1, endReason: 'caught', caught: true, quality: 'good', clutch: false, distanceM: 50,
  perBiomeM: { 1: 50, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }, haul: [], perfectThrow: false, stretchTicks: 0, spinAtEnd: 0.5, ticks: 300, ...o,
});
const items = (kind: HaulItem['kind'], n: number): HaulItem[] => Array.from({ length: n }, () => ({ kind, coins: 1, effMass: 0.01, atM: 10, leg: 'out' as const }));

test('daily: UTC day keys at 23:59:59.999 / 00:00 switch the day; day numbers are consecutive', () => {
  eq([dayKey(MIDNIGHT - 1), dayKey(MIDNIGHT)], ['2026-12-13', '2026-12-14']);
  eq([dayNumber('2026-12-14') - dayNumber('2026-12-13'), dayNumber('2027-01-01') - dayNumber('2026-12-31'), dayNumber('2024-03-01') - dayNumber('2024-02-28'), dayNumber('1970-01-01')], [1, 1, 2, 0]);
});

test('daily: login strip +1 per consecutive day (cap 7), each missed day costs one cell (lenient), same day no change', () => {
  const d = defaultSave().daily;
  const seq: number[] = [];
  for (const day of ['2026-12-01', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-09', '2026-12-10']) { visitDay(d, day); seq.push(d.loginStreak); }
  eq(seq, [1, 1, 2, 3, 3, 1, 2], '1 missed day keeps the count, 3 missed days cost 3 cells');
  for (let i = 11; i <= 25; i++) visitDay(d, `2026-12-${i}`);
  eq(d.loginStreak, 7, 'capped at the 7-cell strip');
  eq(visitDay(d, '2026-12-20'), false, 'clock moved back: nothing changes');
});

test('daily: basket once per UTC day (BALANCE formula), claimable again after 00:00 UTC; 2× doubles', () => {
  const s = defaultSave(); s.daily.loginStreak = 3;
  const base = basketCoins(s.upgrades, 3);
  const d1 = dayKey(MIDNIGHT - 1), d2 = dayKey(MIDNIGHT);
  eq([basketClaimable(s.daily, d1), claimBasket(s, d1, 1), claimBasket(s, d1, 1), basketClaimable(s.daily, d1)], [true, base, 0, false]);
  eq([basketClaimable(s.daily, d2), claimBasket(s, d2, 2)], [true, base * 2]);
  eq(s.coins, base * 3);
});

test('orders: pool ≥ 15 with EN+KO texts; same day → same three (pure), distinct; changes with the day', () => {
  assert(ORDERS.length >= 15, 'pool size');
  for (const o of ORDERS) assert(o.textKey in LOCALES.en && o.textKey in LOCALES.ko, `text ${o.textKey}`);
  const a = ordersForDay('2026-12-14', LATE), b = ordersForDay('2026-12-14', LATE);
  eq(a, b); eq(new Set(a).size, 3);
  const days = new Set(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'].map((d) => ordersForDay(d, LATE).join()));
  assert(days.size >= 4, 'different days give different orders');
  const s = defaultSave();
  eq(ensureOrdersDay(s.orders, '2026-12-14', LATE), true); eq(ensureOrdersDay(s.orders, '2026-12-14', LATE), false);
  eq(s.orders.active.map((x) => x.id), a);
});

test('orders: free reroll once a day replaces only unfinished orders with new ones; a new day resets it', () => {
  const s = defaultSave(); ensureOrdersDay(s.orders, '2026-12-14', LATE);
  const first = s.orders.active.map((x) => x.id);
  (s.orders.active[0] as { done: boolean }).done = true;
  eq(rerollOrders(s.orders, '2026-12-14', LATE), true);
  const after = s.orders.active.map((x) => x.id);
  eq(after[0], first[0], 'done order kept');
  assert(after.slice(1).every((id) => !first.includes(id)), 'unfinished replaced by unused picks');
  eq(rerollOrders(s.orders, '2026-12-14', LATE), false, 'once per day');
  ensureOrdersDay(s.orders, '2026-12-15', LATE);
  eq([s.orders.rerolledToday, s.orders.active.every((x) => x.progress === 0 && !x.done)], [false, true]);
});

test('orders: reducers per metric; a miss does not complete catch orders; reward paid once (coins or trail)', () => {
  const s = defaultSave();
  const set = (ids: string[]): void => { s.orders = { day: 'x', rerolledToday: false, active: ids.map((id) => ({ id, progress: 0, done: false, claimed: false })) }; };
  set(['pears5', 'catches10', 'dist200']);
  eq(applyOrderThrow(s.orders, { r: result({ caught: false, endReason: 'ground', haul: items('pear', 6), distanceM: 250 }), perfectStreak: 0, runBank: 0 }), [], 'miss: nothing');
  eq(s.orders.active.map((a) => a.progress), [0, 0, 0]);
  eq(applyOrderThrow(s.orders, { r: result({ haul: items('pear', 5), distanceM: 210 }), perfectStreak: 0, runBank: 40 }), ['pears5', 'dist200']);
  eq(s.orders.active.map((a) => [a.progress, a.done]), [[5, true], [1, false], [200, true]]);
  const pay = payOrder(s, 'pears5');
  eq([pay?.trail, pay?.coins, s.trails.owned.includes('petals')], ['petals', 0, true], 'trail reward');
  eq(payOrder(s, 'pears5'), null, 'paid once');
  const c0 = s.coins, p2 = payOrder(s, 'dist200');
  eq([p2?.coins, s.coins - c0], [orderCoins(s), orderCoins(s)], 'coin reward = 0.4 × cheapest next');
  eq(payOrder(s, 'catches10'), null, 'not done: no pay');
  set(['perfect3', 'stretch150', 'runBank300']);
  applyOrderThrow(s.orders, { r: result({ quality: 'perfect', distanceM: 160, stretchTicks: 0 }), perfectStreak: 3, runBank: 310 });
  eq(s.orders.active.map((a) => a.done), [true, false, true], 'stretch needs stretch ticks');
  applyOrderThrow(s.orders, { r: result({ distanceM: 160, stretchTicks: 20 }), perfectStreak: 0, runBank: 0 });
  eq(s.orders.active.map((a) => a.done), [true, true, true]);
  // an owned order trail pays coins instead
  set(['clutch3']); s.orders.active[0] = { id: 'clutch3', progress: 3, done: true, claimed: false };
  eq(payOrder(s, 'clutch3')?.coins, orderCoins(s));
  assert(ORDER_BY_ID['clutch3'] !== undefined, 'known');
});

import { Game } from '../src/game/Game';
import { endMiss } from '../src/game/sim/Flight';
import { IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
function flyOnce(g: Game, held = 36): string[] {
  const seen: string[] = [];
  g.step(PRESS); for (let i = 1; i < held; i++) g.step(HOLD); g.step(RELEASE);
  let n = 0;
  while ((g.state === 'FLIGHT' || g.state === 'MISSED') && n++ < 4000) { g.step(IDLE); if (g.hint && !seen.includes(g.hint)) seen.push(g.hint); }
  return seen;
}

test('hints: holdToStretch on the first throw past 40 m, once; saved in hintsSeen; orders progress through Game', () => {
  // arm 4: throws pass 40 m (a default save stops near 38 m, below the trigger)
  const s = { ...defaultSave(), throwsTotal: 10, upgrades: { ...defaultSave().upgrades, arm: 4 }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] as never };
  const paid: string[] = [];
  const g = new Game(s, 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onOrders: (p) => paid.push(...p.map((x) => x.id)) }, 'calm', '2026-12-14');
  // one hint on screen at a time (a pinned hint keeps the screen while its condition holds); each appears exactly once
  const perThrow: string[][] = [];
  for (let k = 0; k < 4; k++) {
    perThrow.push(flyOnce(g));
    while (g.state !== 'READY' && g.state !== 'RUN_SUMMARY') g.step(IDLE);
    if (g.state === 'RUN_SUMMARY') g.throwAgain();
  }
  eq(perThrow.filter((h) => h.includes('holdToStretch')).length, 1, `shown once: ${JSON.stringify(perThrow)}`);
  assert(g.save.hintsSeen.includes('holdToStretch'), 'saved');
  assert(perThrow.flat().filter((h) => h === 'relic').length === 1, 'relic hint once too');
  eq(g.save.orders.day, '2026-12-14', 'orders of the game day');
  assert(g.save.orders.active.length === 3, 'three orders');
  assert(paid.every((id) => g.save.orders.active.find((a) => a.id === id)?.claimed), 'paid orders are claimed');
});

test('hints: heavyHaul on the first miss caused by sag > reach (shown while MISSED), never again', () => {
  const s = { ...defaultSave(), throwsTotal: 10, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch', 'holdToStretch'] as never };
  const g = new Game(s, 7, { onSaveDirty: () => undefined, onEvents: () => undefined }, 'calm', '2026-12-14');
  g.step(PRESS); for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
  let n = 0;
  while (g.state === 'FLIGHT' && n++ < 4000) { if (g.st && g.st.phase === 'RETURN' && g.st.vx < 0) { g.st.sagPx = 999; endMiss(g.st, 'ground', []); } g.step(IDLE); }
  const shown: string[] = [];
  while (g.state === 'MISSED') { g.step(IDLE); if (g.hint) shown.push(g.hint); }
  if (g.lastResult && !g.lastResult.caught && g.lastResult.missDetail && g.lastResult.missDetail.sagPx > g.lastResult.missDetail.reachPx) {
    assert(shown.includes('heavyHaul') && g.save.hintsSeen.includes('heavyHaul'), `heavy miss hint ${shown}`);
  } else assert(false, `could not force a heavy miss: ${JSON.stringify(g.lastResult?.endReason)} ${JSON.stringify(g.lastResult?.missDetail)}`);
});

test('orders (C1): a first-day account never sees late orders (gems, acorn, stretch, long distance) and always gets a starter', () => {
  const days = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 1) + i * 864e5).toISOString().slice(0, 10));
  const fresh = { relics: 0, bestM: 0 }, mid = { relics: 1, bestM: 120 };
  for (const day of days) {
    for (const p of [fresh, mid]) {
      const ids = ordersForDay(day, p);
      eq(new Set(ids).size, 3, `${day}: three distinct`);
      assert(ids.every((id) => { const d = ORDER_BY_ID[id]; return !!d && orderOffered(d, p); }), `${day} ${JSON.stringify(p)}: all doable ${ids}`);
      assert(ids.some((id) => (STARTER_ORDERS as readonly string[]).includes(id)), `${day}: a starter order (${ids})`);
    }
    assert(!ordersForDay(day, fresh).some((id) => /gems|acorn|stretch|dist400|runBank800|apples8|melons2/.test(id)), `${day}: no late order on day one`);
  }
  // late game: the full pool comes back (gems and stretch show up across the days)
  const late = new Set(days.flatMap((d) => ordersForDay(d, LATE)));
  assert(['gems2', 'gems3', 'stretch250', 'acorn1', 'dist400'].every((id) => late.has(id)), 'late orders return');
});

test('orders (C1): the free reroll only brings orders the player can do now', () => {
  const s = defaultSave(); const p = { relics: 0, bestM: 30 };
  ensureOrdersDay(s.orders, '2026-12-20', p);
  eq(rerollOrders(s.orders, '2026-12-20', p), true);
  assert(s.orders.active.every((a) => { const d = ORDER_BY_ID[a.id]; return !!d && orderOffered(d, p); }), JSON.stringify(s.orders.active));
  eq(new Set(s.orders.active.map((a) => a.id)).size, 3);
});

// ── C2: strip gifts on days 3 and 7, tomorrow preview on the first day and before a gift ──
import { claimBasketGift, stripGift, tomorrowPreview } from '../src/game/meta/Daily';

test('daily (C2): day 3 and day 7 of the strip unlock a trail with the basket, once; an owned trail adds nothing', () => {
  eq([1, 2, 3, 4, 5, 6, 7].map(stripGift), [null, null, 'petals', null, null, null, 'sparkle']);
  const s = defaultSave(); s.daily.loginStreak = 3; s.daily.lastBasketDay = '2026-12-19';
  const c = claimBasketGift(s, '2026-12-20', 1);
  eq([c.gift, s.trails.owned.includes('petals')], ['petals', true]); assert(c.coins > 0, 'coins too');
  eq(claimBasketGift(s, '2026-12-20', 1), { coins: 0, gift: null }, 'once a day');
  s.daily.loginStreak = 3; eq(claimBasketGift(s, '2026-12-21', 1).gift, null, 'already owned');
  s.daily.loginStreak = 7; eq(claimBasketGift(s, '2026-12-22', 2).gift, 'sparkle');
});

test('daily (C2): the summary previews tomorrow on the first day and the day before a gift, never otherwise', () => {
  const s = defaultSave(); visitDay(s.daily, '2026-12-20');
  const t1 = tomorrowPreview(s);
  eq([t1?.day, t1?.gift, t1?.coins], [2, null, basketCoins(s.upgrades, 2)], 'first day: basket + day 2');
  claimBasketGift(s, '2026-12-20', 1); // a claimed day with no gift tomorrow → no line
  eq(tomorrowPreview(s), null);
  s.daily.loginStreak = 2; eq(tomorrowPreview(s)?.gift, 'petals', 'day 2 → petals tomorrow');
  s.trails.owned.push('petals'); eq(tomorrowPreview(s), null, 'owned gift → no line');
  s.daily.loginStreak = 6; eq([tomorrowPreview(s)?.day, tomorrowPreview(s)?.gift], [7, 'sparkle']);
});
