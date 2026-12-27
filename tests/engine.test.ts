import { test, eq, assert } from './lib/t';
import { drive, type RawInput } from './lib/fakeRaf';
import { InputQueue, keyAction, KEY_MAP, PREVENT_DEFAULT_CODES } from '../src/core/InputManager';
import { computeLayout } from '../src/core/Stage';
import { Engine } from '../src/core/Engine';

// A real-time timeline of one-button play (ms): long wind-up, stretch hold, a catch tap, a same-tick tap,
// two sources overlapping (Space + mouse), and a press-release-press inside one tick.
const TIMELINE: RawInput[] = [
  { t: 101.3, down: true, src: 'key:Space' }, { t: 702.9, down: false, src: 'key:Space' },     // wind-up 0.6 s, throw
  { t: 850.2, down: true, src: 'ptr:1' }, { t: 1410.7, down: false, src: 'ptr:1' },             // stretch hold
  { t: 1600.4, down: true, src: 'key:Space' }, { t: 1605.1, down: false, src: 'key:Space' },     // tap inside one tick
  { t: 1800.0 + 0.3, down: true, src: 'key:Space' }, { t: 1820.6, down: true, src: 'ptr:7' },    // two sources
  { t: 1900.9, down: false, src: 'key:Space' }, { t: 2001.2, down: false, src: 'ptr:7' },
  { t: 2210.2, down: true, src: 'key:Space' }, { t: 2212.0, down: false, src: 'key:Space' }, { t: 2214.4, down: true, src: 'key:Space' },
  { t: 2400.5, down: false, src: 'key:Space' },
];
const N = Math.floor(2.6 * 60); // ticks every rate has completed within 2.7 s
const sig = (ticks: ReturnType<typeof drive>['ticks']): string => ticks.slice(0, N).map((x) => `${+x.pressed}${+x.released}${+x.down}`).join('');

test('input: same real-time timeline → identical TickInput sequence at 30/60/144/165/240 Hz and 3 jitter profiles', () => {
  const base = sig(drive({ hz: 60, durationMs: 2700, events: TIMELINE }).ticks);
  const runs: Array<[string, string]> = [];
  for (const hz of [30, 144, 165, 240]) runs.push([`${hz} Hz`, sig(drive({ hz, durationMs: 2700, events: TIMELINE }).ticks)]);
  for (const seed of [1, 2, 3]) runs.push([`jitter 50–200 Hz seed ${seed}`, sig(drive({ jitter: { minHz: 50, maxHz: 200, seed }, durationMs: 2700, events: TIMELINE }).ticks)]);
  for (const [name, s] of runs) eq(s, base, name);
  // sanity: the signature contains the interesting events
  const ticks = drive({ hz: 60, durationMs: 2700, events: TIMELINE }).ticks;
  eq(ticks.filter((x) => x.pressed).length, 5, 'five press edges');
  eq(ticks[6], { pressed: true, released: false, down: true }, 'press at 101.3 ms lands in tick 6 (100–116.7 ms)');
});

test('input: press and release in the same tick are both reported; overlapping sources form one button', () => {
  const ticks = drive({ hz: 144, durationMs: 2700, events: TIMELINE }).ticks;
  const tap = ticks[Math.floor(1600.4 / (1000 / 60))];
  eq(tap, { pressed: true, released: true, down: false }, 'tap within one tick');
  const t2 = ticks[Math.floor(2210.2 / (1000 / 60))];
  eq(t2, { pressed: true, released: true, down: true }, 'press-release-press in one tick ends held');
  const overlap = ticks.slice(Math.floor(1800.3 / (1000 / 60)), Math.floor(2001.2 / (1000 / 60)) + 1);
  eq(overlap.filter((x) => x.pressed).length, 1, 'second source does not re-press');
  eq(overlap.filter((x) => x.released).length, 1, 'released only when the last source lifts');
  const q = new InputQueue(); q.push(5, true, 'a'); q.push(6, true, 'a'); // key repeat / duplicate down
  eq(q.drainForTick(10), { pressed: true, released: false, down: true });
  q.releaseAll(11); eq(q.drainForTick(20), { pressed: false, released: true, down: false }, 'blur releases everything');
});

