// npm run balance — BALANCE §7/§8: bots play the real sim + meta (bundled with esbuild) in worker threads, seeds
// 1..50 per profile; writes tests/balance-report.json and exits non-zero on a missed target (BALANCE_REPORT_ONLY=1
// prints without asserting). SEEDS=n limits the seed count for quick tuning runs.
import { build } from 'esbuild';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cpus } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';

const BUNDLE = 'tests/.tmp/balance_bundle.mjs';

if (!isMainThread) {
  const m = await import(pathToFileURL(workerData.bundle).href);
  const out = workerData.jobs.map(([p, s]) => m.career(p, s));
  parentPort.postMessage(out);
} else {
  const t0 = Date.now();
  mkdirSync('tests/.tmp', { recursive: true });
  await build({ entryPoints: ['tests/balance_entry.ts'], bundle: true, platform: 'node', format: 'esm', outfile: BUNDLE, logLevel: 'error' });
  const m = await import(pathToFileURL(BUNDLE).href + '?t=' + Date.now());
  const SEEDS = Number(process.env.SEEDS ?? 50);
  const profiles = ['casual', 'reasonable', 'skilled', 'noAds', 'ads'];
  const jobs = []; for (const p of profiles) for (let s = 1; s <= SEEDS; s++) jobs.push([p, s]);
  const W = Math.max(1, Math.min(cpus().length, 8));
  const chunks = Array.from({ length: W }, (_, i) => jobs.filter((_, j) => j % W === i));
  const results = (await Promise.all(chunks.map((c) => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { bundle: BUNDLE, jobs: c } });
    w.once('message', res); w.once('error', rej);
  })))).flat();
  const by = {}; for (const c of results) (by[c.profile] ??= []).push(c);
  for (const p of profiles) by[p].sort((a, b) => a.seed - b.seed);

  const q = (a, f) => { const s = a.filter((x) => x !== null && x !== undefined && Number.isFinite(x)).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(f * (s.length - 1) + 0.5))] : null; };
  const med = (a) => q(a, 0.5);
  const summary = {};
  for (const p of profiles) {
    const cs = by[p];
    const relic = [0, 1, 2, 3, 4].map((i) => med(cs.map((c) => c.relicMin[i] ?? null)));
    const relicReached = [0, 1, 2, 3, 4].map((i) => cs.filter((c) => c.relicMin[i] !== undefined).length / cs.length);
    const caught = cs.reduce((a, c) => a + c.catchByPhase.reduce((x, [k]) => x + k, 0), 0), thrown = cs.reduce((a, c) => a + c.catchByPhase.reduce((x, [, n]) => x + n, 0), 0);
    const byPhase = [0, 1, 2, 3, 4, 5].map((i) => { const k = cs.reduce((a, c) => a + c.catchByPhase[i][0], 0), n = cs.reduce((a, c) => a + c.catchByPhase[i][1], 0); return n ? +(k / n).toFixed(3) : null; });
    const misses = {}; for (const c of cs) for (const [k, v] of Object.entries(c.misses)) misses[k] = (misses[k] ?? 0) + v;
    summary[p] = {
      relicMin: relic.map((x) => x === null ? null : +x.toFixed(1)), relicReached, allMaxMin: med(cs.map((c) => c.allMaxMin)), fullMin: med(cs.map((c) => c.relicMin[4] ?? null)),
      catchRate: +(caught / thrown).toFixed(3), catchByPhase: byPhase, runLengthMedian: med(cs.flatMap((c) => c.runLengths)),
      durStartP50: med(cs.flatMap((c) => c.durStart)), durEndP50: med(cs.flatMap((c) => c.durEnd)), durEndP95: q(cs.flatMap((c) => c.durEnd), 0.95),
      maxTicks: Math.max(...cs.map((c) => c.maxTicks)), goalGapP95: q(cs.flatMap((c) => c.goalGaps), 0.95),
      throwsMedian: med(cs.map((c) => c.throws)), first: cs[0].first, firstAll: cs.every((c) => c.first.caught && c.first.m >= 20 && c.first.bank >= 10), // UPU 1: was 40 (Arm Lv1 36); the starter price is 5 (BALANCE §6b)
      ads: { offers: cs.reduce((a, c) => a + c.ads.offers, 0), watched: cs.reduce((a, c) => a + c.ads.watched, 0), fetchCoins: cs.reduce((a, c) => a + c.ads.fetchCoins, 0) },
      misses, distCurve: cs[0].distCurve,
      spendAtRelic: [0, 1, 2, 3, 4].map((i) => med(cs.map((c) => c.spendAtRelic[i] ?? null))),
      levelsAtRelic5: cs[0].levelsAtRelic5,
      growthAt: cs[0].growthAt,
      featherMin: med(cs.map((c) => c.featherMin)), featherAffordMin: med(cs.map((c) => c.featherAffordMin)), milestones: med(cs.map((c) => c.milestones)),
    };
  }
  const safe = m.safeThrows();
  const r = summary.reasonable, n = summary.noAds, a = summary.ads, c = summary.casual, k = summary.skilled;
  const inR = (x, lo, hi) => x !== null && x >= lo && x <= hi;
  const adsGain = n.fullMin && a.fullMin ? 1 - a.fullMin / n.fullMin : null;
  const checks = [
    ['throw 1: ≥ 20 m, caught, bank ≥ 10 ≥ the starter price (reasonable, every seed)', r.firstAll],
    ['safe throw: arm 0–16 with twist ≥ round(arm·10/12) caught GOOD', safe.every((x) => x.caught)],
    ['relic 1 6–10 min', inR(r.relicMin[0], 6, 10)],
    ['relic 2 18–28 min', inR(r.relicMin[1], 18, 28)],
    ['relic 3 35–55 min', inR(r.relicMin[2], 35, 55)],
    ['relic 4 60–85 min', inR(r.relicMin[3], 60, 85)],
    ['relic 5 (100 %) 90–130 min', inR(r.relicMin[4], 90, 130)],
    ['all upgrades maxed 240–360 min', inR(r.allMaxMin, 240, 360)],
    ['catch rate reasonable 65–85 %', inR(r.catchRate, 0.65, 0.85)],
    ['catch rate casual 40–65 %', inR(c.catchRate, 0.40, 0.65)],
    ['catch rate skilled ≥ 88 %', k.catchRate >= 0.88],
    ['median run length 3–8 throws', inR(r.runLengthMedian, 3, 8)],
    ['throw duration p50 3.5–7 s at start', inR(r.durStartP50, 3.5, 7)], // was 4–7: the way home is twice as fast since 2026-12-31 (BALANCE 5c)
    ['throw duration p50 25–45 s at 100 %', inR(r.durEndP50, 25, 45)],
    ['cap never hit (max ticks < 5,400, all profiles)', profiles.every((p) => summary[p].maxTicks < 5400)],
    ['next-goal gap p95 ≤ 4 runs', r.goalGapP95 !== null && r.goalGapP95 <= 4],
    ['ads reach 100 % 10–30 % sooner than noAds (never > 40 %)', adsGain !== null && adsGain >= 0.10 && adsGain <= 0.30],
    ['casual retrieves relic 1 by minute 15', inR(c.relicMin[0], 0, 15)],
    ['skilled 100 % no sooner than 60 min', k.relicMin[4] === null || k.relicMin[4] >= 60],
  ];
  const report = { seeds: SEEDS, profiles: summary, safe, adsGain, checks: checks.map(([name, pass]) => ({ name, pass })) };
  const hash = createHash('sha256').update(JSON.stringify(report)).digest('hex').slice(0, 16);
  report.hash = hash; report.ms = Date.now() - t0;
  writeFileSync('tests/balance-report.json', JSON.stringify(report, null, 1));
  const f = (x) => (x === null ? '—' : typeof x === 'number' ? (Number.isInteger(x) ? `${x}` : x.toFixed(2)) : `${x}`);
  for (const p of profiles) { const s = summary[p]; console.log(`${p.padEnd(10)} relics ${s.relicMin.map(f).join('/')} (reached ${s.relicReached.map((x) => Math.round(x * 100)).join('/')}%) allMax ${f(s.allMaxMin)} catch ${f(s.catchRate)} [${s.catchByPhase.map(f).join(' ')}] run ${f(s.runLengthMedian)} dur ${f(s.durStartP50)}→${f(s.durEndP50)} maxT ${s.maxTicks} gap95 ${f(s.goalGapP95)} throws ${f(s.throwsMedian)} misses ${JSON.stringify(s.misses)} spend@relic ${s.spendAtRelic.map(f).join('/')} lv@5 ${JSON.stringify(s.levelsAtRelic5)} featherlight@min ${f(s.featherMin)} (affordable ${f(s.featherAffordMin)}) markers ${f(s.milestones)} growth(seed 1: relic1, relic5, end) ${JSON.stringify(s.growthAt)}`); }
  console.log(`ads gain ${f(adsGain)}`);
  let failed = 0;
  for (const [name, pass] of checks) { if (!pass) failed++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`); }
  console.log(`balance: ${checks.length - failed}/${checks.length} targets, hash ${hash}, ${report.ms} ms`);
  if (failed && process.env.BALANCE_REPORT_ONLY !== '1') process.exit(1);
}
