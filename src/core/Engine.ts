// Fixed-step loop (ARCHITECTURE §2): the accumulator advances by real frame time × renderTickScale, capped at
// MAX_FRAME_DT per frame, and the sim advances only in whole FIXED_DT ticks. Catch cam / relic slow-mo / hit-stop
// change renderTickScale (how many ticks a real second consumes) — never FIXED_DT or the sim (AGENTS §3).
// Each tick receives the real-time instant that ends it, so input events can be assigned to ticks by timestamp
// independently of the display refresh rate.
import { FIXED_DT, MAX_FRAME_DT } from '../config';

/** 1 normal · 0.6 catch cam · 0.3 relic slow-mo · 0 hit-stop (BALANCE / DATA_SCHEMAS Tuning) */
export type TickScale = 1 | 0.6 | 0.3 | 0;

export interface EngineClock {
  raf(cb: (nowMs: number) => void): unknown;
  cancel(h: unknown): void;
}
export interface EngineHooks {
  /** one fixed step; `boundaryMs` = real time at the end of this tick (input up to it belongs to it) */
  tick(index: number, boundaryMs: number): void;
  /** draw with interpolation alpha in [0, 1) */
  render(alpha: number, frameDtSec: number): void;
}

const EPS = 1e-9;

export class Engine {
  renderTickScale: TickScale = 1;
  tickIndex = 0;
  /** accumulated sim seconds not yet stepped */
  acc = 0;
  private last: number | null = null;
  private paused = false;
  private handle: unknown = null;
  private running = false;

  constructor(private readonly clock: EngineClock, private readonly hooks: EngineHooks) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    const loop = (now: number): void => { if (!this.running) return; this.frame(now); this.handle = this.clock.raf(loop); };
    this.handle = this.clock.raf(loop);
  }
  stop(): void { this.running = false; if (this.handle !== null) this.clock.cancel(this.handle); this.handle = null; }

  /** Pause/visibility: frozen sim; on resume the gap is skipped instead of replayed. */
  setPaused(p: boolean): void { this.paused = p; this.last = null; }
  get isPaused(): boolean { return this.paused; }

  /** ?manual=1 recording: treat `nowMs` as the last frame time (no ticks, no render) so a pause between frames is not
   *  counted as elapsed time. Store videos (T19) step exactly 1 tick per 1/60 s frame with it. */
  resync(nowMs: number): void { if (!this.paused) this.last = nowMs; }

  /** One animation frame at real time `nowMs` (public so tests and ?manual=1 can drive it). */
  frame(nowMs: number): void {
    if (this.last === null || this.paused) {
      if (!this.paused) this.last = nowMs;
      this.hooks.render(this.alpha, 0);
      return;
    }
    const frameDt = Math.min(Math.max(0, (nowMs - this.last) / 1000), MAX_FRAME_DT);
    this.last = nowMs;
    const scale = this.renderTickScale;
    if (scale > 0) {
      this.acc += frameDt * scale;
      while (this.acc >= FIXED_DT - EPS) {
        this.acc = Math.max(0, this.acc - FIXED_DT);
        // real time where this tick ends: the rest of the accumulator is still in the future of this frame
        const boundary = nowMs - (this.acc / scale) * 1000;
        this.hooks.tick(this.tickIndex, boundary);
        this.tickIndex++;
      }
    }
    this.hooks.render(this.alpha, frameDt);
  }

  get alpha(): number { return Math.min(1 - EPS, Math.max(0, this.acc / FIXED_DT)); }
}
