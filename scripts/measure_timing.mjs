// Real-time timing QA of the built game (dist/): node scripts/measure_timing.mjs [out.json]
// Cold load = a new browser per run. The engine runs on its own rAF clock (no ?manual=1); input is trusted
// (desktop: Space, mobile: touch tap). ?test=1 is used only to READ state; nothing is injected into the game.
// The CrazyGames SDK script is answered with an empty file (?nosdk=1), so its download is not part of any number.
import { chromium } from 'playwright';
import { existsSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { serve } from '../tests/serve.mjs';

if (!existsSync('dist/index.html')) { console.error('dist/ missing: run npm run build first'); process.exit(1); }
const out = process.argv[2] || 'tests/.tmp/timing.json';

const DEVICES = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
};
const SEEDS = [101, 102, 103];

const OBSERVER = () => {
  const log = (window.__log = []);
  const push = (k, v) => log.push({ t: performance.now(), k, v });
  let seen = false, first = false, gone = false;
  new MutationObserver(() => {
    const b = document.getElementById('boot');
    if (b) { seen = true; if (!first && b.style.opacity === '0') { first = true; push('firstFrame'); } }
    else if (seen && !gone) { gone = true; push('bootGone'); }
  }).observe(document, { subtree: true, childList: true, attributes: true });
  let last = null;
  (function frame() {
    const h = window.__hr;
    if (h && h.game.state !== last) { last = h.game.state; push('state', { s: last, coins: h.game.coins }); }
    requestAnimationFrame(frame);
  })();
};

