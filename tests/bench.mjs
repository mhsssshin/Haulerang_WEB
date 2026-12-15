// npm run bench — sim timing budgets (AGENTS §5): stepThrow ≤ 0.3 ms avg, Predict(120) ≤ 1.5 ms (avg and p99; the
// single max is reported but not gated — one GC pause in Node is not the sim).
// Bundles tests/bench_entry.ts with esbuild, runs it in Node, writes tests/bench-report.json, exits 1 over budget.
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const BUDGET = { avgStepMs: 0.3, avgPredictMs: 1.5 };
mkdirSync('tests/.tmp', { recursive: true });
await build({ entryPoints: ['tests/bench_entry.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'tests/.tmp/bench_bundle.mjs', logLevel: 'error' });
const { runBench } = await import(pathToFileURL(resolve('tests/.tmp/bench_bundle.mjs')).href + `?t=${Date.now()}`);
runBench(() => performance.now()); // warm-up (JIT)
const r = runBench(() => performance.now());
const ok = r.avgStepMs <= BUDGET.avgStepMs && r.avgPredictMs <= BUDGET.avgPredictMs && r.p99PredictMs <= BUDGET.avgPredictMs;
const report = { at: new Date().toISOString(), budget: BUDGET, ...r, ok };
writeFileSync('tests/bench-report.json', JSON.stringify(report, null, 1));
console.log(`bench: ${r.steps} steps avg ${(r.avgStepMs * 1000).toFixed(2)} µs (budget 300 µs) · ${r.predicts} Predict(120) avg ${(r.avgPredictMs * 1000).toFixed(1)} µs, p99 ${(r.p99PredictMs * 1000).toFixed(1)} µs, max ${(r.maxPredictMs * 1000).toFixed(1)} µs (budget 1500 µs) → ${ok ? 'OK' : 'OVER BUDGET'}`);
if (!ok) process.exit(1);
