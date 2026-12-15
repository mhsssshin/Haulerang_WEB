// Minimal throw session for sim tests and bots: READY → (press) createThrow → step until over → READY.
// Mirrors what Game.ts does with the sim (T06), without rendering or meta.
import { createThrow, stepThrow, isOver, throwResult } from '../../src/game/sim/Flight';
import { hash32 } from '../../src/core/rng';
import type { ThrowState, TickInput, SimEvent } from '../../src/game/sim/types';
import type { Loadout, ThrowResult } from '../../src/game/data/types';

export function hashState(st: ThrowState | null): number { return st ? hash32(JSON.stringify(st)) : 0; }

export class Session {
  st: ThrowState | null = null;
  idx = 0;
  ticks = 0;
  readonly hashes: number[] = [];
  readonly results: ThrowResult[] = [];
  readonly events: SimEvent[][] = [];
  constructor(private readonly runSeed: number, private readonly loadoutFor: (idx: number) => Loadout) {}

  tick(input: TickInput): SimEvent[] {
    let ev: SimEvent[] = [];
    if (!this.st && input.pressed) this.st = createThrow(hash32(this.runSeed, this.idx), this.loadoutFor(this.idx));
    if (this.st) {
      ev = stepThrow(this.st, input);
      if (isOver(this.st)) { this.results.push(throwResult(this.st)); this.idx++; this.hashes.push(hashState(this.st)); this.st = null; this.ticks++; this.events.push(ev); return ev; }
    }
    this.hashes.push(hashState(this.st));
    this.events.push(ev);
    this.ticks++;
    return ev;
  }
}
