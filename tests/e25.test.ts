// IMPROVEMENTS E25: the reaction cam is the same on the way home as on the way out; items snagged on the way home carry
// to the next throw, once; the sky lane holds seeded loot above the fruit band that only a boost reaches.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { Renderer } from '../src/render/Renderer';
import { Game, CAUGHT_TICKS } from '../src/game/Game';
import { defaultSave, sanitize, parseSave } from '../src/core/saveSchema';
import { createThrow, stepThrow, isOver, endMiss } from '../src/game/sim/Flight';
import { loadItem, useItem, swapItems, carryOver } from '../src/game/sim/Items';
import { cloneThrow } from '../src/game/sim/Predict';
import { chunkContent, type Spawn } from '../src/game/sim/ChunkSpawner';
import { arcPx } from '../src/game/sim/GlideLine';
import { ITEMS } from '../src/game/data/items';
import { SKY } from '../src/game/data/space';
import { TUNING } from '../src/game/data/tuning';
import type { ThrowState, SimEvent } from '../src/game/sim/types';

/** a 2D context that does nothing but remember every opacity it was given */
function fakeCtx(alphas: number[]): CanvasRenderingContext2D {
  const props: Record<string | symbol, unknown> = {};
  return new Proxy(props, {
    get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 100 }) : () => undefined),
    set: (o, k, v) => { if (k === 'globalAlpha') alphas.push(v as number); o[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

interface CamHost {
  portrait: boolean; mobile: boolean;
  pipView: { scale: number; alpha: number; box: { x: number; y: number; w: number; h: number } | null };
  pipCam(c: CanvasRenderingContext2D, g: unknown, bladeSx: number, dtSec: number): void;
}

test('E25 reaction cam: the way home draws it at the same scale, box and opacity 1 as the way out (3 layouts)', () => {
  for (const [portrait, mobile] of [[false, false], [false, true], [true, true]] as const) {
    const r = new Renderer() as unknown as CamHost;
    r.portrait = portrait; r.mobile = mobile;
    const st = createThrow(1, loadout(), { world: false });
    stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
    const g = { st, state: 'FLIGHT' }, alphas: number[] = [], c = fakeCtx(alphas);
    const draw = (bladeSx: number): CamHost['pipView'] => { for (let i = 0; i < 60; i++) r.pipCam(c, g, bladeSx, 1 / 60); return r.pipView; };
    const out = draw(400);
    eq(st.phase, 'OUT');
    while (st.phase === 'OUT') stepThrow(st, IDLE);
    eq(st.phase, 'RETURN');
    const home = draw(400);
    st.x = 5; st.vx = -300; // the catch window is open
    const catching = draw(1100);
    for (const v of [out, home, catching]) eq([v.scale, v.alpha], [1, 1], 'full size, opaque');
    eq(home.box, out.box, 'same box on the way home');
    eq(catching.box, out.box, 'same box with the catch window open');
    assert(alphas.length > 0 && alphas.every((a) => a > 0), 'drawn');
    eq(alphas[0], 1, 'first draw opaque');
  }
});

test('E25 carry: only items snagged on the way home, unused, in queue order; use and swap keep the marks straight', () => {
  const st = createThrow(1, loadout({ swap: true }), { world: false });
  stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
  const ev: SimEvent[] = [];
  loadItem(st, 'magnet', ev); // on the way out: never carries
  eq(carryOver(st), []);
  while (st.phase === 'OUT') stepThrow(st, IDLE);
  loadItem(st, 'midas', ev); loadItem(st, 'feather', ev); loadItem(st, 'rocket', ev); // the queue is full: the rocket is lost
  eq(st.queue, ['magnet', 'midas', 'feather']);
  eq(carryOver(st), ['midas', 'feather']);
  eq(carryOver(st, 'rocket'), ['midas', 'feather'], 'two places beside the equipped item');
  eq(cloneThrow(st).kept, st.kept);
  swapItems(st, ev); eq(st.queue, ['midas', 'magnet', 'feather']); eq(carryOver(st), ['midas', 'feather']);
  useItem(st, ev); eq(st.queue, ['magnet', 'feather']); eq(carryOver(st), ['feather'], 'a used item does not carry');
});

test('E25 carry: the next throw starts with them behind the equipped item, never past the queue', () => {
  eq(createThrow(1, loadout({ carry: ['midas', 'midas'] })).queue, ['midas', 'midas']);
  const st = createThrow(1, loadout({ startItem: 'rocket', carry: ['midas', 'feather', 'magnet'] }));
  eq(st.queue, ['rocket', 'midas', 'feather']); eq(st.queue.length, ITEMS.queueMax);
  eq(carryOver(st), [], 'carried items are not carried again');
});

test('E25 carry: saved at the end of the throw (catch or miss), spent at the next launch, not twice after a reload', () => {
  for (const miss of [false, true]) {
    let dirty = 0; const toasts: string[][] = [];
    const g = new Game(defaultSave(), 7, { onSaveDirty: () => { dirty++; }, onEvents: () => undefined, onCarry: (i) => { toasts.push(i); } });
    g.saveUsed = true; // B2: the miss under test ends the run
    const launch = (): ThrowState => {
      g.step(PRESS); let n = 0;
      while (g.state === 'WINDUP' && n++ < 100) g.step(IDLE);
      const st = g.st; assert(!!st, 'in flight'); st.world = false; st.queue = []; st.kept = []; // drop the slot's own items
      return st;
    };
    const st = launch();
    let n = 0; while (st.phase === 'OUT' && n++ < 2000) g.step(IDLE);
    loadItem(st, 'midas', []);
    if (miss) endMiss(st, 'ground', []);
    n = 0; while (g.state === 'FLIGHT' && n++ < 2000) g.step(IDLE); // the first throws catch themselves
    if (miss) g.step(IDLE);
    eq(g.save.carryItems, ['midas'], miss ? 'kept after a miss' : 'kept after a catch');
    if (miss) {
      // the miss ends the throw through the Game: step it over
      eq(g.summary?.saved, ['midas'], 'the summary says so'); eq(toasts.length, 0);
    } else eq(toasts, [['midas']], 'a catch toasts it');
    const stored = JSON.stringify(g.save);
    eq(parseSave(stored).carryItems, ['midas'], 'survives a reload');
    for (let i = 0; i < CAUGHT_TICKS + 100; i++) g.step(IDLE);
    if (g.state === ('RUN_SUMMARY' as Game['state'])) g.throwAgain();
    eq(g.state, 'READY');
    g.step(PRESS);
    eq(g.st?.queue, ['midas'], 'ready at the start of the next throw');
    eq(g.save.carryItems, ['midas'], 'still saved until it launches');
    const before = dirty;
    let k = 0; while (g.state === ('WINDUP' as Game['state']) && k++ < 100) g.step(IDLE);
    eq(g.save.carryItems, [], 'spent at the launch'); assert(dirty > before, 'and persisted');
    eq(parseSave(JSON.stringify(g.save)).carryItems, [], 'a reload gives nothing back');
  }
});

test('E25 carry: the save keeps only real items, at most a queue of them', () => {
  eq(sanitize({ v: 1 }).carryItems, []);
  eq(sanitize({ v: 1, carryItems: 'rocket' }).carryItems, []);
  eq(sanitize({ v: 1, carryItems: ['rocket', 'bogus', 7, 'mega', 'rocket', 'midas'] }).carryItems, ['rocket', 'magnet', 'rocket']);
});

const skyOf = (seed: number, c: number, relics = 5): Spawn[] => chunkContent(seed, c, { relicsRetrieved: relics }).filter((o) => o.sky);

test('E25 sky lane: seeded and pure, above the fruit band, about chance a chunk, none in the mist or the first metres', () => {
  let formations = 0, chunks = 0; const kinds = new Set<string>();
  for (let seed = 1; seed <= 150; seed++) for (let c = 1; c <= 20; c++) {
    const a = skyOf(seed, c);
    eq(JSON.stringify(a), JSON.stringify(skyOf(seed, c)), 'same seed, same loot');
    chunks++; if (a.length) formations++;
    for (const o of a) {
      kinds.add(o.kind);
      const above = o.y - TUNING.hand.y - arcPx(o.x);
      assert(above >= SKY.floorPx - 1e-6 && above <= SKY.floorPx + SKY.bowPx + 1e-6, `${above} above the band`);
      assert(o.x >= SKY.minXPx && o.x >= c * TUNING.chunkLengthPx && o.x <= (c + 1) * TUNING.chunkLengthPx, 'inside its chunk');
    }
  }
  const rate = formations / chunks;
  assert(Math.abs(rate - SKY.chance) < 0.05, `rate ${rate.toFixed(2)}`);
  eq([...kinds].sort(), ['capsule', 'gem', 'pear', 'star', 'updraftRing']);
  assert(JSON.stringify(skyOf(1, 3)) !== JSON.stringify(skyOf(2, 3)) || JSON.stringify(skyOf(1, 4)) !== JSON.stringify(skyOf(2, 4)), 'seeds differ');
  for (let seed = 1; seed <= 40; seed++) eq(skyOf(seed, 3, 0).length, 0, 'misty');
});

test('E25 sky lane: a plain flight passes under it, a rocket or an updraft reaches it', () => {
  const RELICS = ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'] as const;
  const got = (boost: boolean): number => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const st = createThrow(seed, loadout({ levels: { arm: 6, twist: 5 }, relics: [...RELICS], startItem: boost ? 'rocket' : null }));
      stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
      let k = 0;
      while (!isOver(st) && st.phase === 'OUT' && k++ < 6000) {
        // updrafts and gusts of the world would boost the plain flight too: drop them for it
        if (!boost) { st.gustVy = Math.min(0, st.gustVy); }
        const before = st.snagged.length;
        stepThrow(st, boost && st.x > 400 && st.queue[0] === 'rocket' ? { ...IDLE, use: true } : IDLE);
        for (const id of st.snagged.slice(before)) if (skyOf(seed, Math.floor(id / 1000)).some((o) => o.id === id)) n++;
      }
    }
    return n;
  };
  const plain = got(false), boosted = got(true);
  assert(boosted >= 40 && boosted >= plain * 5, `boosted ${boosted}, plain ${plain}`);
});
