// TEST_PLAN §2 items 2–3: the same real-time input timeline → identical per-tick sim hashes and ThrowResults at
// any refresh rate / jitter, and with catch cam / slow-mo / hit-stop on or off; recorded inputs replay exactly.
import { test, eq, assert } from './lib/t';
import { drive, type RawInput } from './lib/fakeRaf';
import { Session } from './lib/session';
import { loadout } from './lib/loadout';
import { ticksToHand } from '../src/game/sim/Catch';
import { FIXED_DT } from '../src/config';
import type { TickInput } from '../src/game/sim/types';
import type { Loadout } from '../src/game/data/types';
import type { TickScale } from '../src/core/Engine';

interface Script {
  hold: number;                       // held wind-up ticks
  stretch?: [number, number];         // flight ticks [from, to) holding in OUT
  presses?: number[];                 // tap when ticksToHand first ≤ each value (in order, after any whiff lock)
  gap?: number;                       // idle ticks in READY before the press
}
// 12 throws: assisted, weak, PERFECT, stretch, early whiff then catch, late catch, pass, stall, ground, …
const SCRIPTS: Script[] = [
  { hold: 36 },                                   // 0 assisted auto-catch (PERFECT throw)
  { hold: 12, stretch: [5, 25] },                 // 1 weak, short stretch, assisted
  { hold: 40, presses: [1] },                     // 2 assisted window, press at ~0
  { hold: 36, presses: [0] },                     // 3 catch (PERFECT/GOOD timing)
  { hold: 30, presses: [40, 0] },                 // 4 early whiff, lock, then catch
  { hold: 36, presses: [-2] },                    // 5 late catch inside passTicks
  { hold: 20 },                                   // 6 no press → passed
  { hold: 36, stretch: [0, 2000] },               // 7 stretch everything → ground/stall
  { hold: 35, stretch: [10, 70], presses: [3] },  // 8 stretch then catch
  { hold: 50, presses: [12] },                    // 9 wide window (throw < 10) early edge
  { hold: 36, presses: [30, 15, 0] },             // 10 two early whiffs
  { hold: 8, presses: [2] },                      // 11 tap-like weak throw
];
const ALL_RELICS: Loadout['relics'] = ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'];
const LOADOUT = (idx: number): Loadout => {
  if (idx === 7) return loadout({ throwIndex: idx, levels: { arm: 9, twist: 0 } });    // stall-prone
  // throws 6 and 10 have no relics: they carry the kite (heavy) through misty Meadows; the rest fly a clear world
  const relics = idx === 6 || idx === 10 ? [] : ALL_RELICS;
  return loadout({ throwIndex: idx, levels: { arm: idx % 7, twist: Math.min(10, idx % 7), grip: idx % 4, aerofoil: idx % 3 }, streak: idx % 5, relics });
};

/** Reference run at the tick level; emits the raw real-time timeline that reproduces it through the engine. */
function makeTimeline(): { events: RawInput[]; ticks: number; ref: Session } {
  const s = new Session(77, LOADOUT);
  const events: RawInput[] = [];
  const at = (tick: number, frac: number): number => (tick + frac) * FIXED_DT * 1000; // inside tick `tick`'s window
  let down = false, wait = 0, pressIdx = 0, tick = 0, prevIdx = -1;
  while (s.idx < SCRIPTS.length && tick < 60 * 60 * 10) {
    const sc = SCRIPTS[s.idx]; if (!sc) break;
    if (s.idx !== prevIdx) { prevIdx = s.idx; pressIdx = 0; wait = sc.gap ?? 10; }
    const st = s.st;
    let want: boolean = down, tap = false;
    if (!st) { if (wait-- <= 0) want = true; }
    else if (st.phase === 'WINDUP') want = st.windTicks + 1 < sc.hold;
    else if (st.phase === 'OUT') want = !!sc.stretch && st.flightTicks >= sc.stretch[0] && st.flightTicks < sc.stretch[1];
    else if (st.phase === 'RETURN') {
      want = false;
      const next = sc.presses?.[pressIdx];
      if (next !== undefined && !down && st.whiffLock <= 1 && ticksToHand(st) - 1 <= next) { tap = true; pressIdx++; }
    } else want = false;
    let input: TickInput;
    if (tap) { events.push({ t: at(tick, 0.31), down: true, src: 'key:Space' }, { t: at(tick, 0.62), down: false, src: 'key:Space' }); input = { pressed: true, released: true, down: false }; }
    else {
      if (want !== down) events.push({ t: at(tick, 0.37), down: want, src: want && tick % 2 ? 'ptr:1' : 'key:Space' });
      input = { pressed: want && !down, released: !want && down, down: want };
    }
    // keep the source consistent: a release must come from the source that pressed
    if (!tap && !want && down) { const last = [...events].reverse().find((e) => e.down); const lastEv = events[events.length - 1]; if (last && lastEv) lastEv.src = last.src; }
    down = tap ? false : want;
    s.tick(input);
    tick++;
  }
  for (let i = 0; i < 30; i++, tick++) s.tick({ pressed: false, released: false, down: false });
  return { events, ticks: tick, ref: s };
}