async function open(device, seed, srv, throttle) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...DEVICES[device], locale: 'en-US' });
  await ctx.route('https://sdk.crazygames.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()} ${m.location().url}`); });
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
  await p.addInitScript(OBSERVER);
  if (throttle) {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await p.goto(`http://127.0.0.1:${srv.port}/index.html?nosdk=1&test=1&seed=${seed}${device === 'mobile' ? '&device=mobile' : ''}`, { waitUntil: 'commit' });
  return { browser, p, errors };
}

const now = (p) => p.evaluate(() => performance.now());
const logOf = (p) => p.evaluate(() => window.__log);
const stateOf = (p) => p.evaluate(() => window.__hr.game.state);
const waitState = (p, states, timeout = 60000) => p.waitForFunction((s) => s.includes(window.__hr.game.state), states, { timeout, polling: 'raf' });
/** time of the first logged entry into `state` at or after `from`; waits for the observer's frame to write it */
const enteredAt = async (p, state, from = 0) => (await (await p.waitForFunction(
  ([s, f]) => window.__log.find((e) => e.k === 'state' && e.v.s === s && e.t >= f)?.t ?? null,
  [state, from], { timeout: 10000, polling: 'raf' },
)).jsonValue());
/** time of the latest logged entry into `state` */
const lastEntered = async (p, state) => (await logOf(p)).filter((e) => e.k === 'state' && e.v.s === state).at(-1).t;
const press = (p, device) => (device === 'mobile' ? p.touchscreen.tap(195, 422) : p.keyboard.press('Space'));
const click = (p, device, sel) => (device === 'mobile' ? p.locator(sel).first().tap() : p.locator(sel).first().click());

/** one throw from READY; catch=false never presses on the way home. Returns the time of the throw press. */
async function throwOnce(p, device, wantCatch) {
  await waitState(p, ['READY']);
  const t0 = await now(p);
  await press(p, device);
  await waitState(p, ['FLIGHT', 'CAUGHT', 'MISSED']);
  if (wantCatch) {
    await p.waitForFunction(() => { const g = window.__hr.game; return g.state !== 'FLIGHT' || (g.phase === 'RETURN' && g.ticksToHand !== null && g.ticksToHand <= 3); }, null, { timeout: 60000, polling: 'raf' });
    if (await stateOf(p) === 'FLIGHT') await press(p, device);
  }
  await waitState(p, ['READY', 'RUN_SUMMARY']);
  return t0;
}
/** summary → Throw again → READY */
async function again(p, device) {
  if (await stateOf(p) !== 'RUN_SUMMARY') return false;
  await click(p, device, '#btnAgain');
  await waitState(p, ['READY']);
  return true;
}
const canBuy = (p) => p.evaluate(() => { const b = document.getElementById('workshopBtn'); return !!b && b.classList.contains('hr-dot') && b.offsetParent !== null; });
async function buy(p, device) {
  await click(p, device, '#workshopBtn');
  await waitState(p, ['WORKSHOP']);
  await click(p, device, '.hr-buy[id^="buy_"]:not([disabled])');
  const t = await now(p);
  await click(p, device, '#btnBack');
  await waitState(p, ['READY']);
  return t;
}

async function session(device, seed, srv) {
  const { browser, p, errors } = await open(device, seed, srv, false);
  const notes = [];
  try {
    await p.waitForFunction(() => window.__hr, null, { timeout: 30000, polling: 'raf' });
    // first press the moment the game accepts it (no human reaction time)
    const tap1 = await now(p);
    await press(p, device);
    await waitState(p, ['WINDUP', 'FLIGHT']);
    const firstActionAt = await enteredAt(p, 'WINDUP', tap1 - 20);
    await waitState(p, ['CAUGHT', 'MISSED']);
    const firstRewardAt = await enteredAt(p, 'CAUGHT');
    await waitState(p, ['READY', 'RUN_SUMMARY']);
    await again(p, device);

    let throws = 1;
    while (!(await canBuy(p)) && throws < 30) { await throwOnce(p, device, true); throws++; await again(p, device); }
    const firstUpgradeAt = await now(p);
    const throwsToUpgrade = throws;
    let boughtAt = await buy(p, device);

    // next goal: from a purchase until the next one is affordable (twice)
    const goals = [];
    for (let k = 0; k < 2; k++) {
      let n = 0;
      while (!(await canBuy(p)) && n < 30) { await throwOnce(p, device, true); n++; await again(p, device); }
      const at = await now(p);
      goals.push({ sec: (at - boughtAt) / 1000, throws: n });
      if (k < 1) boughtAt = await buy(p, device);
    }

    // end the running run (the first miss of a streak may be taken by the free save, B2)
    let n = 0;
    while (await stateOf(p) !== 'RUN_SUMMARY' && n < 6) { await throwOnce(p, device, false); n++; }
    if (await stateOf(p) !== 'RUN_SUMMARY') throw new Error('no run summary after 6 misses');
    const retries = [];
    await enteredAt(p, 'RUN_SUMMARY');
    let missAt = await lastEntered(p, 'MISSED');
    await again(p, device);

    // the measured run: catch, catch, miss → summary → Throw again → READY (median run of the balance bots: 2–8, 4 typical)
    let loop = null;
    for (let attempt = 0; attempt < 3 && !loop; attempt++) {
      let start = null, ok = true;
      const throwTimes = [];
      for (let i = 0; i < 3; i++) {
        const t0 = await throwOnce(p, device, i < 2);
        if (i === 0) { start = t0; retries.push((await enteredAt(p, 'WINDUP', t0 - 20) - missAt) / 1000); }
        throwTimes.push((await now(p) - t0) / 1000);
        if (i < 2 && await stateOf(p) === 'RUN_SUMMARY') { ok = false; notes.push(`run attempt ${attempt + 1}: unintended miss on throw ${i + 1}`); break; }
      }
      // the free save can still take the third throw
      while (ok && await stateOf(p) === 'READY') { await throwOnce(p, device, false); notes.push('free save took the miss'); }
      await p.waitForTimeout(50); // let the observer log the summary's frame
      missAt = await lastEntered(p, 'MISSED');
      const summaryAt = await lastEntered(p, 'RUN_SUMMARY');
      await again(p, device);
      if (ok) loop = { sec: (await enteredAt(p, 'READY', summaryAt) - start) / 1000, throwTimes };
    }
    if (!loop) throw new Error('could not record a 3-throw run');
    // one more retry sample from the measured run's miss
    const t0 = await now(p);
    await press(p, device);
    await waitState(p, ['WINDUP', 'FLIGHT']);
    retries.push((await enteredAt(p, 'WINDUP', t0 - 20) - missAt) / 1000);

    const log = await logOf(p);
    const at = (k) => log.find((e) => e.k === k)?.t ?? null;
    const sanity = await p.evaluate(() => ({ ticks: window.__hr.ticks, ms: performance.now(), perf: window.__hr.render.perf }));
    const fcp = await p.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null);
    return {
      seed, errors, notes,
      loadingSec: at('bootGone') / 1000,
      firstFrameSec: at('firstFrame') / 1000,
      fcpSec: fcp / 1000,
      firstActionSec: firstActionAt / 1000,
      firstRewardSec: firstRewardAt / 1000,
      firstUpgradeSec: firstUpgradeAt / 1000,
      throwsToUpgrade,
      loopSec: loop.sec,
      loopThrowSec: loop.throwTimes,
      retryFrictionSec: retries.reduce((a, b) => a + b, 0) / retries.length,
      retrySamples: retries,
      nextGoalSec: goals.reduce((a, g) => a + g.sec, 0) / goals.length,
      goalSamples: goals,
      ticksPerSec: sanity.ticks / (sanity.ms / 1000),
      avgFrameMs: sanity.perf.avgMs,
    };
  } finally { await browser.close(); }
}

async function throttledLoad(device, seed, srv) {
  const { browser, p, errors } = await open(device, seed, srv, true);
  try {
    await p.waitForFunction(() => window.__hr && !document.getElementById('boot'), null, { timeout: 60000, polling: 'raf' });
    const log = await logOf(p);
    const at = (k) => log.find((e) => e.k === k)?.t ?? null;
    return { seed, errors, firstFrameSec: at('firstFrame') / 1000, loadingSec: at('bootGone') / 1000 };
  } finally { await browser.close(); }
}

function sizeOf(dir) {
  let files = 0, bytes = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const f = join(dir, e.name);
    if (e.isDirectory()) { const s = sizeOf(f); files += s.files; bytes += s.bytes; }
    else { files++; bytes += statSync(f).size; }
  }
  return { files, bytes };
}

const srv = await serve('dist', 0);
const result = { at: new Date().toISOString(), build: sizeOf('dist'), runs: {}, throttled: {} };
try {
  for (const device of Object.keys(DEVICES)) {
    result.runs[device] = [];
    result.throttled[device] = [];
    for (const seed of SEEDS) {
      const r = await session(device, seed, srv);
      result.runs[device].push(r);
      console.log(device, seed, JSON.stringify(r));
      result.throttled[device].push(await throttledLoad(device, seed, srv));
      console.log(device, seed, 'throttled', JSON.stringify(result.throttled[device].at(-1)));
    }
  }
} finally {
  srv.close();
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(result, null, 1));
}
