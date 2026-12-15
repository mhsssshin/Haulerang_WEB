// Bench body (bundled by tests/bench.mjs): stepThrow and Predict(120) on the heaviest loadout.
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { predictArrival } from '../src/game/sim/Predict';
import type { TickInput } from '../src/game/sim/types';
import type { Loadout } from '../src/game/data/types';

const IDLE: TickInput = { pressed: false, released: false, down: false };
const HOLD: TickInput = { pressed: false, released: false, down: true };
const PRESS: TickInput = { pressed: true, released: false, down: true };
const RELEASE: TickInput = { pressed: false, released: true, down: false };
const MAX: Loadout = {
  levels: { arm: 12, twist: 10, aerofoil: 8, grip: 8, snag: 6, counterweight: 8 }, model: 'featherlight', streak: 10,
  tailwind: true, windOfDay: 'tailwind', relics: [], bestM: 0, throwIndex: 100, assistSetting: false,
};

export function runBench(now: () => number): { steps: number; stepMs: number; avgStepMs: number; predicts: number; avgPredictMs: number; maxPredictMs: number } {
  let steps = 0, stepMs = 0, predicts = 0, predMs = 0, maxPred = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const st = createThrow(seed, MAX);
    stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
    while (!isOver(st)) {
      const t0 = now();
      stepThrow(st, IDLE);
      stepMs += now() - t0; steps++;
      if (st.phase === 'RETURN' && st.flightTicks % 6 === 0) {
        const p0 = now(); predictArrival(st, 120); const d = now() - p0;
        predMs += d; predicts++; if (d > maxPred) maxPred = d;
      }
    }
  }
  return { steps, stepMs, avgStepMs: stepMs / steps, predicts, avgPredictMs: predMs / predicts, maxPredictMs: maxPred };
}
