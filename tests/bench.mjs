// npm run bench — sim timing (AGENTS §5: step ≤ 0.3 ms avg, Predict ≤ 1.5 ms). T01 placeholder: times an empty
// fixed-step loop so the harness and report exist; T05 replaces the body with stepThrow + Predict.
import { writeFileSync } from 'node:fs';

const TICKS = 600_000;
let state = { t: 0, x: 0 };
const step = (s) => ({ t: s.t + 1, x: s.x + 1 / 60 });
const t0 = performance.now();
for (let i = 0; i < TICKS; i++) state = step(state);
const ms = performance.now() - t0;
const perStep = ms / TICKS;
const report = { at: new Date().toISOString(), ticks: TICKS, totalMs: +ms.toFixed(2), avgStepMs: +perStep.toFixed(6), note: 'empty step loop (T01 placeholder)' };
writeFileSync('tests/bench-report.json', JSON.stringify(report, null, 1));
console.log(`bench: ${TICKS} empty steps in ${ms.toFixed(1)} ms (${(perStep * 1000).toFixed(3)} µs/step) — placeholder until T05`);