function runAt(events: RawInput[], ticks: number, opt: { hz?: number; jitter?: { minHz: number; maxHz: number; seed: number }; scale?: (s: Session) => TickScale }): Session {
  const s = new Session(77, LOADOUT);
  let scale: TickScale = 1;
  const r = drive({
    ...opt, durationMs: (ticks + 40) * FIXED_DT * 1000 * (opt.scale ? 6 : 1), events,
    scaleAt: () => scale,
    onTick: (inp) => { if (s.ticks < ticks) s.tick(inp); if (opt.scale) scale = opt.scale(s); },
  });
  assert(r.ticks.length >= ticks, `ran ${r.ticks.length} of ${ticks} ticks`);
  return s;
}

const { events, ticks, ref } = makeTimeline();

test('determinism: 12 scripted throws cover catches, whiffs, stretch, stall/ground, pass, assist', () => {
  eq(ref.results.length, 12, 'all scripted throws ended');
  const reasons = new Set(ref.results.map((r) => r.endReason));
  assert(reasons.has('caught') && reasons.has('passed') && (reasons.has('ground') || reasons.has('stall')), [...reasons].join(','));
  const ev = ref.events.flat();
  assert(ev.some((e) => e.type === 'whiff'), 'whiff'); assert(ev.some((e) => e.type === 'stretchStart'), 'stretch');
  assert(ev.some((e) => e.type === 'caught' && e.assisted) && ev.some((e) => e.type === 'caught' && !e.assisted), 'assisted + manual catches');
  assert(ref.results.some((r) => r.perfectThrow) && ref.results.some((r) => !r.perfectThrow), 'PERFECT and weak throws');
  assert(ref.results.some((r) => r.relic === 'kite'), 'a relic is carried');
  const hauls = ref.results.map((r) => r.haul.length);
  assert(hauls.some((n) => n === 0) && hauls.some((n) => n >= 3), `light and heavier hauls (T07): ${hauls.join(',')}`);
});

test('determinism: identical per-tick hashes and ThrowResults at 30/60/144/165/240 Hz and 3 jitter profiles', () => {
  const want = JSON.stringify(ref.hashes.slice(0, ticks)), wantRes = JSON.stringify(ref.results);
  const runs: Array<[string, Session]> = [];
  for (const hz of [30, 60, 144, 165, 240]) runs.push([`${hz} Hz`, runAt(events, ticks, { hz })]);
  for (const seed of [11, 12, 13]) runs.push([`jitter seed ${seed}`, runAt(events, ticks, { jitter: { minHz: 50, maxHz: 200, seed } })]);
  for (const [name, s] of runs) {
    eq(JSON.stringify(s.hashes.slice(0, ticks)) === want, true, `${name} per-tick hashes`);
    eq(JSON.stringify(s.results), wantRes, `${name} results`);
  }
});

test('determinism: catch cam 0.6 / relic slow-mo 0.3 / hit-stop 0 on vs off → identical hashes (tick-indexed input)', () => {
  // render scale only changes how fast real time consumes ticks; with the same per-tick input the sim is identical
  const tickInputs: TickInput[] = [];
  const base = runAt(events, ticks, { hz: 60 });
  // recover the tick-indexed inputs of the reference run
  const rec = new Session(77, LOADOUT);
  drive({ hz: 60, durationMs: (ticks + 40) * FIXED_DT * 1000, events, onTick: (inp) => { if (tickInputs.length < ticks) tickInputs.push(inp); } });
  for (const inp of tickInputs) rec.tick(inp);
  eq(JSON.stringify(rec.hashes), JSON.stringify(base.hashes.slice(0, ticks)), 'tick-indexed replay');
  // hit-stop counts render frames (at scale 0 no tick runs), so it is consumed in scaleAt, per frame
  let hitStop = 0;
  const camScale = (s: Session): TickScale => {
    const last = s.events[s.events.length - 1] ?? [];
    if (last.some((e) => e.type === 'caught')) { hitStop = 4; return 1; }
    if (s.st && s.st.phase === 'RETURN' && ticksToHand(s.st) <= 24) return 0.6;
    if (s.idx % 3 === 1) return 0.3;
    return 1;
  };
  for (const hz of [60, 144]) {
    const s = new Session(77, LOADOUT);
    let scale: TickScale = 1, i = 0;
    let zeroFrames = 0;
    drive({ hz, durationMs: ticks * FIXED_DT * 1000 * 5, scaleAt: () => { if (hitStop > 0) { hitStop--; zeroFrames++; return 0; } return scale; }, onTick: () => { const inp = tickInputs[i++]; if (inp) s.tick(inp); scale = camScale(s); } });
    assert(zeroFrames > 0, 'hit-stop frames happened');
    eq(JSON.stringify(s.hashes.slice(0, ticks)) === JSON.stringify(rec.hashes), true, `scaled run at ${hz} Hz`);
  }
});

test('replay: a recorded TickInput[] + seed + loadout reproduces each throw and the whole run', () => {
  const tickInputs: TickInput[] = [];
  drive({ hz: 165, durationMs: (ticks + 40) * FIXED_DT * 1000, events, onTick: (inp) => { if (tickInputs.length < ticks) tickInputs.push(inp); } });
  const json = JSON.stringify(tickInputs.map((x) => (+x.pressed) | (+x.released << 1) | (+x.down << 2)));
  const decoded: TickInput[] = (JSON.parse(json) as number[]).map((b) => ({ pressed: !!(b & 1), released: !!(b & 2), down: !!(b & 4) }));
  const a = new Session(77, LOADOUT), b = new Session(77, LOADOUT);
  for (const x of tickInputs) a.tick(x);
  for (const x of decoded) b.tick(x);
  eq(b.hashes, a.hashes); eq(b.results, ref.results);
});
