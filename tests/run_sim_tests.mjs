// npm test — Node suite: sim purity grep, then every *.test.ts bundled with esbuild and run in Node.
// ONLY=<regex> filters by test name. Report → tests/sim-report.json.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { purityViolations } from './purity.mjs';

const t0 = Date.now();
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const results = [];
const record = (name, pass, ms, details = '') => {
  results.push({ name, pass, ms, details });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${details && !pass ? ' — ' + details : ''}`);
};

if (!only || only.test('sim purity')) {
  const v = purityViolations('src/game/sim');
  record('sim purity (src/game/sim)', v.length === 0, 0, v.join('; '));
}

// tooling self-checks: the purity grep catches a planted Math.random(), the release script rejects absolute paths
if (!only || only.test('tooling')) {
  const v = purityViolations('tests/fixtures/impure_sim');
  record('tooling: purity grep flags Math.random / performance.now / window after a block comment, ignores doc comments (fixture)', v.length === 3, 0, v.join('; '));
  const { pathProblems } = await import('../scripts/zip_release.mjs');
  const bad = pathProblems('index.html', '<script src="/assets/a.js"></script><link href="/x.css"><img src="https://cdn.example.com/a.png">');
  const good = pathProblems('index.html', '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script><script src="./assets/a.js"></script>');
  record('tooling: release rejects absolute paths and external URLs, allows the SDK', bad.length === 3 && good.length === 0, 0, JSON.stringify({ bad, good }));
  const { inlineScripts } = await import('../scripts/zip_release.mjs');
  const html = '<head><script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script><script type="module" crossorigin src="./assets/index-X.js"></script></head>';
  const one = inlineScripts(html, (src) => (src === './assets/index-X.js' ? 'const a = "</script>"; go(a);' : 'WRONG'));
  record('tooling: single-file release inlines the module script (escaping </script), keeps the SDK tag',
    one.includes('<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>') && one.includes('<script type="module">const a = "<\\/script>"; go(a);</script>') && !one.includes('./assets/'), 0, one);
}

mkdirSync('tests/.tmp', { recursive: true });
const out = resolve('tests/.tmp/sim_bundle.mjs');
await build({ entryPoints: ['tests/sim_entry.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: out, logLevel: 'error' });
const { cases } = await import(pathToFileURL(out).href + `?t=${Date.now()}`);
for (const c of cases) {
  if (only && !only.test(c.name)) continue;
  const s = performance.now();
  try { await c.fn(); record(c.name, true, +(performance.now() - s).toFixed(1)); }
  catch (e) { record(c.name, false, +(performance.now() - s).toFixed(1), e instanceof Error ? e.message : String(e)); }
}

const failed = results.filter((r) => !r.pass);
writeFileSync('tests/sim-report.json', JSON.stringify({ at: new Date().toISOString(), ms: Date.now() - t0, results }, null, 1));
console.log(`${failed.length ? 'FAILED' : 'ALL PASSED'}: ${results.length - failed.length} passed, ${failed.length} failed (${Date.now() - t0} ms)`);
process.exit(failed.length ? 1 : 0);
