// The first treasure and today's distance record (player feedback 1-C).
import { test, eq, assert } from './lib/t';
import { Game, CAUGHT_TICKS } from '../src/game/Game';
import { defaultSave, parseSave, sanitize } from '../src/core/saveSchema';
import { chunkContent, chunkCached } from '../src/game/sim/ChunkSpawner';
import { treasureDue } from '../src/game/meta/Treasure';
import { recordDistance, distanceView, newDistanceRecord } from '../src/game/meta/DailyDistance';
import { resolveDayKey } from '../src/core/dayKey';
import { TREASURE } from '../src/game/data/objects';
import { IDLE, PRESS } from './lib/loadout';
import type { SimEvent } from '../src/game/sim/types';

function firstThrow(seed: number, day = '2026-12-31'): { g: Game; ev: SimEvent[]; ticks: number } {
  const ev: SimEvent[] = [];
  const g = new Game(defaultSave(), seed, { onSaveDirty: () => undefined, onEvents: (e) => { ev.push(...e); } }, 'calm', day);
  g.step(PRESS);
  let ticks = 1;
  while ((g.state === 'WINDUP' || g.state === 'FLIGHT') && ticks < 2000) { g.step(IDLE); ticks++; }
  return { g, ev, ticks };
}

test('treasure: the first throw snags it and banks it on every seed, well inside 30 s of ticks', () => {
  const bad: number[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const { g, ev, ticks } = firstThrow(seed);
    const snag = ev.some((e) => e.type === 'snag' && e.treasure === true && e.kind === TREASURE.kind);
    if (!snag || g.state !== 'CAUGHT' || !g.lastResult?.haul.some((h) => h.treasure) || !g.run.treasure || ticks > 30 * 60) bad.push(seed);
  }
  eq(bad, []);
});

test('treasure: gone after the first catch; only the first three throws of a catch-less save carry it', () => {
  const { g } = firstThrow(7);
  eq(treasureDue(g.save), false);
  for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  g.throwAgain();
  g.step(PRESS);
  eq(g.st?.treasure, false);
  const s = defaultSave();
  s.throwsTotal = 2; eq(treasureDue(s), true);
  s.throwsTotal = 3; eq(treasureDue(s), false);
});

test('treasure: deterministic, a fixed place that leaves every other object of the chunk as it was', () => {
  for (const seed of [1, 7, 99]) {
    const plain = chunkContent(seed, 0, { relicsRetrieved: 0 }), withIt = chunkContent(seed, 0, { relicsRetrieved: 0, treasure: true });
    eq(withIt.filter((o) => !o.treasure), plain);
    eq(withIt, chunkContent(seed, 0, { relicsRetrieved: 0, treasure: true }));
    eq(withIt.filter((o) => o.treasure).map((o) => [o.kind, o.x]), [[TREASURE.kind, TREASURE.x]]);
    eq(chunkCached(seed, 0, { relicsRetrieved: 0, treasure: true }).length, plain.length + 1);
    eq(chunkCached(seed, 0, { relicsRetrieved: 0 }).length, plain.length, 'the memo keys on it');
  }
});

test('daily distance: best of the UTC day; the last played day becomes the one to beat at midnight UTC', () => {
  const r = newDistanceRecord();
  const before = resolveDayKey(Date.UTC(2026, 11, 30, 23, 59, 59), null, false), after = resolveDayKey(Date.UTC(2026, 11, 31, 0, 0, 0), null, false);
  eq([before, after], ['2026-12-30', '2026-12-31']);
  recordDistance(r, before, 38); recordDistance(r, before, 21);
  eq(distanceView(r, before), { todayM: 38, prevM: 0, yesterday: false, beaten: false });
  eq(distanceView(r, after), { todayM: 0, prevM: 38, yesterday: true, beaten: false }, 'read before the first throw of the day');
  recordDistance(r, after, 30);
  eq(distanceView(r, after), { todayM: 30, prevM: 38, yesterday: true, beaten: false });
  recordDistance(r, after, 45);
  eq(distanceView(r, after), { todayM: 45, prevM: 38, yesterday: true, beaten: true });
  eq(distanceView(r, '2027-01-03'), { todayM: 0, prevM: 45, yesterday: false, beaten: false }, 'days skipped');
  recordDistance(r, before, 99); // the clock moved back: the day is kept, nothing is lost
  eq([r.day, r.bestM, r.prevM], [after, 99, 38]);
});

test('daily distance: a throw records it (caught or not), it survives a save round trip, an older save starts empty', () => {
  const { g } = firstThrow(7);
  const m = g.lastResult?.distanceM ?? 0;
  assert(m > 0, 'flew');
  eq([g.save.daily.distance.day, g.save.daily.distance.bestM], ['2026-12-31', m]);
  eq(parseSave(JSON.stringify(g.save)).daily.distance, g.save.daily.distance);
  eq(sanitize({ v: 2, daily: { lastSeenDay: '2026-12-30' } }).daily.distance, newDistanceRecord());
  eq(sanitize({ daily: { distance: { day: 'junk', bestM: -5, prevM: 'x' } } }).daily.distance, newDistanceRecord());
});
