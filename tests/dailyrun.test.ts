// IMPROVEMENTS C3: the wind of the day's one-line goal and the Daily Run (one try a day on the day's shared seeds).
import { test, eq, assert } from './lib/t';
import { Game, CAUGHT_TICKS, DAILY_RUN_MIN_THROWS, MISSED_TICKS } from '../src/game/Game';
import { defaultSave, sanitize, type SaveV1 } from '../src/core/saveSchema';
import { applyWindGoalThrow, ensureWindGoalDay, windGoalCoins, windGoalView } from '../src/game/meta/WindGoal';
import { WIND_OF_DAY, WIND_GOAL_MIN } from '../src/game/data/windOfDay';
import type { WindOfDayIdT } from '../src/game/data/ids';
import { dayNumber } from '../src/game/meta/Daily';
import { IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import type { ThrowResult } from '../src/game/data/types';

const DAY = '2026-12-26', NEXT = '2026-12-27';
const res = (caught: boolean, items = 0): ThrowResult => ({ caught, haul: Array.from({ length: items }, () => ({ coins: 1 })) } as unknown as ThrowResult);
const fresh = (): SaveV1['daily']['windGoal'] => ({ day: DAY, progress: 0, done: false });

test('wind goal (C3): every wind has a goal with a locale key and a target ≥ 1; the reward is ≥ 20 coins', () => {
  for (const id of Object.keys(WIND_OF_DAY) as WindOfDayIdT[]) {
    const g = WIND_OF_DAY[id].goal;
    assert(g.target >= 1 && /^windGoal\./.test(g.textKey), `${id}: ${JSON.stringify(g)}`);
  }
  assert(windGoalCoins(defaultSave()) >= WIND_GOAL_MIN, 'reward floor');
});

test('wind goal (C3): catches count up, a streak keeps its best, a haul counts on a catch only; done once', () => {
  const c = fresh();
  for (let i = 0; i < 4; i++) eq(applyWindGoalThrow(c, 'calm', res(i !== 1), 1), false);
  eq([c.progress, c.done], [3, false]);
  eq(applyWindGoalThrow(c, 'calm', res(true), 1), false);
  eq(applyWindGoalThrow(c, 'calm', res(true), 1), true, 'the 5th catch completes calm');
  eq(applyWindGoalThrow(c, 'calm', res(true), 1), false, 'paid once');
  const s = fresh();
  applyWindGoalThrow(s, 'tailwind', res(true), 2); applyWindGoalThrow(s, 'tailwind', res(false), 0);
  eq(s.progress, 2, 'a miss keeps the best streak');
  eq(applyWindGoalThrow(s, 'tailwind', res(true), 3), true, '3 in a row');
  const h = fresh();
  applyWindGoalThrow(h, 'dew', res(false, 6), 0);
  eq(h.progress, 0, 'a dropped haul does not count');
  eq(applyWindGoalThrow(h, 'dew', res(true, 4), 1), true);
});

test('wind goal (C3): a new day resets progress; a stale save reads as fresh; the save sanitizes it', () => {
  const g = { day: DAY, progress: 3, done: true };
  eq(ensureWindGoalDay(g, DAY), false);
  eq(ensureWindGoalDay(g, NEXT), true);
  eq(g, { day: NEXT, progress: 0, done: false });
  const s = defaultSave(); s.daily.windGoal = { day: DAY, progress: 4, done: true };
  eq([windGoalView(s, 'calm', NEXT).progress, windGoalView(s, 'calm', NEXT).done], [0, false]);
  eq([windGoalView(s, 'calm', DAY).progress, windGoalView(s, 'calm', DAY).done], [4, true]);
  const bad = sanitize({ ...defaultSave(), daily: { lastBasketDay: null, loginStreak: 0, lastSeenDay: null, dailyRunDay: 'x', windGoal: { day: 5, progress: -3, done: 'y' } } });
  eq(bad.daily.dailyRunDay, null);
  eq(bad.daily.windGoal, { day: null, progress: 0, done: false });
  eq(sanitize({}).daily.windGoal, { day: null, progress: 0, done: false }, 'old saves get the field');
});

test('wind goal (C3): Game pays it once through onWindGoal on the throw that completes it', () => {
  const s = defaultSave(); s.daily.windGoal = { day: DAY, progress: 4, done: false };
  const paid: number[] = [];
  let cx = 0; // E11: a first find in the haul pays its codex bonus into the same wallet
  const g = new Game(s, 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onWindGoal: (n) => paid.push(n), onCodex: (f) => { cx += f.coins; } }, 'calm', DAY);
  const expect = windGoalCoins(s);
  g.step(PRESS); for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
  let n = 0;
  while (g.state === 'FLIGHT' && n++ < 4000) g.step(IDLE);
  eq(g.state, 'CAUGHT', 'assisted first catch');
  eq(paid, [expect]);
  eq(g.save.daily.windGoal.done, true);
  eq(g.save.coins, (g.lastBank?.bank ?? 0) + expect + cx, 'catch bank + wind goal (+ codex finds)');
});

