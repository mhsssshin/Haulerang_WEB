import { test, eq, assert } from './lib/t';
import { defaultSave, parseSave, type SaveV1 } from '../src/core/saveSchema';
import { offlineCoins, offlineVisit, claimOffline } from '../src/game/meta/Offline';
import { basketCoins } from '../src/game/meta/Economy';
import { UPGRADE_IDS, UPGRADE_MAX } from '../src/game/data/ids';

const MIN = 60_000, HOUR = 60 * MIN, T0 = Date.UTC(2026, 11, 28, 9, 0, 0);
const returning = (): SaveV1 => { const s = defaultSave(); s.throwsTotal = 20; s.lastVisitMs = T0; return s; };
/** one full basket for a fresh account: round(0.6 × 36) */
const FULL = basketCoins(defaultSave().upgrades, 0);

test('offline: the first visit earns nothing and starts the clock', () => {
  const s = defaultSave();
  eq([offlineVisit(s, T0), s.lastVisitMs], [0, T0]);
  s.lastVisitMs = T0;
  eq(offlineVisit(s, T0 + 12 * HOUR), 0, 'no throw yet: still a first visit');
});

test('offline: nothing under 30 min; 2 h grows a sixth of a basket; capped at one basket from 12 h', () => {
  const up = defaultSave().upgrades;
  eq(FULL, 22);
  eq([offlineCoins(up, 29 * MIN + 59_999), offlineCoins(up, 30 * MIN), offlineCoins(up, 2 * HOUR)], [0, 1, Math.round(FULL / 6)]);
  eq([offlineCoins(up, 12 * HOUR), offlineCoins(up, 72 * HOUR)], [FULL, FULL]);
});

test('offline: a clock that moved back (or stood still) earns nothing', () => {
  const up = defaultSave().upgrades;
  eq([offlineCoins(up, 0), offlineCoins(up, -5 * HOUR), offlineCoins(up, Number.NaN)], [0, 0, 0]);
  const s = returning();
  eq([offlineVisit(s, T0 - 5 * HOUR), s.lastVisitMs, s.coins], [0, T0 - 5 * HOUR, 0]);
});

test('offline: scales with the cheapest next upgrade; a maxed account has no price to scale from', () => {
  const s = returning();
  for (const id of UPGRADE_IDS) s.upgrades[id] = 5;
  eq(offlineCoins(s.upgrades, 12 * HOUR), basketCoins(s.upgrades, 0));
  assert(offlineCoins(s.upgrades, 12 * HOUR) > FULL, 'later progress, bigger basket');
  for (const id of UPGRADE_IDS) s.upgrades[id] = UPGRADE_MAX[id];
  eq(offlineCoins(s.upgrades, 12 * HOUR), 0);
});

test('offline: unclaimed coins survive a reload, never stack past one basket, and are claimed once', () => {
  const s = returning();
  eq(offlineVisit(s, T0 + 6 * HOUR), FULL / 2);
  const back = parseSave(JSON.stringify(s));
  eq([back.offlinePending, back.lastVisitMs], [FULL / 2, T0 + 6 * HOUR]);
  eq(offlineVisit(back, T0 + 6 * HOUR + MIN), FULL / 2, 'a quick reload neither adds nor drops');
  eq(offlineVisit(back, T0 + 40 * HOUR), FULL);
  eq([claimOffline(back), claimOffline(back), back.coins, back.offlinePending], [FULL, 0, FULL, 0]);
});

test('offline: thirty-minute visits add up to no more than one long absence', () => {
  const s = returning();
  let got = 0;
  for (let i = 1; i <= 24; i++) { offlineVisit(s, T0 + i * 30 * MIN); got += claimOffline(s); }
  assert(got <= 24, `12 h in half-hour steps paid ${got}: at most 1 coin a visit, about one basket`);
});

test('offline: a save from before the fields loads clean; junk is dropped', () => {
  const old = parseSave(JSON.stringify({ v: 1, coins: 50, throwsTotal: 20 }));
  eq([old.lastVisitMs, old.offlinePending, old.coins], [null, 0, 50]);
  eq(offlineVisit(old, T0), 0, 'no earlier visit recorded');
  const junk = parseSave(JSON.stringify({ v: 1, lastVisitMs: 'yesterday', offlinePending: -40 }));
  eq([junk.lastVisitMs, junk.offlinePending], [null, 0]);
});
