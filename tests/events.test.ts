import { test, eq, assert } from './lib/t';
import { defaultSave } from '../src/core/saveSchema';
import { EVENT } from '../src/game/data/events';
import { newEventState, armEvent, settleEventThrow, chainCoins, eventStreakAdd, type ArmCtx } from '../src/game/meta/Events';
import { chunkContent, chunkCached, ID_STRIDE, RELIC_SLOT } from '../src/game/sim/ChunkSpawner';
import { applyObject } from '../src/game/sim/Pickup';
import { createThrow } from '../src/game/sim/Flight';
import { Game } from '../src/game/Game';
import { basketCoins } from '../src/game/meta/Economy';

const ctx = (o: Partial<ArmCtx> = {}): ArmCtx => ({ runsTotal: 2, throwsTotal: 20, runThrows: 0, daily: false, ...o });
const quiet = { onSaveDirty: (): void => undefined, onEvents: (): void => undefined };

test('events: armed on every third run, never in the coach, the Daily Run or mid-run; the three kinds come round', () => {
  const e = newEventState();
  eq([armEvent(e, ctx({ runsTotal: 0 })), armEvent(e, ctx({ runsTotal: 1 }))], [null, null]);
  eq([armEvent(e, ctx({ throwsTotal: EVENT.minThrows - 1 })), armEvent(e, ctx({ daily: true })), armEvent(e, ctx({ runThrows: 1 }))], [null, null, null]);
  const seen: Array<string | null> = [];
  for (let runsTotal = 2; runsTotal <= 11; runsTotal += 3) { seen.push(armEvent(e, ctx({ runsTotal }))); e.current = null; }
  eq(seen, ['gold', 'wind', 'chain', 'gold']);
});

test('events: after 150 s with none, any READY arms one; two events are never a single run apart', () => {
  const e = newEventState();
  e.ticks = EVENT.afterTicks - 1;
  eq(armEvent(e, ctx({ runsTotal: 0, runThrows: 4 })), null);
  e.ticks++;
  assert(armEvent(e, ctx({ runsTotal: 1, runThrows: 4 })) !== null, 'armed by time');
  e.current = null;
  eq(armEvent(e, ctx({ runsTotal: 2 })), null, 'one run later is too soon');
  assert(armEvent(e, ctx({ runsTotal: 5 })) !== null, 'the cadence goes on');
});

test('events: lasts 3 throws; the chain event pays only when all three are caught, never over half a basket', () => {
  const s = defaultSave();
  eq([eventStreakAdd('chain'), eventStreakAdd('gold'), eventStreakAdd(null)], [1, 0, 0]);
  assert(chainCoins(s) >= EVENT.chain.minCoins && chainCoins(s) <= Math.max(EVENT.chain.minCoins, basketCoins(s.upgrades, 0) / 2), `chain ${chainCoins(s)}`);
  const run = (catches: boolean[]): number[] => {
    const e = newEventState(); e.current = { id: 'chain', left: EVENT.throws, catches: 0 };
    const paid = catches.map((c) => settleEventThrow(e, 'chain', c, s));
    eq(e.current, null);
    return paid;
  };
  eq(run([true, true, true]), [0, 0, chainCoins(s)]);
  eq(run([true, false, true]), [0, 0, 0]);
  const e = newEventState(); e.current = { id: 'gold', left: 3, catches: 0 };
  eq([settleEventThrow(e, null, true, s), e.current.left], [0, 3], 'a plain throw does not count');
});

test('events: extra loot is appended — plain chunks are untouched, ids stay unique and under the relic slot', () => {
  let gold = 0, rings = 0;
  for (let seed = 1; seed <= 20; seed++) for (let c = 0; c < 40; c++) {
    const base = chunkContent(seed, c, { relicsRetrieved: 5 });
    for (const event of ['gold', 'wind', 'chain'] as const) {
      const got = chunkContent(seed, c, { relicsRetrieved: 5, event });
      eq(got.slice(0, base.length), base);
      const extra = got.slice(base.length);
      eq(new Set(got.map((o) => o.id)).size, got.length);
      assert(extra.every((o) => o.id % ID_STRIDE < RELIC_SLOT && o.x >= c * 1000 && o.x < (c + 1) * 1000), 'inside its chunk');
      if (event === 'chain') eq(extra.length, 0);
      if (event === 'gold') { assert(extra.every((o) => o.gold && (o.kind === 'apple' || o.kind === 'pear')), 'fruit'); gold += extra.length; }
      if (event === 'wind') { assert(extra.every((o) => o.kind === 'updraftRing' || o.kind === 'star'), 'wind loot'); rings += extra.filter((o) => o.kind === 'updraftRing').length; }
    }
    eq(chunkCached(seed, c, { relicsRetrieved: 5 }).length, base.length, 'the memo keys on the event');
  }
  assert(gold > 600 && rings > 200, `gold ${gold} rings ${rings}`);
});

test('events: golden fruit pays ×2 and weighs half', () => {
  const s = defaultSave();
  const g = new Game(s, 1, quiet);
  const o = { id: 1, kind: 'apple' as const, x: 500, y: 200, r: 14, band: false, gustSign: 1 as const };
  const plain = createThrow(1, g.loadout()), golden = createThrow(1, g.loadout());
  applyObject(plain, o, []); applyObject(golden, { ...o, gold: true }, []);
  const a = plain.haul[0], b = golden.haul[0];
  assert(!!a && !!b, 'both hauled');
  eq([b?.coins, b?.effMass], [(a?.coins ?? 0) * EVENT.gold.coinMul, (a?.effMass ?? 0) * EVENT.gold.massMul]);
});

test('events: Game arms on the third run, the throw carries it, the Daily Run stays plain, a miss ends it', () => {
  const s = defaultSave(); s.throwsTotal = 20; s.runsTotal = 2;
  const g = new Game(s, 1, quiet);
  eq(g.events.current, { id: 'gold', left: 3, catches: 0 });
  g.step({ pressed: true, released: false, down: true });
  eq(g.st?.event, 'gold');
  let n = 0; while (g.state !== 'RUN_SUMMARY' && n++ < 8000) g.step({ pressed: false, released: false, down: false });
  eq([g.state, g.events.current], ['RUN_SUMMARY', null]);
  g.throwAgain();
  eq(g.events.current, null, 'the next run is plain');
  const d = new Game({ ...defaultSave(), throwsTotal: 20, runsTotal: 2 }, 1, quiet, 'calm', '2026-12-28');
  assert(d.startDailyRun(), 'daily starts');
  eq([d.events.current, d.loadout().event], [null, null]);
});
