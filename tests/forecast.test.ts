// 1-B: the pre-throw forecast agrees with the sim, and birds / branches are deterministic, avoidable and telegraphed.
import { test, eq, assert, near } from './lib/t';
import { loadout } from './lib/loadout';
import { createThrow } from '../src/game/sim/Flight';
import { windAxAt, updraftColumnX, SEA_BAND_PX } from '../src/game/sim/Wind';
import { dayWind, routeAhead, pickMarks } from '../src/game/sim/Forecast';
import { obstacleIn, obstaclesBetween, obstacleY, stepObstacles, type Obstacle } from '../src/game/sim/Obstacles';
import { OBSTACLE } from '../src/game/data/obstacles';
import { TUNING } from '../src/game/data/tuning';
import { WALLS } from '../src/game/data/walls';
import { WIND_OF_DAY, WIND_ORDER } from '../src/game/data/windOfDay';
import type { SimEvent, ThrowState } from '../src/game/sim/types';

const FROM = OBSTACLE.fromThrow;
function find(kind: Obstacle['kind']): { seed: number; o: Obstacle } {
  for (let seed = 1; seed < 500; seed++) for (let c = 0; c < 4; c++) { const o = obstacleIn(seed, c, FROM); if (o?.kind === kind) return { seed, o }; }
  throw new Error(`no ${kind}`);
}
/** a blade about to cross `o` this tick at height `y` */
function crossing(seed: number, o: Obstacle, y: number): ThrowState {
  const st = createThrow(seed, loadout({ throwIndex: FROM }));
  st.phase = 'OUT'; st.x = o.x + 5; st.y = y; st.vx = 1000; st.s = 0.9; st.flightTicks = 30;
  return st;
}
const meet = (st: ThrowState, o: Obstacle, stretch: boolean): SimEvent[] => { const ev: SimEvent[] = []; stepObstacles(st, o.x - 5, st.y, stretch, ev); return ev; };

test('forecast: the day wind arrow matches windOfDay (forward / lift / gust / none), bought Tailwind included', () => {
  for (const id of WIND_ORDER) {
    const m = WIND_OF_DAY[id].mods, w = dayWind(id);
    eq(w.dir, m.v0Mul ? 'forward' : m.sagMul ? 'lift' : m.gustMul ? 'gust' : 'none', id);
  }
  eq(dayWind('tailwind').pct, 8);
  eq(dayWind('calm', true).dir, 'forward');
});

test('forecast: sea-wind marks point the way windAxAt blows, updraft marks sit on updraftColumnX', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const marks = routeAhead({ seed, throwIndex: 0, relicsRetrieved: 2, event: null }, 0, 14000);
    const sea = marks.filter((m) => m.type === 'sea');
    assert(sea.length > 0, 'the cliffs have sea wind');
    for (const m of sea) if (m.type === 'sea') eq(m.dir, Math.sign(windAxAt(seed, m.x)), `seed ${seed} at ${m.x}`);
    // every band in the cliffs blows the way of the latest mark at or before it
    for (let x = 3000; x < 7000; x += SEA_BAND_PX) {
      const last = sea.filter((m) => m.x <= x).pop();
      eq(last && last.type === 'sea' ? last.dir : 0, Math.sign(windAxAt(seed, x)), `band ${x}`);
    }
    for (const m of marks) if (m.type === 'updraft') eq(m.x, updraftColumnX(seed, Math.floor(m.x / TUNING.chunkLengthPx)));
  }
});

test('obstacles: a pure function of (seed, chunk, throw); none in the coached throws, the first 60 m or on a wall', () => {
  let birds = 0, branches = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const all = obstaclesBetween(seed, FROM, 0, 14000);
    eq(all, obstaclesBetween(seed, FROM + 3, 0, 14000));
    eq(obstaclesBetween(seed, FROM - 1, 0, 14000), []);
    for (const o of all) {
      assert(o.x >= OBSTACLE.minM * TUNING.pxPerM && o.x > TUNING.noHazardBeforeM * TUNING.pxPerM, `early at ${o.x}`);
      assert(WALLS.every((w) => Math.abs(o.x - w.atM * TUNING.pxPerM) >= OBSTACLE.wallClearPx), 'clear of walls');
      if (o.kind === 'bird') birds++; else branches++;
    }
  }
  assert(birds > 100 && branches > 100, `both kinds appear (${birds}, ${branches})`);
});

test('obstacles: the forecast lists exactly what the sim will meet, and the card keeps room for obstacles', () => {
  const { seed, o } = find('bird');
  const marks = routeAhead({ seed, throwIndex: FROM, relicsRetrieved: 0, event: null }, 0, o.x);
  assert(marks.some((m) => m.type === 'bird' && m.x === o.x), 'bird forecast');
  const picked = pickMarks(routeAhead({ seed, throwIndex: FROM, relicsRetrieved: 5, event: null }, 0, 20000));
  assert(picked.length <= 4 && picked.filter((m) => m.type === 'bird' || m.type === 'branch').length >= 3, JSON.stringify(picked));
});

test('obstacles: a branch slows the blade; holding slips past, shields block, and a miss by height does nothing', () => {
  const { seed, o } = find('branch');
  const hit = crossing(seed, o, o.y);
  eq(meet(hit, o, false), [{ type: 'obstacle', kind: 'branch', outcome: 'hit', x: o.x }]);
  near(hit.vx, 1000 * OBSTACLE.branch.vxMul, 1e-9);
  for (const [stretch, rocket, outcome] of [[true, 0, 'dodge'], [false, 10, 'block']] as const) {
    const st = crossing(seed, o, o.y); st.rocketTicks = rocket;
    eq((meet(st, o, stretch)[0] as { outcome: string }).outcome, outcome);
    eq(st.vx, 1000);
  }
  eq(meet(crossing(seed, o, o.y + o.halfPx + 1), o, false), []);
  const home = crossing(seed, o, o.y); home.phase = 'RETURN';
  eq(meet(home, o, false), [], 'the way home is never disturbed');
});

test('obstacles: the bird swings across the path (timing matters), costs speed and a little spin, never ends a throw', () => {
  const { seed, o } = find('bird');
  const st = crossing(seed, o, 0);
  st.y = obstacleY(o, st.flightTicks);
  eq((meet(st, o, false)[0] as { outcome: string }).outcome, 'hit');
  near(st.vx, 1000 * OBSTACLE.bird.vxMul, 1e-9);
  near(st.s, 0.9 - OBSTACLE.bird.spinLoss, 1e-9);
  const low = crossing(seed, o, 0); low.y = obstacleY(o, low.flightTicks); low.s = TUNING.stallSpin + 0.02;
  meet(low, o, false);
  near(low.s, TUNING.stallSpin + 0.02, 1e-9, 'no spin is taken near the stall');
  const ys = Array.from({ length: OBSTACLE.bird.periodTicks }, (_, i) => obstacleY(o, i));
  assert(Math.max(...ys) - Math.min(...ys) > 2 * o.halfPx + 100, 'it leaves the path for part of its swing');
  near(obstacleY(o, 7), obstacleY(o, 7 + OBSTACLE.bird.periodTicks), 1e-6, 'periodic');
});
