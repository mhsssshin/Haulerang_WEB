import { test, eq, assert } from './lib/t';
import { defaultSave, parseSave, type SaveV1 } from '../src/core/saveSchema';
import { newSessionRewards, setSessionHidden, sessionElapsedMs, sessionCoins, claimSessionRewards, nextSessionReward } from '../src/game/meta/Session';
import { basketCoins, cheapestNext } from '../src/game/meta/Economy';
import { UPGRADE_IDS, UPGRADE_MAX } from '../src/game/data/ids';

const SEC = 1000, MIN = 60 * SEC;

test('session: nothing before 5 min; 5 and 10 min pay once each; nothing after', () => {
  const r = newSessionRewards(), s = defaultSave(), c = sessionCoins(s);
  eq(claimSessionRewards(r, s, 5 * MIN - 1), []);
  eq(nextSessionReward(r, 2 * MIN + 50 * SEC), { min: 5, leftSec: 130 });
  eq(claimSessionRewards(r, s, 5 * MIN), [{ min: 5, coins: c }]);
  eq([claimSessionRewards(r, s, 5 * MIN), claimSessionRewards(r, s, 9 * MIN), s.coins], [[], [], c]);
  eq(nextSessionReward(r, 9 * MIN), { min: 10, leftSec: 60 });
  eq(claimSessionRewards(r, s, 10 * MIN), [{ min: 10, coins: c }]);
  eq([claimSessionRewards(r, s, 10 * MIN), claimSessionRewards(r, s, 99 * MIN), s.coins, nextSessionReward(r, 99 * MIN)], [[], [], 2 * c, null]);
});

test('session: a long stretch without a check pays both milestones together, once', () => {
  const r = newSessionRewards(), s = defaultSave(), c = sessionCoins(s);
  eq(claimSessionRewards(r, s, 25 * MIN), [{ min: 5, coins: c }, { min: 10, coins: c }]);
  eq([claimSessionRewards(r, s, 25 * MIN), s.coins], [[], 2 * c]);
});

test('session: the next session starts over; the coins stay in the save and nothing else is stored', () => {
  const r = newSessionRewards(), s = defaultSave(), c = sessionCoins(s);
  claimSessionRewards(r, s, 10 * MIN);
  const back = parseSave(JSON.stringify(s));
  eq([back.coins, Object.keys(back).sort()], [2 * c, Object.keys(defaultSave()).sort()]);
  const next = newSessionRewards();
  eq(nextSessionReward(next, 0), { min: 5, leftSec: 300 });
  eq(claimSessionRewards(next, back, 4 * MIN), []);
  eq(claimSessionRewards(next, back, 5 * MIN).length, 1);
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

test('session: a fraction of the next upgrade, at most half of today\'s basket, at least 10; maxed accounts get 20', () => {
  const s = defaultSave();
  s.daily.loginStreak = 1;
  eq([cheapestNext(s.upgrades), basketCoins(s.upgrades, 1), sessionCoins(s)], [36, 24, 12]);
  s.daily.loginStreak = 7;
  eq(sessionCoins(s), 13, 'round(0.35 × 36): under the half-basket cap');
  const check = (v: SaveV1): void => {
    const n = sessionCoins(v), next = cheapestNext(v.upgrades)!;
    assert(n >= 10 && n <= Math.floor(basketCoins(v.upgrades, v.daily.loginStreak) / 2) && n <= Math.round(0.35 * next), `${next}: ${n}`);
  };
  for (let lv = 0; lv < 8; lv++) for (const streak of [1, 2, 7]) {
    const v = defaultSave(); v.daily.loginStreak = streak;
    for (const id of UPGRADE_IDS) v.upgrades[id] = Math.min(lv, UPGRADE_MAX[id] - 1);
    check(v);
  }
  for (const id of UPGRADE_IDS) s.upgrades[id] = UPGRADE_MAX[id];
  eq(sessionCoins(s), 20);
});
