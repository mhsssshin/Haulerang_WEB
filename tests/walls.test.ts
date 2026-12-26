// E8: break walls on the out leg (data/walls.ts) — smash with momentum to spare, otherwise rebound and come home.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { WALLS } from '../src/game/data/walls';
import { UPGRADE_MAX } from '../src/game/data/ids';
import type { ThrowState, SimEvent } from '../src/game/sim/types';

/** an empty-world throw (no objects) with the walls switched back on, flown until it is over */
function fly(arm: number, walls: boolean, windTicks = 36): { st: ThrowState; ev: SimEvent[]; turnM: number } {
  const st = createThrow(1, loadout({ levels: { arm, twist: Math.round(arm * 10 / 12) } }), { world: false });
  if (walls) st.wallsBroken = 0;
  const ev: SimEvent[] = [...stepThrow(st, PRESS)];
  for (let i = 1; i < windTicks; i++) ev.push(...stepThrow(st, HOLD));
  ev.push(...stepThrow(st, RELEASE));
  let turnM = 0;
  for (let i = 0; i < 6000 && !isOver(st); i++) { const e = stepThrow(st, IDLE); ev.push(...e); for (const x of e) if (x.type === 'turn') turnM = x.distanceM; }
  return { st, ev, turnM };
}
const walls = (ev: SimEvent[]): Array<Extract<SimEvent, { type: 'wall' }>> => ev.filter((e): e is Extract<SimEvent, { type: 'wall' }> => e.type === 'wall');

test('walls: data at 100 / 250 / 500 m, ascending; empty world has none', () => {
  eq(WALLS.map((w) => w.atM), [100, 250, 500]);
  assert(WALLS.every((w) => w.minRemM > 0), 'each wall has a margin');
  eq(walls(fly(16, false).ev).length, 0, 'world: false → no wall events');
});

test('walls: a throw with momentum to spare smashes through each wall it reaches, at most once each', () => {
  let smashed = 0;
  for (let arm = 0; arm <= UPGRADE_MAX.arm; arm++) {
    const { ev, turnM } = fly(arm, true), w = walls(ev);
    for (const e of w) if (e.broke) { smashed++; assert(turnM > (WALLS[e.index]?.atM ?? 0), `arm ${arm}: flew on past wall ${e.index}`); }
    eq(new Set(w.filter((e) => e.broke).map((e) => e.index)).size, w.filter((e) => e.broke).length, `arm ${arm}: no wall smashed twice`);
  }
  assert(smashed > 0, 'strong arms smash walls');
});

test('walls: a blocked blade rebounds at the wall, says how much speed it lacked, and costs at most minRemM of distance', () => {
  let blocked = 0;
  for (let arm = 0; arm <= UPGRADE_MAX.arm; arm++) for (const wt of [20, 28, 36]) {
    const free = fly(arm, false, wt), hit = fly(arm, true, wt);
    for (const e of walls(hit.ev)) {
      if (e.broke) continue;
      blocked++;
      const w = WALLS[e.index]; assert(w !== undefined, 'wall exists');
      if (!w) continue;
      assert(e.needPct >= 1, `needPct ${e.needPct}`);
      assert(hit.st.maxX <= w.atM * 10, `arm ${arm}: stopped at ${w.atM} m (maxX ${hit.st.maxX.toFixed(0)})`);
      assert(free.turnM - w.atM <= w.minRemM * 1.25 + 1, `arm ${arm} wt ${wt}: free flight turned ${free.turnM.toFixed(1)} m, ${(free.turnM - w.atM).toFixed(1)} past the wall`);
    }
    assert(hit.st.endReason !== null, `arm ${arm}: the throw ends (caught or missed), never hangs`);
  }
  assert(blocked > 0, 'some throws are blocked');
});
