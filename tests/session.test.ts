import { test, eq, assert } from './lib/t';
import { defaultSave, parseSave, type SaveV1 } from '../src/core/saveSchema';
import { newSessionRewards, setSessionHidden, sessionElapsedMs, sessionCoins, claimSessionRewards, nextSessionReward } from '../src/game/meta/Session';
import { basketCoins, cheapestNext } from '../src/game/meta/Economy';
import { UPGRADE_IDS, UPGRADE_MAX } from '../src/game/data/ids';

const SEC = 1000, MIN = 60 * SEC;

const MARKS = [2, 5, 8, 10, 12];

test('session: nothing before 2 min; 2, 5, 8, 10 and 12 min pay once each; nothing after', () => {
  const r = newSessionRewards(), s = defaultSave(), c = sessionCoins(s);
  eq(claimSessionRewards(r, s, 2 * MIN - 1), []);
  eq(nextSessionReward(r, 50 * SEC), { min: 2, leftSec: 70 });
  MARKS.forEach((min, i) => {
    eq(nextSessionReward(r, (min - 1) * MIN), { min, leftSec: 60 });
    eq(claimSessionRewards(r, s, min * MIN), [{ min, coins: c }]);
    eq([claimSessionRewards(r, s, min * MIN), s.coins], [[], (i + 1) * c]);
  });
  eq([claimSessionRewards(r, s, 99 * MIN), nextSessionReward(r, 99 * MIN)], [[], null]);
});

test('session: a long stretch without a check pays every milestone together, once', () => {
  const r = newSessionRewards(), s = defaultSave(), c = sessionCoins(s);
  eq(claimSessionRewards(r, s, 25 * MIN), MARKS.map((min) => ({ min, coins: c })));
  eq([claimSessionRewards(r, s, 25 * MIN), s.coins], [[], 5 * c]);
});

test('session: the next session starts over; the coins stay in the save and nothing else is stored', () => {
  const r = newSessionRewards(), s = defaultSave(), c = sessionCoins(s);
  claimSessionRewards(r, s, 12 * MIN);
  const back = parseSave(JSON.stringify(s));
  eq([back.coins, Object.keys(back).sort()], [5 * c, Object.keys(defaultSave()).sort()]);
  const next = newSessionRewards();
  eq(nextSessionReward(next, 0), { min: 2, leftSec: 120 });
  eq(claimSessionRewards(next, back, 1 * MIN), []);
  eq(claimSessionRewards(next, back, 2 * MIN).length, 1);
});

test('session: time in a hidden tab does not count', () => {
  const r = newSessionRewards(), start = 1000;
  setSessionHidden(r, true, start + 2 * MIN);
  setSessionHidden(r, true, start + 3 * MIN); // a second hidden event keeps the first stamp
  eq(sessionElapsedMs(r, start, start + 30 * MIN), 2 * MIN);
  setSessionHidden(r, false, start + 30 * MIN);
  setSessionHidden(r, false, start + 31 * MIN);
  eq(sessionElapsedMs(r, start, start + 33 * MIN), 5 * MIN);
});

test('session E27: five small rewards together stay within one upgrade price', () => {
  const s = defaultSave();
  for (let lv = 0; lv < 8; lv++) {
    for (const id of UPGRADE_IDS) s.upgrades[id] = Math.min(lv, UPGRADE_MAX[id] - 1);
    const total = 5 * sessionCoins(s), next = cheapestNext(s.upgrades)!;
    assert(total <= Math.max(25, next), `${next}: ${total}`);
  }
});

test('session: a fraction of the next upgrade, at most half of today\'s basket, at least 5; maxed accounts get 8', () => {
  const s = defaultSave();
  s.daily.loginStreak = 1;
  eq([cheapestNext(s.upgrades), basketCoins(s.upgrades, 1), sessionCoins(s)], [36, 24, 5]);
  const check = (v: SaveV1): void => {
    const n = sessionCoins(v), next = cheapestNext(v.upgrades)!;
    assert(n >= 5 && n <= Math.floor(basketCoins(v.upgrades, v.daily.loginStreak) / 2) && n <= Math.max(5, Math.round(0.15 * next)), `${next}: ${n}`);
  };
  for (let lv = 0; lv < 8; lv++) for (const streak of [1, 2, 7]) {
    const v = defaultSave(); v.daily.loginStreak = streak;
    for (const id of UPGRADE_IDS) v.upgrades[id] = Math.min(lv, UPGRADE_MAX[id] - 1);
    check(v);
  }
  for (const id of UPGRADE_IDS) s.upgrades[id] = UPGRADE_MAX[id];
  eq(sessionCoins(s), 8);
});