function daily(day: string, runSeed: number, over: Partial<SaveV1> = {}): Game {
  return new Game({ ...defaultSave(), throwsTotal: DAILY_RUN_MIN_THROWS, ...over }, runSeed, { onSaveDirty: () => undefined, onEvents: () => undefined }, 'calm', day);
}
/** one throw the player never catches (past the assist throws): flies, passes the hand, MISSED → RUN_SUMMARY */
function missOnce(g: Game): void {
  g.step(PRESS); for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
  let n = 0;
  while (g.state === 'FLIGHT' && n++ < 4000) g.step(IDLE);
  for (let i = 0; i < Math.max(MISSED_TICKS, CAUGHT_TICKS); i++) g.step(IDLE);
}

test('daily run (C3): offered after the coach, once a day; starting it uses the day; the next day offers it again', () => {
  eq(daily(DAY, 7, { throwsTotal: DAILY_RUN_MIN_THROWS - 1 }).dailyRunOffered, false, 'not during the coach');
  const g = daily(DAY, 7);
  eq(g.dailyRunOffered, true);
  eq(g.startDailyRun(), true);
  eq([g.dailyRun, g.save.daily.dailyRunDay, g.dailyRunOffered], [DAY, DAY, false]);
  eq(g.startDailyRun(), false, 'no second start');
  missOnce(g);
  eq(g.state, 'RUN_SUMMARY');
  eq(g.summary?.daily, { day: dayNumber(DAY) }, 'the summary posts to today\'s board');
  g.throwAgain();
  eq(g.dailyRun, null, 'the run ended');
  eq(g.dailyRunOffered, false, 'one try a day');
  eq(g.saveUsed, false, 'B2: the ranked run left the free save alone');
  missOnce(g);
  eq(g.summary?.daily ?? null, null, 'the next run is a normal one');
  eq(daily(NEXT, 7, { daily: { ...defaultSave().daily, dailyRunDay: DAY } }).dailyRunOffered, true, 'tomorrow is a new try');
});

test('daily run (C3): the same day gives every player the same throw seeds; another day or a normal run differs', () => {
  const seeds = (g: Game, n: number): number[] => {
    const out: number[] = [];
    for (let k = 0; k < n; k++) {
      g.step(PRESS); out.push(g.st?.seed ?? -1);
      for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
      let m = 0;
      while (g.state === 'FLIGHT' && m++ < 4000) { if (g.st?.phase === 'RETURN' && Math.abs(g.st.x) < 400) g.step(PRESS); else g.step(IDLE); }
      for (let i = 0; i < Math.max(MISSED_TICKS, CAUGHT_TICKS); i++) g.step(IDLE);
      g.throwAgain();
      if (g.state !== 'READY') break;
    }
    return out;
  };
  const a = daily(DAY, 7), b = daily(DAY, 99, { throwsTotal: 40 });
  a.startDailyRun(); b.startDailyRun();
  const sa = seeds(a, 1), sb = seeds(b, 1);
  eq(sa, sb, 'same first seed on the same day');
  const c = daily(NEXT, 7); c.startDailyRun();
  assert(seeds(c, 1)[0] !== sa[0], 'another day, another course');
  const d = daily(DAY, 7);
  assert(seeds(d, 1)[0] !== sa[0], 'a normal run keeps its own seeds');
});

test('daily run (C3): starting it from READY ends the run so far (banked coins stay)', () => {
  const g = daily(DAY, 7);
  g.run.throws = 2; g.run.bank = 50; g.save.coins = 50;
  const runs = g.save.runsTotal;
  eq(g.startDailyRun(), true);
  eq([g.run.throws, g.run.bank, g.save.runsTotal, g.save.coins], [0, 0, runs + 1, 50]);
});
