// Fake requestAnimationFrame driver (T03): feeds frame timestamps at a fixed Hz, or with seeded jitter, into the
// Engine, delivering every raw input event whose timestamp is ≤ the frame time before that frame (as a browser
// dispatches queued input before rAF callbacks).
import { Engine, type TickScale } from '../../src/core/Engine';
import { InputQueue, type TickInput } from '../../src/core/InputManager';
import { mulberry32 } from '../../src/core/rng';

export interface RawInput { t: number; down: boolean; src: string }
export interface DriveOpts {
  /** fixed refresh rate, or a jitter profile: random frame intervals between minHz and maxHz from `seed` */
  hz?: number; jitter?: { minHz: number; maxHz: number; seed: number };
  durationMs: number;
  events?: RawInput[];
  /** tick scale as a function of real time (catch cam / slow-mo / hit-stop) */
  scaleAt?: (tMs: number) => TickScale;
  /** per tick, after the input is drained (the sim step under test); may override the input (tick-indexed replay) */
  onTick?: (input: TickInput, index: number) => void;
}
export interface DriveResult { ticks: TickInput[]; frames: number; engine: Engine }

export function frameTimes(o: Pick<DriveOpts, 'hz' | 'jitter' | 'durationMs'>): number[] {
  const out: number[] = [];
  const rnd = o.jitter ? mulberry32(o.jitter.seed) : null;
  for (let t = 0; t <= o.durationMs;) {
    out.push(t);
    if (rnd && o.jitter) { const hz = o.jitter.minHz + (o.jitter.maxHz - o.jitter.minHz) * rnd(); t += 1000 / hz; }
    else t += 1000 / (o.hz ?? 60);
  }
  return out;
}

export function drive(o: DriveOpts): DriveResult {
  const q = new InputQueue();
  const ticks: TickInput[] = [];
  const engine = new Engine({ raf: () => 0, cancel: () => undefined }, {
    tick: (i, boundary) => { const inp = q.drainForTick(boundary); ticks.push(inp); o.onTick?.(inp, i); },
    render: () => undefined,
  });
  const evs = [...(o.events ?? [])].sort((a, b) => a.t - b.t);
  let ei = 0, frames = 0;
  for (const t of frameTimes(o)) {
    while (ei < evs.length && (evs[ei]?.t ?? Infinity) <= t) { const e = evs[ei++]; if (e) q.push(e.t, e.down, e.src); }
    if (o.scaleAt) engine.renderTickScale = o.scaleAt(t);
    engine.frame(t);
    frames++;
  }
  return { ticks, frames, engine };
}
