// npm test — Node suite: sim purity grep, then every *.test.ts bundled with esbuild and run in Node.
// ONLY=<regex> filters by test name. Report → tests/sim-report.json.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  // the leaderboard endpoint is allowed exactly (ADR 0004): the same host with another path, or another project, is not
  const lbSrc = readFileSync('src/leaderboard.ts', 'utf8').match(/LEADERBOARD_URL = '([^']+)'/)?.[1];
  const lbOk = pathProblems('a.js', 'const B="' + lbSrc + '";fetch(B+"?"+q)');
  const lbBad = pathProblems('a.js', 'fetch("https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/other");fetch("https://evil.supabase.co/rest/v1/leaderboards")');
  record('tooling: release allows the leaderboard URL from src/leaderboard.ts and nothing else on Supabase', !!lbSrc && lbOk.length === 0 && lbBad.length === 2, 0, JSON.stringify({ lbSrc, lbOk, lbBad }));
  const { inlineScripts, inlineLazy } = await import('../scripts/zip_release.mjs');
  const html = '<head><script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script><script type="module" crossorigin src="./assets/index-X.js"></script></head>';
  const one = inlineScripts(html, (src) => (src === './assets/index-X.js' ? 'const a = "</script>"; go(a);' : 'WRONG'));
  const lz = inlineLazy('<head><script type="module">go(import("./art-Y.js"))</script></head><body><canvas></canvas></body>', ['art-Y.js', 'index-X.js'], () => 'const q={a:1};export{q as default};');
  record('tooling: single-file release moves the entry behind the stage and hands the lazy chunk over inline',
    !lz.includes('import(') && !lz.includes('export{') && lz.indexOf('<canvas>') < lz.indexOf('go(window.__lazy["art-Y.js"])') && lz.indexOf('go(') < lz.indexOf('const q') && lz.includes('window.__lazy["art-Y.js"].done({default:q})'), 0, lz);
  const { parseProbe, gameplayGraph } = await import('../scripts/encode_preview.mjs');
  const { pngSize } = await import('../scripts/check_store.mjs');
  const pr = parseProbe("Duration: 00:00:18.50, start: 0\n  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, progressive), 1080x1620, 2000 kb/s, 30 fps");
  const pa = parseProbe("Duration: 00:01:02.00\n Stream #0:0: Video: h264, yuv420p, 1920x1080\n Stream #0:1: Audio: aac, 48000 Hz");
  const gg = gameplayGraph([300, 300, 300, 300], 1);
  const png = Buffer.alloc(24); png.writeUInt32BE(0x89504e47, 0); png.writeUInt32BE(800, 16); png.writeUInt32BE(1200, 20);
  record('tooling: store encoder self-checks: probe parse (duration, size, audio), segments trimmed to ≤ 18 s of gameplay with 3 cross-fades, PNG size',
    pr.duration === 18.5 && pr.width === 1080 && pr.height === 1620 && !pr.audio && pa.audio && pa.duration === 62 && pa.width === 1920
      && Math.abs(gg.seconds - 18) < 0.01 && (gg.graph.match(/xfade/g) ?? []).length === 3 && gg.graph.startsWith('[1:v]') && JSON.stringify(pngSize(png)) === '{"width":800,"height":1200}', 0, JSON.stringify({ pr, pa, s: gg.seconds }));
  record('tooling: single-file release inlines the module script (escaping </script), keeps the SDK tag',
    one.includes('<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>') && one.includes('<script type="module">const a = "<\\/script>"; go(a);</script>') && !one.includes('./assets/'), 0, one);
}

mkdirSync('tests/.tmp', { recursive: true });
const out = resolve('tests/.tmp/sim_bundle.mjs');
await build({ entryPoints: ['tests/sim_entry.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: out, logLevel: 'error', loader: { '.woff2': 'dataurl' }, // E25: the reaction cam test imports the Renderer
  define: { FONT_GLYPHS: JSON.stringify(readFileSync('src/assets/fonts/glyphs.txt', 'utf8')) } });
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
