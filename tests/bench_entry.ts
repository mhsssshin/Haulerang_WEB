// Bench body (bundled by tests/bench.mjs): stepThrow and Predict(120) on the heaviest loadout.
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { predictArrival } from '../src/game/sim/Predict';
import type { TickInput } from '../src/game/sim/types';
import type { Loadout } from '../src/game/data/types';

const IDLE: TickInput = { pressed: false, released: false, down: false };
const HOLD: TickInput = { pressed: false, released: false, down: true };
const PRESS: TickInput = { pressed: true, released: false, down: true };
const RELEASE: TickInput = { pressed: false, released: true, down: false };
/** max upgrades, all relics (no misty zones: the fullest world) */
const MAX: Loadout = {
  levels: { arm: 16, twist: 14, aerofoil: 12, grip: 12, snag: 10, counterweight: 12 }, model: 'featherlight', streak: 10,
  tailwind: true, windOfDay: 'tailwind', relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'], bestM: 0, throwIndex: 100, assistSetting: false,
};

export function runBench(now: () => number): { steps: number; stepMs: number; avgStepMs: number; predicts: number; avgPredictMs: number; p99PredictMs: number; maxPredictMs: number } {
  let steps = 0, stepMs = 0, predicts = 0, predMs = 0, maxPred = 0;
  const samples: number[] = [];
  for (let seed = 1; seed <= 40; seed++) {
    const st = createThrow(seed, MAX);
    stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
    while (!isOver(st)) {
      const t0 = now();
      stepThrow(st, IDLE);
      stepMs += now() - t0; steps++;
      if (st.phase === 'RETURN' && st.flightTicks % 6 === 0) {
        const p0 = now(); predictArrival(st, 120); const d = now() - p0;
        predMs += d; predicts++; samples.push(d); if (d > maxPred) maxPred = d;
      }
    }
  }
  samples.sort((a, b) => a - b);
  const p99 = samples[Math.floor(samples.length * 0.99)] ?? 0;
  return { steps, stepMs, avgStepMs: stepMs / steps, predicts, avgPredictMs: predMs / predicts, p99PredictMs: p99, maxPredictMs: maxPred };
}