test('input: key map by KeyboardEvent.code; Escape and Ctrl/Cmd+W never bound; AZERTY-safe', () => {
  eq(KEY_MAP, { Space: 'button', KeyP: 'pause', KeyM: 'mute', KeyS: 'swap' }); // E7 ⑤: S swaps the front two items
  eq(keyAction('Escape'), null); eq(keyAction('KeyW'), null); eq(keyAction('Tab'), null);
  // AZERTY: the key printed 'M' sends code 'Semicolon' (not mute); the physical KeyM position (printed ',') is mute
  eq(keyAction('Semicolon'), null); eq(keyAction('KeyM'), 'mute');
  // AZERTY 'A' is code KeyQ, 'Z' is KeyW: nothing bound on either
  eq(keyAction('KeyQ'), null);
  assert(PREVENT_DEFAULT_CODES.includes('Space') && PREVENT_DEFAULT_CODES.includes('ArrowDown'), 'scroll keys blocked');
  assert(!PREVENT_DEFAULT_CODES.includes('Escape'), 'Escape untouched');
});

test('engine: tick scale 1 / 0.6 / 0.3 / 0 consumes 60 / 36 / 18 / 0 ticks per real second', () => {
  for (const [scale, want] of [[1, 60], [0.6, 36], [0.3, 18], [0, 0]] as const) {
    for (const hz of [60, 144]) {
      const r = drive({ hz, durationMs: 1000, scaleAt: () => scale });
      assert(Math.abs(r.ticks.length - want) <= 1, `scale ${scale} @ ${hz} Hz: ${r.ticks.length} ticks, want ${want}`);
    }
  }
  // changing the scale mid-way never changes which tick an input lands in relative to sim time at scale 1 segments
  const r = drive({ hz: 120, durationMs: 3000, scaleAt: (t) => (t < 1000 ? 1 : t < 2000 ? 0.3 : 1) });
  assert(Math.abs(r.ticks.length - (60 + 18 + 60)) <= 1, `mixed scale ${r.ticks.length}`);
});

test('engine: frame time capped at MAX_FRAME_DT (a 1 s stall steps 3 ticks); pause skips the gap; alpha in [0,1)', () => {
  const ticks: number[] = []; const alphas: number[] = [];
  const e = new Engine({ raf: () => 0, cancel: () => undefined }, { tick: (i) => { ticks.push(i); }, render: (a) => { alphas.push(a); } });
  e.frame(0); e.frame(1000);
  eq(ticks.length, 3, 'capped');
  e.setPaused(true); e.frame(1016); e.frame(5000); eq(ticks.length, 3, 'paused: no ticks');
  e.setPaused(false); e.frame(6000); eq(ticks.length, 3, 'resume frame only re-anchors');
  e.frame(6016.7); eq(ticks.length, 4);
  assert(alphas.every((a) => a >= 0 && a < 1), 'alpha range');
});

test('stage: 16:9 letterbox and backing store ≤ 2560×1440', () => {
  eq(computeLayout(1280, 720, 1), { x: 0, y: 0, w: 1280, h: 720, bw: 1280, bh: 720, scale: 1 });
  const big = computeLayout(1920, 1080, 2);
  eq([big.w, big.h, big.bw, big.bh], [1920, 1080, 2560, 1440], '1080p at DPR 2 capped');
  const tall = computeLayout(1000, 1000, 1);
  eq([tall.x, tall.y, tall.w, tall.h], [0, 219, 1000, 562], 'pillar/letterbox centred');
  const wide = computeLayout(2000, 600, 1);
  eq([wide.x, wide.w, wide.h], [467, 1066, 600]);
  const qa = computeLayout(821, 462, 1);
  eq([qa.w, qa.h], [821, 461]);
  for (const [w, h, d] of [[3840, 2160, 1], [1280, 720, 3], [800, 450, 4], [5000, 3000, 2]] as const) {
    const l = computeLayout(w, h, d); assert(l.bw <= 2560 && l.bh <= 1440, `${w}x${h}@${d}: ${l.bw}x${l.bh}`);
  }
});
