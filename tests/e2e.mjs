// npm run test:e2e — Playwright Chromium against the built dist/ (run `npm run build` first; E26 needs `npm run release`).
// npm run test:e2e:smoke — the SMOKE list below only (same as TIER=smoke): the everyday check.
// WORKERS=<n> cases run at once (default 4; 1 = one after another in file order). The SERIAL cases always run alone.
// ONLY=<regex> picks cases by id (e.g. ONLY='^E0'); REPORT=<path> overrides tests/e2e-report.json (chunked runs merge
// into the same file, written once at the end). CHROME=<path> uses an installed Chrome instead of Playwright's Chromium.
// Screenshots: by default only a failed case is captured, to tests/e2e-fail/<id>.png. SHOTS_ON=1 (or SAVE_SHOTS=1)
// saves every shot to docs/screens/; SHOTS=<dir> does the same into <dir>. NO_SHOTS=1 captures nothing at all.
import { chromium } from 'playwright';
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const REPORT = process.env.REPORT || 'tests/e2e-report.json';
const SHOTS = process.env.SHOTS || 'docs/screens'; // SHOTS=<dir> keeps a check run from repainting the committed evidence
const flag = (v) => !!v && v !== '0';
const NO_SHOTS = flag(process.env.NO_SHOTS);
const SAVE = !NO_SHOTS && (flag(process.env.SHOTS_ON) || flag(process.env.SAVE_SHOTS) || !!process.env.SHOTS);
const FAILS = 'tests/e2e-fail';
const WORKERS = Math.max(1, Math.floor(Number(process.env.WORKERS)) || 4);
/** boot, first throw, catch, persistence, run summary, upgrades, ranking (READY TOP 5 lookup + summary post), language, mobile, basket */
const SMOKE = ['E00', 'E01', 'E02', 'E02c', 'E22', 'E17', 'E36', 'E29', 'E11', 'E13', 'E16', 'E59_390x844m'];
const TIER = process.argv.includes('--smoke') ? 'smoke' : process.env.TIER || 'full';
/** frame-time budgets, load times and audio-gain sampling read the wall clock: nothing else may run beside them */
const SERIAL = /^(E24|E21b$|E25$|E27$|E10$|E12$|E20$|E63$)/;
if (SAVE) mkdirSync(SHOTS, { recursive: true });
if (!existsSync('dist/index.html')) { console.error('dist/ missing: run `npm run build` first'); process.exit(1); }

const srv = await serve('dist', 0); // read-only static files: safe to share between workers
const BASE = `http://127.0.0.1:${srv.port}/index.html`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

/** an evidence screenshot: skipped unless SHOTS_ON */
const snap = async (p, name, opts = {}) => { if (SAVE) await p.screenshot({ path: `${SHOTS}/${name}`, ...opts }); };

/** the running case's contexts. A case's close() waits until its result is known, so a failure can still be captured */
const running = new AsyncLocalStorage();
async function newContext(opts) {
  const ctx = await browser.newContext(opts);
  const own = running.getStore();
  if (own) { own.push({ ctx, close: ctx.close.bind(ctx) }); ctx.close = async () => {}; }
  return ctx;
}

/** the Settings language set to Korean, on top of whatever save the case seeds */
const pickKorean = `try { const k = 'haulerang_save_v1', s = JSON.parse(localStorage.getItem(k) || '{"v":2}'); if (!s.settings || !s.settings.locale || s.settings.locale === 'auto') { s.settings = { ...s.settings, locale: 'ko' }; localStorage.setItem(k, JSON.stringify(s)); } } catch {}`;
/** TEST_PLAN §3 default flags; `sdk: 'real'` loads the real SDK script (network), anything else blocks it */
export const DEFAULT_QUERY = 'nosdk=1&test=1&manual=1&adfast=1&seed=7&day=2026-12-12';
async function open({ query = DEFAULT_QUERY, viewport = { width: 1280, height: 720 }, sdk = 'blocked', locale = 'en-US', init, koSetting = locale.startsWith('ko') } = {}) {
  const ctx = await newContext({ viewport, locale, deviceScaleFactor: 1 });
  if (sdk !== 'real') await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
  if (init) await ctx.addInitScript(init);
  if (koSetting) await ctx.addInitScript(pickKorean); // Auto is English: the Korean cases choose KO in the save
  const page = await ctx.newPage();
  page.errs = []; page.warns = [];
  page.on('pageerror', (e) => page.errs.push(e.message));
  page.on('console', (m) => {
    const txt = m.text();
    if (/Failed to load resource|ERR_FAILED|crazygames-sdk/i.test(txt) && sdk !== 'real') return; // the blocked SDK script, not our code
    if (m.type() === 'error') page.errs.push(txt);
    if (m.type() === 'warning') page.warns.push(txt);
  });
  await page.goto(`${BASE}?${query}`);
  page.ctx = ctx;
  return page;
}
const bootReady = (p) => p.waitForFunction(() => window.__hr && window.__hr.ready === true, null, { timeout: 15000 });
// B2: the cases below test what a miss does without the session's free save, so it is spent at boot (E53 keeps it)
const hookReady = async (p) => { await bootReady(p); await p.evaluate(() => window.__hr.game.spendSave()); };

// ── M1 helpers: drive the one button in ?manual=1 (each step = one frame of one tick) ──
const step = (p, n) => p.evaluate((k) => window.__hr.step(k), n);
const G = (p) => p.evaluate(() => { const g = window.__hr.game; return { state: g.state, phase: g.phase, x: g.x, y: g.y, ttH: g.ticksToHand, ghost: g.ghost, ghostDrawn: g.ghostDrawn, hint: g.hint, result: g.lastResult, streak: g.streak }; });
async function holdSpace(p, ticks) {
  await p.keyboard.down('Space'); await step(p, ticks); await p.keyboard.up('Space'); await step(p, 1);
  // E13: the power slot launches itself 24 ticks after the press — a shorter hold waits for it (held longer = a stretch)
  for (let i = 0; i < 40 && (await p.evaluate(() => window.__hr.game.state)) === 'WINDUP'; i++) await step(p, 1);
}
/** a save that skips the tutorial assist (lifetime throws ≥ 10) */
const seasonedSave = () => { localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); };


// ── T14 ad helpers: a strong save so throws fly far; misses forced through the real finish path ──
// (an init script string: Playwright serializes functions, so closures would be lost)
const adSave = (extra = {}) => {
  const save = JSON.stringify({ v: 1, coins: 300, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, runsTotal: 5, upgrades: { arm: 6, twist: 5, grip: 8, aerofoil: 8, counterweight: 8 }, relics: ['kite', 'weathervane'], hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 }, ...extra });
  return `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', ${JSON.stringify(save)}); }`;
};
/** on from a catch's Run Summary (the run goes on); returns G(p). A miss summary is left up for the case to read */
async function onFromCatch(p) {
  if (await p.evaluate(() => window.__hr.game.state === 'RUN_SUMMARY' && window.__hr.game.summary.caught)) { await p.click('#btnAgain'); await step(p, 2); }
  return G(p);
}
async function throwAnd(p, mode, metres = 150) { // mode: 'catch' | 'far' (ground at ≥ metres) | 'near' (stall at once)
  await holdSpace(p, mode === 'catch' ? 14 : 36);   // a short wind-up for catches: a light haul that reaches the hand
  let g = await G(p), n = 0;
  while (g.state === 'FLIGHT' && n++ < 3000) {
    if (mode === 'catch' && g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 1.5) await p.keyboard.press('Space');
    if (mode === 'far' && g.phase === 'OUT' && g.x >= metres * 10) await p.evaluate(() => window.__hr.game.forceEnd('ground'));
    if (mode === 'near' && g.phase === 'OUT' && g.x > 60) await p.evaluate(() => window.__hr.game.forceEnd('stall'));
    await step(p, mode === 'catch' ? 1 : 2); g = await G(p);
  }
  await step(p, mode === 'catch' ? 40 : 70);
  // the 4-tick hit-stop leaves step(40) at 34 ticks when frames render on time, and CAUGHT holds 36: finish the pose
  for (let i = 0; i < 80 && mode === 'catch' && (g = await G(p)).state === 'CAUGHT'; i++) await step(p, 1);
  return mode === 'catch' ? onFromCatch(p) : G(p);
}
const box = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { w: b.width, h: b.height, font: cs.fontSize + ' ' + cs.fontFamily + ' ' + cs.fontWeight, bg: cs.backgroundColor, color: cs.color, text: e.textContent, disabled: e.disabled, svg: !!e.querySelector('svg'), visible: b.width > 0 && getComputedStyle(e).visibility !== 'hidden' }; }, id);
const same = (a, b) => a && b && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1 && a.font === b.font && a.bg === b.bg && a.color === b.color;
const calls = (p) => p.evaluate(() => window.__hr.sdk.calls.slice());
const sleep = (p, ms) => p.waitForTimeout(ms);

/** what the READY ranking card overlaps among the HUD boxes, the DOM buttons outside it and the first-upgrade tag */
const cardClash = (p) => p.evaluate(() => {
  const card = document.getElementById('rankCard').getBoundingClientRect();
  // the pull tip's box adds its pointer's height (26 logical px) over the whole width; only the body counts here
  const tail = 26 * (document.getElementById('stage').getBoundingClientRect().height / 720);
  const others = window.__hr.render.hudBoxes.map((b) => ({ id: b.id, left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h - (b.id === 'pullTip' ? tail : 0) }));
  for (const e of document.querySelectorAll('#ui button')) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && !e.closest('#rankCard')) others.push({ id: e.id, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  // the tags above the bar's buttons (pseudo-elements): the first-upgrade one and "tap to evolve"
  for (const [sel, id] of [['.hr-nudge', 'nudgeTag'], ['#readyBar .hr-say', 'sayTag']]) for (const n of document.querySelectorAll(sel)) {
    const r = n.getBoundingClientRect();
    if (r.width <= 0) continue;
    const s = getComputedStyle(n, '::before'), f = parseFloat(s.fontSize);
    const h = parseFloat(s.height) + 0.6 * f + 0.28 * f, w = parseFloat(s.width) + 1.4 * f + 0.28 * f, bottom = r.top - 0.55 * f;
    others.push({ id, left: r.right - w, top: bottom - h, right: r.right, bottom });
  }
  const hit = others.filter((b) => card.left < b.right - 0.5 && b.left < card.right - 0.5 && card.top < b.bottom - 0.5 && b.top < card.bottom - 0.5).map((b) => b.id);
  const inside = card.left >= -0.5 && card.top >= -0.5 && card.right <= innerWidth + 0.5 && card.bottom <= innerHeight + 0.5;
  return { hit, inside, box: [card.left, card.top, card.width, card.height].map(Math.round) };
});

/** READY keeps its centre clear: these three are not drawn there any more (they live in the Orders panel and the badge) */
const offReady = async (p) => (await p.evaluate(() => window.__hr.render.hudBoxes.map((b) => b.id))).filter((id) => ['goals', 'session', 'forecast'].includes(id));
/** what the wind badge overlaps among the DOM buttons and the ranking card, and whether it is inside the viewport */
const badgeClash = (p) => p.evaluate(() => {
  const r = document.getElementById('windBadge').getBoundingClientRect();
  const over = [...document.querySelectorAll('#ui button, #rankCard')].filter((e) => e.id !== 'windBadge' && getComputedStyle(e).visibility !== 'hidden').filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && r.left < b.right - 0.5 && b.left < r.right - 0.5 && r.top < b.bottom - 0.5 && b.top < r.bottom - 0.5; }).map((e) => e.id);
  return { over, inside: r.width > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 };
});
/** today's goals and the session line, read from the Orders panel (opened and closed again): text, bars and fit */
async function goalsPanel(p, shotName) {
  await p.click('#ordersBtn'); await step(p, 1); await sleep(p, 220); await step(p, 1);
  const r = await p.evaluate(() => {
    const m = document.getElementById('ordersPanel'); if (!m) return null;
    const b = m.getBoundingClientRect(), line = document.getElementById('sessionLine');
    const scroll = [m, ...m.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible').map((e) => e.id || e.className);
    const out = [...m.querySelectorAll('#todayGoals > *')].filter((e) => { const q = e.getBoundingClientRect(); return q.left < b.left - 0.5 || q.right > b.right + 0.5; }).length;
    return {
      rows: [...m.querySelectorAll('#todayGoals .hr-gtext')].map((e) => e.textContent),
      bars: [...m.querySelectorAll('#todayGoals .hr-goalrow .hr-ofill')].filter((e) => /%$/.test(e.style.width)).length,
      done: m.querySelectorAll('#todayGoals .hr-goalrow.done').length,
      session: line?.textContent ?? null, paid: !!line?.classList.contains('done'),
      scroll, out, inside: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5,
      goals: window.__hr.game.goals, chip: window.__hr.render.sessionChip,
    };
  });
  if (shotName) await snap(p, shotName);
  if (r) { await p.click('#btnOrdersBack'); await step(p, 1); }
  return r;
}
/** what is wrong with the panel as a home for the goals (null list = nothing): all lines of game.goals, a bar each, fits */
const panelFaults = (r) => !r ? ['no orders panel'] : [
  ...(JSON.stringify(r.rows) === JSON.stringify(r.goals) && r.rows.length > 0 ? [] : [`rows ${JSON.stringify(r.rows)} != ${JSON.stringify(r.goals)}`]),
  ...(r.bars === r.rows.length ? [] : [`bars ${r.bars}/${r.rows.length}`]),
  ...(r.scroll.length || r.out || !r.inside ? [`panel fit ${JSON.stringify({ scroll: r.scroll, out: r.out, inside: r.inside })}`] : []),
];

// ── T15: responsive QA pass (E14) — every state at one CrazyGames QA size; HUD boxes pairwise, modal fit, text sizes ──
const QA_SIZES = [[821, 462], [907, 510], [1920, 1080], [800, 450], [1216, 684], [1080, 607], [1366, 768], [1280, 720]];
const overlaps = (bs) => { const o = []; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i], b = bs[j]; if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) o.push(`${a.id}×${b.id}`); } return o; };
async function hudCheck(p, label, vw, vh) {
  const bs = await p.evaluate(() => window.__hr.render.hudBoxes);
  const out = bs.filter((b) => b.x < -0.5 || b.y < -0.5 || b.x + b.w > vw + 0.5 || b.y + b.h > vh + 0.5).map((b) => b.id);
  const ov = overlaps(bs);
  return out.length || ov.length ? [`${label}: out=${out} overlap=${ov}`] : [];
}
async function modalCheck(p, label, sel, vw, vh) {
  const r = await p.evaluate(({ sel }) => {
    const m = document.querySelector(sel); if (!m) return { missing: true };
    const b = m.getBoundingClientRect();
    let scroll = 0, tiny = 0;
    for (const e of [m, ...m.querySelectorAll('*')]) {
      if (e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible') scroll++;
      const t = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (t && e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 11.5) tiny++;
    }
    return { x: b.left, y: b.top, r: b.right, b: b.bottom, scroll, tiny };
  }, { sel });
  if (r.missing) return [`${label}: ${sel} missing`];
  const bad = r.scroll > 0 || r.tiny > 0 || r.x < -0.5 || r.y < -0.5 || r.r > vw + 0.5 || r.b > vh + 0.5;
  return bad ? [`${label}: ${JSON.stringify(r)}`] : [];
}
function e14(vw, vh) {
  return async () => {
    const tag = `${vw}x${vh}`, shot = async (p, st) => snap(p, `qa/${st}_${tag}.jpg`, { type: 'jpeg', quality: 72 });
    const bad = [];
    const p = await open({ viewport: { width: vw, height: vh }, init: adSave() });
    await hookReady(p); await step(p, 2);
    const px = await p.evaluate(() => window.__hr.render.hudPx);
    if (px.number < 24 || px.body < 18) bad.push(`text number=${px.number.toFixed(1)} body=${px.body.toFixed(1)}`);
    bad.push(...await hudCheck(p, 'READY', vw, vh)); await shot(p, 'ready');
    // a run with no offer: a short stall first (bank 0, small drop)
    await p.keyboard.down('Space'); await step(p, 24); bad.push(...await hudCheck(p, 'WINDUP', vw, vh)); await shot(p, 'windup');
    await p.keyboard.up('Space'); await step(p, 40); bad.push(...await hudCheck(p, 'OUT', vw, vh)); await shot(p, 'out');
    await p.evaluate(() => window.__hr.game.forceEnd('stall')); await step(p, 70);
    bad.push(...await modalCheck(p, 'SUMMARY miss', '#summary', vw, vh)); await shot(p, 'summary_miss');
    const none = await p.evaluate(() => !document.getElementById('btnRescue'));
    if (!none) bad.push('a miss with no streak offers a rescue');
    await p.click('#btnAgain'); await step(p, 2);
    // a caught throw: RETURN with ghost, CAUGHT callout, its summary
    await holdSpace(p, 14);
    let g = await G(p), n = 0;
    while (!(g.phase === 'RETURN' && g.ttH !== null && g.ttH < 30) && g.state === 'FLIGHT' && n++ < 600) { await step(p, 1); g = await G(p); }
    bad.push(...await hudCheck(p, 'RETURN', vw, vh)); await shot(p, 'return_ghost');
    while (g.state === 'FLIGHT' && g.ttH > 1.5 && n++ < 900) { await step(p, 1); g = await G(p); }
    await p.keyboard.press('Space'); await step(p, 3);
    const caught = await p.evaluate(() => ({ s: window.__hr.game.state, grade: window.__hr.game.lastResult?.grade ?? window.__hr.game.lastResult?.reason ?? null }));
    bad.push(...await hudCheck(p, 'CAUGHT', vw, vh)); await shot(p, 'caught');
    await step(p, 60); // E3: a PERFECT catch adds a 0.4 s slow-mo (render 0.6×) before the summary
    bad.push(...await modalCheck(p, 'SUMMARY catch', '#summary', vw, vh)); await shot(p, 'summary_catch');
    await onFromCatch(p);
    await holdSpace(p, 36); await step(p, 8); await p.evaluate(() => window.__hr.game.forceEnd('stall')); await step(p, 6);
    bad.push(...await hudCheck(p, 'MISS', vw, vh)); await shot(p, 'miss');
    await step(p, 64);
    bad.push(...await modalCheck(p, 'SUMMARY dropped', '#summary', vw, vh)); await shot(p, 'summary_dropped');
    await p.click('#btnWorkshop'); await step(p, 1);
    bad.push(...await modalCheck(p, 'WORKSHOP', '#workshop', vw, vh)); await shot(p, 'workshop');
    await p.click('#btnBack'); await step(p, 1);
    await p.click('#boomerangBtn'); await step(p, 1);
    bad.push(...await modalCheck(p, 'BOOMERANGS', '#boomerangShop', vw, vh)); await shot(p, 'boomerangs');
    await p.click('#btnBoomBack'); await step(p, 1);
    await p.click('#pauseBtn'); await step(p, 1);
    bad.push(...await modalCheck(p, 'PAUSE', '#pausePanel', vw, vh)); await shot(p, 'pause');
    await p.click('#btnSettings'); await step(p, 1);
    bad.push(...await modalCheck(p, 'SETTINGS', '#settingsPanel', vw, vh)); await shot(p, 'settings');
    await p.ctx.close();
    // ads unavailable: Workshop with the disabled twin + note
    const q = await open({ viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + '&adblock=1', init: adSave() });
    await hookReady(q); await step(q, 2); await q.click('#workshopBtn'); await step(q, 1);
    bad.push(...await modalCheck(q, 'ADS OFF', '#workshop', vw, vh)); await shot(q, 'ads_off');
    const note = await q.evaluate(() => document.getElementById('adNote')?.textContent ?? null);
    await q.ctx.close();
    const ok = bad.length === 0 && caught.s === 'CAUGHT' && note === 'Ads unavailable' && p.errs.length === 0 && q.errs.length === 0;
    return [ok, `${tag}: text ${px.number.toFixed(1)}/${px.body.toFixed(1)} px catch=${caught.s} adsOff="${note}" problems=${JSON.stringify(bad)} errors=${p.errs.concat(q.errs).join('|')}`];
  };
}

// ── T15: 60 s soak per biome (E24) — real rAF at 1920×1080, a full 14-item haul re-staged whenever the throw ends ──
function e24(name, m) {
  return async () => {
    const all = `localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 500, throwsTotal: 40, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, bestM: 2700, relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'], hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] }))});`;
    const haul = ['apple', 'pear', 'apple', 'melon', 'gem', 'apple', 'relic', 'pear', 'goldenAcorn', 'apple', 'gem', 'melon', 'apple', 'pear'];
    const p = await open({ viewport: { width: 1920, height: 1080 }, query: 'nosdk=1&test=1&seed=7&day=2026-12-12', init: all });
    await hookReady(p);
    const cdp = await p.ctx.newCDPSession(p);
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
    const stage = () => p.evaluate(([mm, h]) => window.__hr.render.stage({ m: mm, haul: h, trail: 'rainbow' }), [m, haul]);
    await stage(); await p.waitForTimeout(1500);
    const h0 = await heap();
    await p.evaluate(() => window.__hr.render.resetPerf());
    const t0 = Date.now(); let restages = 0;
    while (Date.now() - t0 < 60000) {
      const s = await p.evaluate(() => window.__hr.game.state);
      if (s !== 'FLIGHT') { if (s === 'RUN_SUMMARY') await p.click('#btnAgain'); await stage(); restages++; }
      await p.waitForTimeout(250);
    }
    const perf = await p.evaluate(() => window.__hr.render.perf);
    const h1 = await heap();
    const fx = await p.evaluate(() => window.__hr.render.particles);
    await p.ctx.close();
    const growMb = (h1 - h0) / 1048576;
    // headless Chromium delivers ~22 rAF/s on this machine (E24m1 sees the same): the floor guarantees enough samples, the budget is per frame
    const ok = perf.frames >= 1000 && perf.p95Ms <= 16 && perf.avgMs <= 8 && growMb < 10 && p.errs.length === 0;
    return [ok, `${name} @${m} m: frames=${perf.frames} avg ${perf.avgMs.toFixed(2)} ms p95 ${perf.p95Ms.toFixed(2)} ms max ${perf.maxMs.toFixed(1)} ms heap ${(h0 / 1048576).toFixed(1)}→${(h1 / 1048576).toFixed(1)} MB (${growMb >= 0 ? '+' : ''}${growMb.toFixed(2)}) restages=${restages} particles=${JSON.stringify(fx)} errors=${p.errs.join('|')}`];
  };
}

export const cases = {
  async E00() { // smoke: loads, canvas present, zero console errors/warnings from our code (QA row 1)
    const p = await open();
    await p.waitForLoadState('load');
    await p.waitForTimeout(300);
    const canvas = await p.evaluate(() => { const c = document.getElementById('stage'); return c ? { w: c.width, h: c.height, tag: c.tagName } : null; });
    const px = await p.evaluate(() => { const c = document.getElementById('stage'); const d = c.getContext('2d').getImageData(640, 60, 1, 1).data; return [d[0], d[1], d[2]]; });
    await snap(p, `boot_1280x720.png`);
    await p.ctx.close();
    const ok = canvas?.tag === 'CANVAS' && px.some((v) => v > 0) && p.errs.length === 0 && p.warns.length === 0;
    return [ok, `canvas=${JSON.stringify(canvas)} pixel=${px} errors=${p.errs.length} warnings=${p.warns.length} ${p.errs.concat(p.warns).join(' | ')}`];
  },
  async E01() { // cold load: title is the live READY screen, gameplayStart at READY, one press-and-release throws (QA 4)
    const p = await open();
    await hookReady(p); await step(p, 2);
    const ready = await G(p);
    const calls = await p.evaluate(() => window.__hr.sdk.calls);
    await snap(p, `m1_ready_1280x720.png`);
    await p.keyboard.down('Space'); await step(p, 12); // E13: mid-spin (the slot launches itself on tick 24)
    const wind = await G(p);
    await snap(p, `m1_windup_1280x720.png`);
    await p.keyboard.up('Space'); await step(p, 50);
    const out = await G(p);
    await snap(p, `m1_out_1280x720.png`);
    await p.ctx.close();
    const ok = ready.state === 'READY' && ready.hint === 'TAP TO THROW' && calls.at(-1) === 'gameplayStart' && wind.state === 'WINDUP'
      && out.state === 'FLIGHT' && out.phase === 'OUT' && out.x > 50 && !out.ghostDrawn && p.errs.length === 0;
    return [ok, `ready=${ready.state} hint="${ready.hint}" lastCall=${calls.at(-1)} windup=${wind.state} hint2="${wind.hint}" after release=${out.state}/${out.phase} x=${out.x?.toFixed(0)} ghostInOut=${out.ghostDrawn} errors=${p.errs.join('|')}`];
  },
  async E25() { // (T18) cold load under 4× CPU throttle + "Fast 3G"-class network: first gameplayStart ≤ 3 s (AGENTS §5)
    const ctx = await newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${BASE}?nosdk=1&test=1&seed=7&day=2026-12-12`);
    await page.waitForFunction(() => window.__hr && window.__hr.sdk.calls.includes('gameplayStart'), null, { timeout: 20000 });
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), bytes: performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || 0), 0) + (n.transferSize || 0) }; });
    const startMs = await page.evaluate(() => Math.round(window.__hr.sdk.firstStartMs ?? -1));
    await ctx.close();
    const ok = startMs > 0 && startMs <= 3000 && errs.length === 0;
    return [ok, `firstGameplayStart=${startMs} ms (4× CPU, 1.6 Mbps/150 ms) domContentLoaded=${nav.dcl} load=${nav.load} transferred=${(nav.bytes / 1024).toFixed(1)} KB errors=${errs.join('|')}`];
  },
  async E27() { // boot screen: up before the game script has arrived, its bar never stands still, gone once the game runs
    const ctx = await newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await ctx.route('https://sdk.crazygames.com/**', () => undefined); // a hanging SDK request must not hold back the first paint
    await ctx.route('**/assets/index-*.js', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${BASE}?nosdk=1&test=1&seed=7&day=2026-12-12`, { waitUntil: 'commit' });
    await p.waitForSelector('#boot .bt-fill', { timeout: 1500 });
    const xs = await p.evaluate(async () => {
      const el = document.querySelector('#boot .bt-fill'), out = [];
      for (let i = 0; i < 8; i++) { out.push(new DOMMatrix(getComputedStyle(el).transform).e); await new Promise((r) => setTimeout(r, 200)); }
      return out;
    });
    const early = await p.evaluate(() => ({ game: !!window.__hr, imgs: [...document.querySelectorAll('#boot img')].every((i) => i.complete && i.naturalWidth > 0) }));
    // (page.screenshot would wait for the hanging request)
    if (SAVE) {
      const cdp = await ctx.newCDPSession(p);
      writeFileSync(`${SHOTS}/boot_loading_1280x720.png`, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
    await p.waitForFunction(() => window.__hr && window.__hr.sdk.calls.includes('gameplayStart') && !document.getElementById('boot'), null, { timeout: 10000 });
    await ctx.close();
    const moving = xs.every((x, i) => i === 0 || x > xs[i - 1]);
    return [moving && !early.game && early.imgs && errs.length === 0, `bar x=${xs.map((x) => x.toFixed(0)).join('→')} before the game=${!early.game} pictures=${early.imgs} removed=true errors=${errs.join('|')}`];
  },
  async E26() { // (T18) the single-file release/index.html (npm run release) boots alone, reaches READY and throws
    if (!existsSync('release/index.html')) return [false, 'release/index.html missing: run npm run release'];
    const rs = await serve('release', 0);
    const ctx = await newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
    const p = await ctx.newPage(); p.errs = []; p.ctx = ctx;
    const reqs = []; p.on('request', (r) => reqs.push(r.url().replace(/\?.*$/, '')));
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(`http://127.0.0.1:${rs.port}/index.html?${DEFAULT_QUERY}`);
    await hookReady(p); await step(p, 2);
    const ready = await G(p);
    await holdSpace(p, 30); await step(p, 40);
    const out = await G(p);
    await ctx.close(); await rs.close();
    const local = [...new Set(reqs.filter((u) => !u.startsWith('https://sdk.crazygames.com/')).map((u) => u.replace(/^http:\/\/127\.0\.0\.1:\d+\//, '')))];
    const ok = ready.state === 'READY' && out.state === 'FLIGHT' && local.length === 1 && local[0] === 'index.html' && p.errs.length === 0;
    return [ok, `ready=${ready.state} afterThrow=${out.state} x=${out.x?.toFixed(0)} requests=${JSON.stringify(local)} errors=${p.errs.join('|')}`];
  },
  async E02() { // first 3 throws are caught by assist; "TAP TO CATCH!" on the first return only; first catch banks ≥ 20 (QA 4)
    const p = await open();
    await hookReady(p); await step(p, 2);
    const per = [];
    for (let i = 0; i < 3; i++) {
      await holdSpace(p, 36);
      const hints = new Set(); let g = await G(p), n = 0;
      while (g.state === 'FLIGHT' && n++ < 400) { await step(p, 3); g = await G(p); if (g.phase === 'RETURN' && g.hint) hints.add(g.hint); if (i === 0 && g.phase === 'RETURN' && g.ttH !== null && g.ttH < 60 && !per.shot) { per.shot = true; await snap(p, `m1_return_ghost_1280x720.png`); } }
      if (i === 0) await snap(p, `m1_caught_1280x720.png`);
      const coins = await p.evaluate(() => window.__hr.game.coins);
      per.push({ state: g.state, reason: g.result?.endReason, hints: [...hints], streak: g.streak, coins });
      await step(p, 40); // + a PERFECT catch's slow-mo: the Run Summary, then "Throw again" goes back to READY
      for (let k = 0; k < 60 && (await G(p)).state === 'CAUGHT'; k++) await step(p, 2);
      await onFromCatch(p);
      if (i === 0) { // A1: back in READY after the first catch, the Workshop is affordable and pulses under its tag
        per.nudge = await p.evaluate(() => { const b = document.getElementById('workshopBtn'); const r = b?.getBoundingClientRect(); return { on: !!b?.classList.contains('hr-nudge'), dot: !!b?.classList.contains('hr-dot'), tag: b?.dataset.nudge ?? '', visible: !!r && r.width > 0 && getComputedStyle(document.getElementById('readyBar')).display !== 'none' }; });
        await snap(p, `a1_first_upgrade_nudge_1280x720.png`);
      }
    }
    const save = await p.evaluate(() => { window.__hr.save.flush(); return window.__hr.save.data; });
    await p.ctx.close();
    const ok = per.every((r) => r.state === 'CAUGHT' && r.reason === 'caught') && per[0].coins >= 10 && per[1].coins > per[0].coins
      && per.nudge?.on && per.nudge.dot && per.nudge.visible && per.nudge.tag.length > 0 && per[0].hints.join() === 'TAP TO CATCH!' && per[1].hints.length === 0 && per[2].hints.length === 0
      && save.throwsTotal === 3 && save.hintsSeen.includes('tapToCatch') && save.stats.catches === 3 && p.errs.length === 0;
    return [ok, `nudge=${JSON.stringify(per.nudge)} throws=${JSON.stringify(per)} saved throws=${save.throwsTotal} catches=${save.stats.catches} hints=${save.hintsSeen} errors=${p.errs.join('|')}`];
  },
  async E30() { // A2: today's goals (next relic m to go + Arm Power coins to go) — off the READY screen, in the Orders panel, fitting; no HUD overlap
    const out = [], errs = [];
    for (const [vw, vh, extra] of [[1280, 720, ''], [844, 390, '&device=mobile'], [390, 844, '&device=mobile']]) {
      const p = await open({ viewport: { width: vw, height: vh }, init: seasonedSave, query: DEFAULT_QUERY + extra });
      await hookReady(p); await step(p, 3);
      const bad = [], gone = await offReady(p);
      if (gone.length) bad.push(`still on READY: ${gone}`);
      bad.push(...await hudCheck(p, 'READY', vw, vh));
      const badge = await badgeClash(p); // EN labels: the bar is at its widest
      if (badge.over.length || !badge.inside) bad.push(`badge ${JSON.stringify(badge)}`);
      const r = await goalsPanel(p, `a2_ready_goals_${vw}x${vh}.png`);
      bad.push(...panelFaults(r));
      if (r && !(r.rows.some((s) => /to go/.test(s)) && r.rows.some((s) => /coins to go|ready to buy/.test(s)))) bad.push(`goals ${JSON.stringify(r.rows)}`);
      out.push(bad.length ? `${vw}x${vh}: ${bad.join(',')}` : `${vw}x${vh} ok`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => x.endsWith(' ok')) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E31() { // B1: after relic 1 the next goal is the distance marker (Orders panel); the summary itself carries no goal or tomorrow line
    const save = JSON.stringify({ v: 1, coins: 50, throwsTotal: 20, relics: ['kite'], bestM: 120, daily: { lastBasketDay: '2026-12-12', loginStreak: 2, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } });
    const init = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', ${JSON.stringify(save)}); }`;
    const out = [], errs = [];
    for (const [vw, vh, extra] of [[1280, 720, ''], [844, 390, '&device=mobile'], [390, 844, '&device=mobile']]) {
      const p = await open({ viewport: { width: vw, height: vh }, init, query: DEFAULT_QUERY + extra });
      await hookReady(p); await step(p, 3);
      const panel = await goalsPanel(p);
      const ready = !panelFaults(panel).length && panel.rows.some((s) => /150 m marker/.test(s)) && !(await offReady(p)).length ? await p.evaluate(() => window.__hr.game.state) : JSON.stringify(panel);
      await throwAnd(p, 'near');
      for (let i = 0; i < 20 && !(await p.$('#summary')); i++) await step(p, 10);
      const r = await p.evaluate(() => {
        const m = document.getElementById('summary'); if (!m) return null;
        const b = m.getBoundingClientRect();
        const sc = [m, ...m.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible').map((e) => e.id || e.className);
        return { extra: ['sumQuest', 'sumGoal', 'sumTomorrow', 'sumToday', 'sumBuy', 'offer'].filter((id) => document.getElementById(id)), buttons: [...m.querySelectorAll('.hr-btnrow button')].map((e) => e.id).join(), sc, inside:b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 };
      });
      await snap(p, `b1c2_summary_${vw}x${vh}.png`);
      const bad = [];
      if (ready !== 'READY') bad.push(`ready card: ${ready}`);
      if (!r) bad.push('no summary');
      else {
        if (r.extra.length || r.buttons !== 'btnAgain,btnWorkshop') bad.push(`summary extras ${r.extra} buttons ${r.buttons}`);
        if (r.sc.length || !r.inside) bad.push(`fit ${JSON.stringify({ sc: r.sc, inside: r.inside })}`);
      }
      out.push(bad.length ? `${vw}x${vh}: ${bad.join(', ')}` : `${vw}x${vh} ok`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => x.endsWith(' ok')) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E32() { // C2: the basket strip marks the day-3 and day-7 gifts; claiming on day 3 unlocks the Petals trail (saved, toast)
    const out = [], errs = []; let claim = null;
    for (const [vw, vh, extra] of [[1280, 720, ''], [844, 390, '&device=mobile'], [390, 844, '&device=mobile']]) {
      const p = await open({ viewport: { width: vw, height: vh }, init: adSave({ daily: { lastBasketDay: '2026-12-11', loginStreak: 2, lastSeenDay: '2026-12-11' } }), query: DEFAULT_QUERY + extra });
      await hookReady(p); await step(p, 2);
      const r = await p.evaluate(() => {
        const m = document.getElementById('basketPanel'); if (!m) return null;
        const b = m.getBoundingClientRect(), g3 = document.getElementById('basketGift3'), g7 = document.getElementById('basketGift7');
        const sc = [m, ...m.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible').map((e) => e.id || e.className);
        return { g3: g3?.dataset.gift ?? null, g7: g7?.dataset.gift ?? null, today: !!g3?.classList.contains('today'), sc, inside: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 };
      });
      await snap(p, `c2_basket_gift_${vw}x${vh}.png`);
      if (vw === 1280) {
        await p.click('#basketClaim'); await step(p, 2);
        claim = await p.evaluate(() => ({ owned: window.__hr.save.data.trails.owned, toast: document.getElementById('toast')?.textContent ?? '' }));
      }
      const bad = [];
      if (!r) bad.push('no basket');
      else if (r.g3 !== 'Petals' || r.g7 !== 'Sparkle' || !r.today || r.sc.length || !r.inside) bad.push(JSON.stringify(r));
      out.push(bad.length ? `${vw}x${vh}: ${bad.join(', ')}` : `${vw}x${vh} ok`);
      errs.push(...p.errs); await p.ctx.close();
    }
    const claimed = !!claim && claim.owned.includes('petals') && /Petals trail unlocked/.test(claim.toast);
    return [out.every((x) => x.endsWith(' ok')) && claimed && errs.length === 0, `${out.join(' | ')} claim=${JSON.stringify(claim)} errors=${errs.join('|')}`];
  },
  async E33() { // C1: a first-day account (no relic, short best) gets only orders it can do, with a starter order; panel fits
    const save = JSON.stringify({ v: 1, coins: 30, throwsTotal: 4, bestM: 28, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 4 } });
    const init = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', ${JSON.stringify(save)}); }`;
    const late = /gems|acorn|stretch|dist400|runBank800|apples8|melons2|perfect5|clutch3/;
    const out = [], errs = [];
    for (const [vw, vh, extra] of [[1280, 720, ''], [844, 390, '&device=mobile'], [390, 844, '&device=mobile']]) {
      const p = await open({ viewport: { width: vw, height: vh }, init, query: DEFAULT_QUERY + extra });
      await hookReady(p); await step(p, 2);
      const ids = await p.evaluate(() => window.__hr.save.data.orders.active.map((a) => a.id));
      await p.click('#ordersBtn'); await step(p, 1); await sleep(p, 120);
      const fit = await p.evaluate(() => {
        const m = document.querySelector('.hr-panel'); if (!m) return null; const b = m.getBoundingClientRect();
        const sc = [m, ...m.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible').map((e) => e.id || e.className);
        return { sc, inside: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 };
      });
      await snap(p, `c1_orders_day1_${vw}x${vh}.png`);
      const bad = [];
      if (ids.length !== 3 || ids.some((id) => late.test(id)) || !ids.some((id) => ['catches10', 'dist200', 'runBank300'].includes(id))) bad.push(`orders ${ids}`);
      if (!fit || fit.sc.length || !fit.inside) bad.push(`fit ${JSON.stringify(fit)}`);
      out.push(bad.length ? `${vw}x${vh}: ${bad.join(', ')}` : `${vw}x${vh} ok ${ids}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E34() { // C3: READY offers today's Daily Run (top left) + the wind goal line; the run posts to today's board; Today / All time tabs; fits at 3 sizes
    const LB = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
    const DAYNO = Math.floor(Date.UTC(2026, 11, 12) / 864e5);
    const hit = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
    const out = [], errs = [];
    for (const [vw, vh, extra] of [[1280, 720, ''], [844, 390, '&device=mobile'], [390, 844, '&device=mobile']]) {
      const posts = [], gets = [];
      const board = Array.from({ length: 12 }, (_, i) => ({ nickname: `Daily${i + 1}`, score: 300 - i * 20, wave: DAYNO, created_at: '2026-12-12T00:00:00Z' }));
      const p = await open({ viewport: { width: vw, height: vh }, init: adSave({ bestM: 320 }), query: DEFAULT_QUERY + '&lb=on' + extra });
      await p.ctx.route(`${LB}**`, (r) => {
        if (r.request().method() === 'POST') { const b = JSON.parse(r.request().postData()); posts.push(b); board.push({ ...b, created_at: '2026-12-12T01:00:00Z' }); board.sort((a, c) => c.score - a.score); return r.fulfill({ status: 201, body: '' }); }
        gets.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board.slice(0, 20)) });
      });
      await hookReady(p); await step(p, 3);
      const layout = () => p.evaluate(() => {
        const rect = (id) => { const e = document.getElementById(id); if (!e || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.width > 0 ? { id, x: b.left, y: b.top, w: b.width, h: b.height } : null; };
        return { btn: rect('dailyBtn'), dom: ['readyBar', 'pauseBtn', 'muteBtn'].map(rect).filter(Boolean), bs: window.__hr.render.hudBoxes, goals: window.__hr.game.goals, offered: window.__hr.game.dailyOffered, daily: window.__hr.game.dailyRun, state: window.__hr.game.state };
      });
      const fit = (r, needBtn) => {
        const bad = [];
        if (needBtn) {
          if (!r.btn) bad.push('no daily button');
          else {
            if (r.btn.x < -0.5 || r.btn.y < -0.5 || r.btn.x + r.btn.w > vw + 0.5 || r.btn.y + r.btn.h > vh + 0.5) bad.push('button outside');
            for (const b of [...r.bs, ...r.dom]) if (hit(r.btn, b)) bad.push(`dailyBtn×${b.id} ${JSON.stringify([r.btn, b])}`);
          }
        }
        if (r.bs.some((b) => ['goals', 'session', 'forecast'].includes(b.id))) bad.push('the READY centre is not clear');
        bad.push(...overlaps(r.bs).map((o) => `hud ${o}`));
        return bad;
      };
      const r0 = await layout();
      const bad = fit(r0, true);
      if (!r0.offered || !r0.goals.some((t) => /Today's wind: catch 5 0\/5 \(\+\d+\)/.test(t))) bad.push(`ready ${JSON.stringify(r0.goals)} offered=${r0.offered}`);
      bad.push(...panelFaults(await goalsPanel(p)));
      await snap(p, `c3_daily_offer_${vw}x${vh}.png`);
      await p.click('#dailyBtn'); await step(p, 2);
      const r1 = await layout();
      bad.push(...fit(r1, false));
      const saved = await p.evaluate(() => window.__hr.save.data.daily.dailyRunDay);
      if (r1.btn || r1.daily !== '2026-12-12' || saved !== '2026-12-12' || !/^DAILY RUN/.test(r1.goals[0] ?? '')) bad.push(`started ${JSON.stringify({ btn: r1.btn, daily: r1.daily, saved, goals: r1.goals })}`);
      await snap(p, `c3_daily_on_${vw}x${vh}.png`);
      if (vw !== 390) { // the post + tabs flow (portrait letterboxes to a 390×219 stage where panels scroll, E29)
        await throwAnd(p, 'catch'); await throwAnd(p, 'far'); await step(p, 2);
        const sum = await p.evaluate(() => ({ state: window.__hr.game.state, daily: window.__hr.game.summary?.daily, best: Math.round(window.__hr.game.summary?.distanceM ?? 0), msg: document.getElementById('lbMsg')?.textContent }));
        if (sum.state !== 'RUN_SUMMARY' || sum.daily?.day !== DAYNO || sum.msg !== "Post this run's records to the ranking?") bad.push(`summary ${JSON.stringify(sum)}`);
        await p.click('#lbPostOpen'); await step(p, 1); await sleep(p, 200);
        const runAsk = await p.evaluate(() => ({ dist: document.getElementById('lbRunDist')?.textContent ?? '', throwRow: !!document.getElementById('lbRunThrow') }));
        await p.click('#lbPostDist'); await step(p, 1); await sleep(p, 200);
        const formAsk = await p.evaluate(() => ({ ask: document.querySelector('#lbForm .hr-lbask')?.textContent ?? '', tabsHidden: getComputedStyle(document.getElementById('rankTabs')).display === 'none' }));
        await p.fill('#lbNick', 'Daily Pip'); await p.click('#lbPost'); await sleep(p, 400); await step(p, 1);
        const b = posts[0] ?? {};
        const after = await p.evaluate(() => ({ me: document.querySelector('#rankTable .hr-rankrow.me .hr-rankname')?.textContent, today: document.getElementById('rankTabToday')?.classList.contains('on'), tabs: getComputedStyle(document.getElementById('rankTabs')).display }));
        if (!formAsk.tabsHidden || !/today's Daily Run/.test(formAsk.ask) || !runAsk.dist.includes(`${sum.best.toLocaleString('en-US')} m`) || posts.length !== 1 || b.mode !== 'haulerang_dist_daily' || b.wave !== DAYNO || b.game_slug !== 'haulerang' || !(sum.best > 0) || b.score !== sum.best || !after.me?.startsWith('Daily Pip') || !after.today || (after.tabs === 'none' && vw !== 844)) bad.push(`post ${JSON.stringify({ runAsk, formAsk, posts, after })}`);
        if (!gets.some((u) => u.includes('mode=eq.haulerang_dist_daily') && u.includes(`wave=eq.${DAYNO}`))) bad.push('no daily GET');
        await snap(p, `c3_rank_today_${vw}x${vh}.png`);
        const fitT = vw === 844 ? [] : await modalCheck(p, 'RANK today', '#rankPanel', vw, vh);
        bad.push(...fitT);
        if (after.tabs === 'none') {   // touch: the run card keeps the board tabs out of the way while it is open — Back to READY, then the lookup panel has them
          await p.click('#rankBack'); await step(p, 1);
          await p.click('#btnAgain'); await step(p, 2);
          const again = await p.evaluate(() => ({ offered: window.__hr.game.dailyOffered, btn: getComputedStyle(document.getElementById('dailyBtn')).display }));
          if (again.offered || again.btn !== 'none') bad.push(`again ${JSON.stringify(again)}`);
          await p.click('#rankCardOpen'); await step(p, 1); await sleep(p, 250);
          const tabsLook = await p.evaluate(() => ({ tabs: getComputedStyle(document.getElementById('rankTabs')).display, all: document.getElementById('rankTabAll')?.classList.contains('on') }));
          await p.click('#rankTabAll'); await sleep(p, 300); await step(p, 1);
          const all = await p.evaluate(() => ({ all: document.getElementById('rankTabAll')?.classList.contains('on'), sub: document.getElementById('rankSub')?.textContent }));
          if (tabsLook.tabs === 'none' || !tabsLook.all || !all.all || !gets.some((u) => /mode=eq\.haulerang_dist(&|$)/.test(u) && !u.includes('wave=')) || !/all players/.test(all.sub ?? '')) bad.push(`lookup tabs ${JSON.stringify({ tabsLook, all, gets })}`);
          await p.click('#rankBack'); await step(p, 1);
        } else {
          await p.click('#rankTabAll'); await sleep(p, 300); await step(p, 1);
          const all = await p.evaluate(() => ({ all: document.getElementById('rankTabAll')?.classList.contains('on'), sub: document.getElementById('rankSub')?.textContent }));
          if (!all.all || !gets.some((u) => /mode=eq\.haulerang_dist(&|$)/.test(u) && !u.includes('wave=')) || !/all players/.test(all.sub ?? '')) bad.push(`all tab ${JSON.stringify(all)}`);
          await p.click('#rankBack'); await step(p, 1);
          await p.click('#btnAgain'); await step(p, 2);
          const again = await p.evaluate(() => ({ offered: window.__hr.game.dailyOffered, btn: getComputedStyle(document.getElementById('dailyBtn')).display }));
          if (again.offered || again.btn !== 'none') bad.push(`again ${JSON.stringify(again)}`);
        }
      }
      out.push(bad.length ? `${vw}x${vh}: ${bad.join(',')}` : `${vw}x${vh} ok`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => x.endsWith(' ok')) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E35() { // E9: the PB flag says "BEST n m" and the next distance marker stands in the field (relics show themselves); seen in flight
    const out = [], errs = [];
    for (const [save, want] of [[{ relics: [], bestM: 40 }, { best: 'BEST 40 m', m: 95, text: null }], [{ relics: ['kite'], bestM: 120 }, { best: 'BEST 120 m', m: 150, text: '+60 coins' }]]) {
      const p = await open({ init: adSave(save) });
      await hookReady(p); await step(p, 3);
      const w = await p.evaluate(() => window.__hr.game.world);
      const ok = w.best === want.best && (want.text === null ? w.goal === null : w.goal?.m === want.m && w.goal?.text === want.text);
      // fly past the goal and catch a frame with the pole on screen
      await holdSpace(p, 36);
      let shot = false;
      for (let i = 0; i < 900 && !shot; i += 6) {
        await step(p, 6);
        const x = await p.evaluate(() => window.__hr.game.x);
        if (x === null) break;
        if (x / 10 >= want.m - 25) { await snap(p, `e9_world_goal_${want.m}m_1280x720.png`); shot = true; }
      }
      out.push(ok && shot ? `${want.m} ok` : `${want.m}: ${JSON.stringify({ w, shot })}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => x.endsWith(' ok')) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E36b() { // (was a second "E36", silently replaced by the rank-card case below) E1: the throw leaves at ~45°, the camera rides up and down (zooming out high), the apex swing and the dive home stay on screen
    const p = await open({ init: adSave({ relics: ['kite'], bestM: 150 }) });
    await hookReady(p); await step(p, 2);
    await holdSpace(p, 34);
    const samples = [], shots = {};
    let x0 = null, y0 = null, climb = null, prevPhase = null;
    for (let i = 0; i < 1600; i += 3) {
      await step(p, 3);
      const s = await p.evaluate(() => ({ st: window.__hr.game.state, ph: window.__hr.game.phase, x: window.__hr.game.x, y: window.__hr.game.y, cam: window.__hr.render.cam }));
      if (s.st !== 'FLIGHT' || s.x === null) break;
      samples.push(s);
      if (x0 === null) { x0 = s.x; y0 = s.cam.ay; }
      if (climb === null && s.x - x0 > 250) climb = { dx: s.x - x0, dy: s.cam.ay - y0 };   // drawn world px: the camera's own climb does not count
      if (!shots.out && s.x > 900) { shots.out = 1; await snap(p, `e1_climb_1280x720.png`); }
      if (!shots.apex && prevPhase === 'OUT' && s.ph === 'RETURN') { shots.apex = 1; await step(p, 4); await snap(p, `e1_apex_1280x720.png`); }
      if (!shots.dive && s.ph === 'RETURN' && s.x < 700) { shots.dive = 1; await snap(p, `e1_dive_1280x720.png`); }
      prevPhase = s.ph;
    }
    const camYs = samples.map((s) => s.cam.y), zs = samples.map((s) => s.cam.z);
    const off = samples.filter((s) => s.cam.by < -40 || s.cam.by > 760 || s.cam.bx < -40 || s.cam.bx > 1320).length;
    const travel = Math.max(...camYs) - Math.min(...camYs);
    const angle = climb ? Math.atan2(climb.dy, climb.dx) * 180 / Math.PI : 0;
    const errs = p.errs; await p.ctx.close();
    const ok = samples.length > 20 && angle >= 35 && angle <= 60 && travel >= 300 && Math.min(...zs) < 0.8 && off === 0 && shots.out && shots.apex && shots.dive && errs.length === 0;
    return [ok, `samples=${samples.length} launch=${angle.toFixed(1)}° camTravel=${travel.toFixed(0)} px zoomMin=${Math.min(...zs).toFixed(2)} offscreen=${off} shots=${Object.keys(shots).join(',')} errors=${errs.join('|')}`];
  },
  async E37() { // E3: casual VFX pass — overload sweat + red edge, snag combo badge, PERFECT launch/catch bursts, particles stay ≤ 300; 3 sizes
    const out = [], errs = [];
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      await p.evaluate(() => window.__hr.render.stage({ m: 60, mass: 99, haul: ['melon', 'melon', 'gem'] }));
      await step(p, 4);
      const heavy = await p.evaluate(() => window.__hr.render.vfx);
      await snap(p, `e3_overload_${vw}x${vh}.png`);
      await p.evaluate(() => window.__hr.render.stage({ m: 60, mass: 0 }));
      await step(p, 2);
      await p.evaluate(() => { for (let i = 0; i < 5; i++) window.__hr.render.inject([{ type: 'snag', kind: 'apple', id: 900 + i, coins: 3 }]); });
      await step(p, 3);
      const combo = await p.evaluate(() => window.__hr.render.vfx);
      await snap(p, `e3_combo_${vw}x${vh}.png`);
      await p.evaluate(() => { window.__hr.render.inject([{ type: 'throw', perfect: true, p: 1, v0: 1000 }]); window.__hr.render.inject([{ type: 'caught', quality: 'perfect', clutch: false, ticksToHand: 0 }]); });
      await step(p, 4);
      await snap(p, `e3_perfect_${vw}x${vh}.png`);
      // a storm: everything at once never passes the particle cap
      let maxFx = 0;
      for (let k = 0; k < 4; k++) {
        await p.evaluate(() => { for (let i = 0; i < 12; i++) window.__hr.render.inject([{ type: 'snag', kind: 'gem', id: 950 + i, coins: 9 }]); window.__hr.render.inject([{ type: 'caught', quality: 'perfect', clutch: false, ticksToHand: 0 }, { type: 'throw', perfect: true, p: 1, v0: 1000 }]); });
        await step(p, 1); maxFx = Math.max(maxFx, await p.evaluate(() => window.__hr.render.particles));
      }
      const ok = heavy.overload === 1 && combo.combo >= 5 && /\d/.test(combo.callout ?? "") && maxFx > 100 && maxFx <= 300 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} overload=${heavy.overload.toFixed(2)} combo=${combo.combo} "${combo.callout}" maxFx=${maxFx}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E38() { // E8: the 100 m wall — a fast blade smashes it (rubble, "SMASH!"), a slow one bounces off and is told the speed it lacked; 3 sizes
    const out = [], errs = [];
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      const res = {};
      for (const [name, vx] of [['smash', 2600], ['block', 160]]) {
        await p.evaluate((v) => window.__hr.render.stage({ m: 97, vx: v }), vx);
        await snap(p, `e8_wall_before_${vw}x${vh}.png`);
        let seen = null;
        for (let i = 0; i < 120 && !seen; i++) {
          await step(p, 1);
          const v = await p.evaluate(() => ({ ...window.__hr.render.vfx, x: window.__hr.game.x }));
          if ((name === 'smash' ? /SMASH/ : /speed/).test(v.callout ?? '')) seen = v;
        }
        if (seen) { await step(p, 6); await snap(p, `e8_wall_${name}_${vw}x${vh}.png`); }
        res[name] = seen;
      }
      const ok = res.smash?.walls === 1 && /SMASH/.test(res.smash.callout) && res.block?.walls === 0 && /Need \+\d+% speed/.test(res.block.callout) && res.block.x <= 1000 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} ${JSON.stringify(res)}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E39() { // E10: a ground hit on a cushion/cart pad leaps back up with "BOING!" instead of ending the throw; 3 sizes
    const out = [], errs = [];
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      const pads = await p.evaluate(() => window.__hr.render.pads(1234));
      const pad = pads[0];
      let res = { pads: pads.length };
      if (pad) {
        await p.evaluate((x) => window.__hr.render.stage({ m: x / 10, vx: 6, returning: false, slam: true }), pad.x);
        let seen = null;
        for (let i = 0; i < 20 && !seen; i++) { await step(p, 1); const v = await p.evaluate(() => ({ ...window.__hr.render.vfx, state: window.__hr.game.state })); if (/BOING/.test(v.callout ?? '')) seen = v; }
        await step(p, 8);
        await snap(p, `e10_pad_${pad.kind}_${vw}x${vh}.png`);
        const after = await p.evaluate(() => window.__hr.game.state + ':' + (window.__hr.game.lastResult?.reason ?? '') + ':' + window.__hr.game.x);
        res = { ...res, kind: pad.kind, seen: !!seen, state: seen?.state, after };
      }
      const ok = res.seen && res.state === 'FLIGHT' && /^FLIGHT/.test(res.after) && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} ${JSON.stringify(res)}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E40() { // IMPROVEMENTS E19 (was E4's round cam): Pip's big comic cut-in — six moods live in flight, each with a short speech bubble that is gone within 0.8–1.2 s; never over the HUD or the round buttons, inside the canvas; E25: full size and opaque on the way home and with the catch window open too; 3 sizes (mobile ones with &device=mobile)
    const out = [], errs = [];
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 36); await step(p, 100); // a real flight (round buttons as in play), past the PERFECT-launch cheer (1.4 s)
      const calm = () => p.evaluate(() => window.__hr.render.stage({ m: 12, mass: 0.2, vx: 200 })); // light, slow, before the first loot (30 m): plain flying
      await calm(); await step(p, 14);
      const moods = {}, labels = {}, clashes = [];
      let outside = 0;
      const mood = async (name) => {
        const v = await p.evaluate(() => ({ vfx: window.__hr.render.vfx, boxes: window.__hr.render.hudBoxes, L: window.__hr.render.layout }));
        moods[name] = v.vfx.pip; labels[name] = v.vfx.pipLabel;
        const cam = v.boxes.find((b) => b.id === 'pipCam');
        if (!cam) clashes.push(`${name}:missing`);
        else {
          for (const b of v.boxes) if (b !== cam && hit(cam, b)) clashes.push(`${name}:${b.id}`);
          if (cam.x < v.L.x - 0.5 || cam.y < v.L.y - 0.5 || cam.x + cam.w > v.L.x + v.L.w + 0.5 || cam.y + cam.h > v.L.y + v.L.h + 0.5) outside++;
        }
        await snap(p, `e19_cutin_${name}_${vw}x${vh}.png`);
      };
      await mood('fly');
      await p.evaluate(() => { for (let i = 0; i < 2; i++) window.__hr.render.inject([{ type: 'snag', kind: 'apple', coins: 3, leg: 'out' }]); }); await step(p, 8); await mood('combo');
      await step(p, 66); const labelGone = await p.evaluate(() => window.__hr.render.vfx.pipLabel); // 1.1 s later
      await calm(); await p.evaluate(() => window.__hr.render.inject([{ type: 'gust', sign: 1, x: 500 }])); await step(p, 8); await mood('boost');
      await calm(); await p.evaluate(() => window.__hr.render.inject([{ type: 'throw', perfect: true, p: 1, v0: 1000, s0: 1 }])); await step(p, 8); await mood('cheer');
      await p.evaluate(() => window.__hr.render.stage({ m: 12, mass: 99, vx: 200 })); await step(p, 4); await mood('heavy');
      // E25: the way home keeps the cut-in full size and opaque, with the catch window open too, and still over no HUD box
      const homeClash = async (name) => {
        const boxes = await p.evaluate(() => window.__hr.render.hudBoxes), cam = boxes.find((b) => b.id === 'pipCam');
        if (!cam) clashes.push(`${name}:missing`); else for (const b of boxes) if (b !== cam && hit(cam, b)) clashes.push(`${name}:${b.id}`);
      };
      await p.evaluate(() => window.__hr.render.stage({ m: 260, mass: 0.2, returning: true })); await step(p, 20);
      const ret = await p.evaluate(() => ({ s: window.__hr.render.vfx.pipScale, a: window.__hr.render.vfx.pipAlpha }));
      await homeClash('return');
      await snap(p, `e19_cutin_return_${vw}x${vh}.png`);
      await p.evaluate(() => window.__hr.render.stage({ m: 4, mass: 0.2, returning: true, vx: -300 })); await step(p, 12);
      const near = await p.evaluate(() => ({ s: window.__hr.render.vfx.pipScale, a: window.__hr.render.vfx.pipAlpha, ttH: window.__hr.game.ticksToHand }));
      await homeClash('catch');
      await calm(); await step(p, 4);
      await p.evaluate(() => window.__hr.game.forceEnd('ground')); await step(p, 8); await mood('miss');
      const want = { fly: 'fly', combo: 'combo', boost: 'boost', cheer: 'cheer', heavy: 'heavy', miss: 'miss' };
      const lab = mob && vh > vw ? Object.values(labels).every((l) => l === null) : labels.combo === 'NICE!' && labels.miss === 'NOOO!' && labels.heavy === 'SO HEAVY!';
      const ok = JSON.stringify(moods) === JSON.stringify(want) && lab && labelGone === null && clashes.length === 0 && outside === 0
        && ret.s === 1 && ret.a === 1 && near.s === 1 && near.a === 1 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} moods=${JSON.stringify(moods)} labels=${JSON.stringify(labels)} gone=${labelGone === null} clash=${clashes.join(',')} out=${outside} ret=${ret.s.toFixed(2)}/${ret.a.toFixed(2)} catch=${near.s.toFixed(2)}/${near.a.toFixed(2)}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E41() { // E5: breaking into space — the sky turns to night with stars and the curved Earth, "SPACE!", gold stars hang there; the burning re-entry on the way home; 3 sizes
    const out = [], errs = [];
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      await p.evaluate(() => window.__hr.render.stage({ m: 420 }));
      let entry = null;
      for (let i = 0; i < 30 && !entry; i++) { await step(p, 1); const v = await p.evaluate(() => window.__hr.render.vfx); if (/SPACE/.test(v.callout ?? '')) entry = v; }
      await step(p, 20);
      const sky = await p.evaluate(() => window.__hr.render.vfx.space);
      await snap(p, `e5_space_${vw}x${vh}.png`);
      await p.evaluate(() => window.__hr.render.stage({ m: 460, returning: true }));
      let reentry = null;
      for (let i = 0; i < 400 && !reentry; i++) { await step(p, 1); const v = await p.evaluate(() => ({ ...window.__hr.render.vfx, state: window.__hr.game.state })); if (/Re-entry/.test(v.callout ?? '')) reentry = v; if (v.state !== 'FLIGHT') break; }
      if (reentry) { await step(p, 8); await snap(p, `e5_reentry_${vw}x${vh}.png`); }
      const ok = entry?.inSpace === true && entry?.pip === 'cheer' && sky > 0.3 && reentry && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} entry=${!!entry} pip=${entry?.pip} sky=${sky?.toFixed(2)} reentry=${!!reentry}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E42() { // E12: the haul lives in a pocket — icon × count chips and a weight bar top right (no overlap), items fly in, the pocket spills on a miss; 3 sizes
    const out = [], errs = [];
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 36); await step(p, 30); // a real flight: round buttons as in play
      await p.evaluate(() => window.__hr.render.stage({ m: 12, vx: 200, haul: ['apple', 'apple', 'apple', 'pear', 'melon', 'gem', 'star', 'comet'] }));
      await step(p, 3);
      await p.evaluate(() => window.__hr.render.inject([{ type: 'snag', kind: 'melon', coins: 8, leg: 'out' }]));
      await step(p, 12);
      const v = await p.evaluate(() => window.__hr.render.vfx);
      const boxes = await p.evaluate(() => window.__hr.render.hudBoxes);
      const pocket = boxes.find((b) => b.id === 'pocket');
      const clash = pocket ? boxes.filter((b) => b !== pocket && hit(pocket, b)).map((b) => b.id) : ['missing'];
      const inside = pocket && pocket.x >= 0 && pocket.y >= 0 && pocket.x + pocket.w <= vw && pocket.y + pocket.h <= vh;
      await snap(p, `e12_pocket_${vw}x${vh}.png`);
      await p.evaluate(() => window.__hr.game.forceEnd('ground')); await step(p, 10);
      await snap(p, `e12_spill_${vw}x${vh}.png`);
      const fx = await p.evaluate(() => window.__hr.render.particles);
      const ok = v.pocket && clash.length === 0 && inside && fx > 0 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} pocket=${v.pocket} clash=${clash.join(',')} box=${pocket ? [pocket.x, pocket.y, pocket.w, pocket.h].map(Math.round).join(',') : '-'} fx=${fx}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E43() { // E7: the active-item queue — bottom left, no HUD overlap; Space on the way out fires the front item; on the way home Space is still the catch and a tap on the slot fires it; 3 sizes
    const out = [], errs = [];
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 36); await step(p, 20);
      await p.evaluate(() => window.__hr.render.stage({ m: 40, vx: 900, haul: ['apple', 'pear'], queue: ['rocket', 'magnet', 'trisplit'] }));
      await step(p, 3);
      const v0 = await p.evaluate(() => window.__hr.render.vfx);
      const boxes = await p.evaluate(() => window.__hr.render.hudBoxes);
      const q = boxes.find((b) => b.id === 'itemQueue');
      const clash = q ? boxes.filter((b) => b !== q && hit(q, b)).map((b) => b.id) : ['missing'];
      const inside = q && q.x >= 0 && q.y >= 0 && q.x + q.w <= 1280 && q.y + q.h <= 720;
      await snap(p, `e7_queue_${vw}x${vh}.png`);
      // Space on the way out: the front fires, the rest move up
      await p.keyboard.down('Space'); await step(p, 1); await p.keyboard.up('Space'); await step(p, 4);
      const v1 = await p.evaluate(() => window.__hr.render.vfx);
      await snap(p, `e7_use_${vw}x${vh}.png`);
      // on the way home: Space never spends the item; a tap on the front slot does
      await p.evaluate(() => window.__hr.render.stage({ m: 30, returning: true, queue: ['feather', 'midas'] }));
      await step(p, 2);
      await p.keyboard.down('Space'); await step(p, 1); await p.keyboard.up('Space'); await step(p, 2);
      const v2 = await p.evaluate(() => window.__hr.render.vfx);
      let v3 = v2;
      if (v2.queue.length === 2) { // the press above may have caught/whiffed; restage for the tap
        await p.evaluate(() => window.__hr.render.stage({ m: 30, returning: true, queue: ['feather', 'midas'] })); await step(p, 2);
        const r = await p.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return { x: c.left + (92 / 1280) * c.width, y: c.top + ((720 - 104) / 720) * c.height }; });
        await p.mouse.click(r.x, r.y); await step(p, 3);
        v3 = await p.evaluate(() => window.__hr.render.vfx);
      }
      const ok = v0.queueShown && clash.length === 0 && inside && v1.queue.join() === 'magnet,trisplit' && v2.queue.join() === 'feather,midas' && v3.queue.join() === 'midas' && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} shown=${v0.queueShown} clash=${clash.join(',')} afterSpace=${v1.queue.join('+')} returnSpace=${v2.queue.join('+')} tap=${v3.queue.join('+')}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E44() { // E13: the power slot — one tap spins, three reels stop and the throw leaves within 0.4 s (24 ticks); 7 7 7 = fever callout + starting items in the E7 queue; reels clear of the HUD; 3 sizes
    const out = [], errs = [];
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await p.keyboard.down('Space'); await step(p, 1); await p.keyboard.up('Space');
      await p.evaluate(() => window.__hr.game.forceReels(['seven', 'seven', 'seven'])); // force the line (the seed picks it in play)
      await step(p, 9);
      const mid = await p.evaluate(() => ({ s: window.__hr.game.state, w: window.__hr.game.windTicks, box: window.__hr.render.slotBox }));
      await snap(p, `e13_spin_${vw}x${vh}.png`);
      let n = 10, s = mid.s;
      while (s === 'WINDUP' && n < 40) { await step(p, 1); n++; s = await p.evaluate(() => window.__hr.game.state); }
      await step(p, 4);
      const v = await p.evaluate(() => window.__hr.render.vfx);
      await snap(p, `e13_fever_${vw}x${vh}.png`);
      const ok = mid.s === 'WINDUP' && s === 'FLIGHT' && n <= 25 && /7 7 7|피버/.test(v.callout ?? '') && v.queue.join() === 'rocket,midas' && mid.box && mid.box.x >= 0 && mid.box.x + mid.box.w <= 1280 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? "ok" : "BAD"} mid=${mid.s}/${mid.w} s=${s} errs=${p.errs.length} launchTick=${n} callout="${v.callout}" queue=${v.queue.join('+')} box=${mid.box ? [mid.box.x, mid.box.y, mid.box.w].map(Math.round).join(',') : '-'}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E45() { // E11: the codex — no button on the first throws; from READY a 7 × 2 card grid (E17: 14 cards with the planet gem) (found in colour, the rest silhouettes, the mystery locked) that fits without scroll; old relics count as found; 3 sizes
    const out = [], errs = [];
    const save = (n, codex) => `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 50, throwsTotal: n, relics: ['kite'], codex, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] }))}); }`;
    { const p = await open({ init: save(1, []) }); await hookReady(p); await step(p, 2); await p.keyboard.down('Space'); await step(p, 1); await p.keyboard.up('Space'); for (let i = 0; i < 400 && (await G(p)).state !== 'READY'; i++) await step(p, 2);
      const vis = await p.evaluate(() => { const b = document.getElementById('codexBtn'); return !!b && getComputedStyle(b).display !== 'none'; });
      out.push(`first throws: button=${vis ? 'BAD' : 'ok'}`); errs.push(...p.errs); await p.ctx.close(); }
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: save(20, ['apple', 'star']), viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      const vis = await p.evaluate(() => { const b = document.getElementById('codexBtn'); return !!b && getComputedStyle(b).display !== 'none'; });
      await snap(p, `e11_ready_${vw}x${vh}.png`);
      await p.click('#codexBtn'); await step(p, 2);
      const v = await p.evaluate(() => {
        const pn = document.getElementById('codexPanel'); if (!pn) return null; const r = pn.getBoundingClientRect();
        return { cards: pn.querySelectorAll('.hr-cxcard').length, found: [...pn.querySelectorAll('.hr-cxcard.found')].map((e) => e.id.slice(6)), title: pn.querySelector('h2')?.textContent,
          inside: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, scroll: pn.scrollHeight > pn.clientHeight + 2, calls: window.__hr.sdk.calls.slice(-1) };
      });
      if (SAVE) await sleep(p, 450); await snap(p, `e11_codex_${vw}x${vh}.png`); // after the panel's fade-in
      await p.click('#btnCodexBack'); await step(p, 2);
      const back = await p.evaluate(() => !document.getElementById('codexPanel') && window.__hr.game.state === 'READY');
      const ok = vis && v && v.cards === 14 && v.found.join() === 'apple,star,kite' && v.inside && !v.scroll && v.calls[0] === 'gameplayStop' && back && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} btn=${vis} ${v ? `cards=${v.cards} found=${v.found.join('+')} title="${v.title}" inside=${v.inside} scroll=${v.scroll} call=${v.calls[0]}` : 'no panel'} back=${back}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => /ok/.test(x) && !/BAD/.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E47() { // E7 ①⑤: the Launch Pad from the Workshop — 7 cards (E24: six items + Swap) fit without scroll; buy = equip, one at a time, saved at once; the next throw rides out with it; Swap unlocked → S and a tap on the next slot trade front and next; 3 sizes
    const out = [], errs = [];
    const save = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 4000, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] }))}); }`;
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
      const p = await open({ init: save, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await p.click('#workshopBtn'); await step(p, 2);
      await p.click('#btnPad'); await step(p, 2);
      const geo = () => p.evaluate(() => {
        const pn = document.getElementById('launchPad'); if (!pn) return null; const r = pn.getBoundingClientRect();
        const cards = [...pn.querySelectorAll('.hr-bcard')], btns = [...pn.querySelectorAll('.hr-buy')].map((b) => b.getBoundingClientRect());
        return { cards: cards.length, inside: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, scroll: pn.scrollHeight > pn.clientHeight + 2,
          btnsIn: btns.every((b) => b.width > 0 && b.bottom <= r.bottom + 1), on: cards.filter((c) => c.classList.contains('on')).map((c) => c.id.slice(4)) };
      });
      const g0 = await geo();
      await p.click('#item_magnet'); await step(p, 1);
      await p.click('#buySwap'); await step(p, 1);
      await p.click('#item_feather'); await step(p, 1);
      const g1 = await geo();
      if (SAVE) await sleep(p, 450); await snap(p, `e7_pad_${vw}x${vh}.png`);
      const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('haulerang_save_v1')).items);
      await p.click('#btnPadBack'); await step(p, 1); await p.click('#btnBack'); await step(p, 2);
      // the next throw rides out with the equipped item at the front; restage a full queue with Swap on
      await holdSpace(p, 36); await step(p, 3);
      const first = await p.evaluate(() => window.__hr.render.vfx.queue);
      await step(p, 15);
      await p.evaluate(() => window.__hr.render.stage({ m: 40, vx: 900, queue: ['feather', 'rocket', 'midas'], canSwap: true }));
      await step(p, 3);
      await snap(p, `e7_swap_${vw}x${vh}.png`);
      await p.keyboard.down('KeyS'); await step(p, 1); await p.keyboard.up('KeyS'); await step(p, 2);
      const afterKey = await p.evaluate(() => window.__hr.render.vfx.queue);
      const r = await p.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return { x: c.left + ((92 + 54 + 22 + 30) / 1280) * c.width, y: c.top + ((720 - 104 + 54 - 30) / 720) * c.height }; });
      await p.mouse.click(r.x, r.y); await step(p, 3);
      const afterTap = await p.evaluate(() => ({ q: window.__hr.render.vfx.queue, state: window.__hr.game.state }));
      const ok = g0 && g0.cards === 7 && g0.inside && !g0.scroll && g0.btnsIn && g1 && g1.on.join() === 'feather,swap' && saved.owned.join() === 'magnet,feather' && saved.equipped === 'feather' && saved.swap === true
        && first[0] === 'feather' && afterKey.join() === 'rocket,feather,midas' && afterTap.q.join() === 'feather,rocket,midas' && afterTap.state === 'FLIGHT' && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} ${g0 ? `cards=${g0.cards} inside=${g0.inside} scroll=${g0.scroll} btns=${g0.btnsIn}` : 'no panel'} on=${g1?.on.join('+')} saved=${JSON.stringify(saved)} first=${first.join('+')} key=${afterKey.join('+')} tap=${afterTap.q.join('+')}/${afterTap.state}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E48() { // IMPROVEMENTS E14: stronger items — Space fires the rocket and its burn runs on (flame, gauge); duration rings round the queue slot (one per running effect), no HUD overlap, on screen; 3 sizes
    const out = [], errs = [];
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 36); await step(p, 20);
      await p.evaluate(() => window.__hr.render.stage({ m: 40, vx: 900, queue: ['rocket', 'magnet'] }));
      await step(p, 2);
      await p.keyboard.down('Space'); await step(p, 1); await p.keyboard.up('Space'); await step(p, 40);
      const burn = await p.evaluate(() => window.__hr.render.vfx);
      await snap(p, `e14_burn_${vw}x${vh}.png`);
      await p.evaluate(() => window.__hr.render.stage({ m: 40, vx: 900, queue: ['autoreel', 'feather'], buffs: { magnetTicks: 300, trisplitTicks: 300, midasTicks: 120 } })); // E24: clones + shield
      await step(p, 3);
      const v = await p.evaluate(() => window.__hr.render.vfx);
      const boxes = await p.evaluate(() => window.__hr.render.hudBoxes);
      const q = boxes.find((b) => b.id === 'itemQueue');
      const clash = q ? boxes.filter((b) => b !== q && hit(q, b)).map((b) => b.id) : ['missing'];
      const inside = q && q.x >= 0 && q.y >= 0 && q.x + q.w <= 1280 && q.y + q.h <= 720;
      await snap(p, `e14_gauges_${vw}x${vh}.png`);
      const ok = burn.rocketTicks > 0 && burn.buffs >= 1 && burn.queue.join() === 'magnet' && v.buffs === 3 && clash.length === 0 && inside && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} burnTicks=${burn.rocketTicks} burnGauges=${burn.buffs} queue=${burn.queue.join('+')} gauges=${v.buffs} clash=${clash.join(',')} inside=${inside}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E49() { // IMPROVEMENTS E15: fruit in lines/arcs — a real throw sweeps a cluster as one combo (≥ 5 in a row), the haul is bigger than before, active objects stay ≤ 120; 2 sizes
    const out = [], errs = [];
    const save = JSON.stringify({ v: 1, coins: 0, throwsTotal: 20, upgrades: { arm: 8, twist: 7, aerofoil: 6, grip: 6, snag: 4, counterweight: 6 }, relics: ['kite'], daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch', 'holdToStretch'] });
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true]]) {
      const p = await open({ init: `localStorage.setItem('haulerang_save_v1', ${JSON.stringify(save)});`, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 36);
      let best = { combo: 0, haul: 0, maxActive: 0 }, shot = false;
      for (let i = 0; i < 300; i++) {
        await step(p, 2);
        const v = await p.evaluate(() => ({ ...window.__hr.render.vfx, state: window.__hr.game.state }));
        if (v.state !== 'FLIGHT') break;
        best = { combo: Math.max(best.combo, v.combo), haul: Math.max(best.haul, v.haul), maxActive: Math.max(best.maxActive, v.maxActive) };
        if (!shot && v.combo >= 5) { shot = true; await snap(p, `e15_cluster_${vw}x${vh}.png`); }
      }
      const ok = best.combo >= 5 && shot && best.haul >= 10 && best.maxActive > 0 && best.maxActive <= 120 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} combo=${best.combo} haul=${best.haul} maxActive=${best.maxActive}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E50() { // IMPROVEMENTS E16: a bigger blade — never under 40 px even fully zoomed out (was 24), the glove blade in proportion; 2 sizes
    const out = [], errs = [];
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await snap(p, `e16_glove_${vw}x${vh}.png`);
      await holdSpace(p, 36); await step(p, 20);
      await p.evaluate(() => window.__hr.render.stage({ m: 260, vx: 900 })); await step(p, 3);
      const far = await p.evaluate(() => window.__hr.render.vfx.bladeR);
      await snap(p, `e16_blade_${vw}x${vh}.png`);
      const ok = far >= 40 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} far=${far.toFixed(1)}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E51() { // IMPROVEMENTS E17: nine altitude tiers — each tier's sky + landmark (staged at its height), the tier toast (NEW HEIGHT on a record), the summary after it fits; 2 sizes
    const MS = [20, 40, 300, 300, 300, 300, 300, 300, 300], ALTS = [140, 700, 1200, 1900, 2750, 3750, 5000, 6600, 8200], NAMES = ['ground', 'clouds', 'strato', 'satellite', 'moon', 'mars', 'jupiter', 'sun', 'galaxy'];
    const out = [], errs = [];
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true]]) {
      const p = await open({ init: () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, bestTier: 5, bestM: 420, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); } }, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await snap(p, `e17_ready_best_${vw}x${vh}.png`);
      await holdSpace(p, 30); await step(p, 20);
      const pos = [];
      for (let k = 0; k < 9; k++) {
        await p.evaluate(([m, a]) => window.__hr.render.stage({ m, mass: 0.2, alt: a }), [MS[k], ALTS[k]]); await step(p, 4);
        pos.push(await p.evaluate(() => window.__hr.render.vfx.tierPos));
        await snap(p, `e17_tier${k + 1}_${NAMES[k]}_${vw}x${vh}.png`);
      }
      const tiersOk = pos.every((v, k) => k === 0 ? v < 1 : Math.floor(v) === k || Math.abs(v - k) < 0.35);
      await p.evaluate(() => window.__hr.render.stage({ m: 300, mass: 0.2, alt: 2750 })); await step(p, 2);
      await p.evaluate(() => window.__hr.render.inject([{ type: 'tier', tier: 7 }])); await step(p, 8);
      const toast = await p.evaluate(() => ({ t: window.__hr.render.vfx.tierToast, pip: window.__hr.render.vfx.pip, boxes: window.__hr.render.hudBoxes }));
      await snap(p, `e17_toast_${vw}x${vh}.png`);
      const tb = toast.boxes.find((b) => b.id === 'tier'), clash = tb ? toast.boxes.filter((b) => b.id !== 'tier' && b.x < tb.x + tb.w && tb.x < b.x + b.w && b.y < tb.y + tb.h && tb.y < b.y + b.h).map((b) => b.id) : ['none'];
      await step(p, 160);
      const gone = await p.evaluate(() => window.__hr.render.vfx.tierToast);
      // a real throw ending in a miss: its Run Summary fits (the tier is told by the in-flight toast only)
      await p.evaluate(() => window.__hr.game.forceEnd('ground')); await step(p, 90);
      const sum = await p.evaluate(() => { const pn = document.getElementById('summary'); return { state: window.__hr.game.state, scroll: pn ? pn.scrollHeight - pn.clientHeight : -1 }; });
      await snap(p, `e17_summary_${vw}x${vh}.png`);
      const ok = tiersOk && /7\/9|8\/9/.test(toast.t ?? '') && toast.pip === 'cheer' && clash.length === 0 && gone === null && sum.state === 'RUN_SUMMARY' && sum.scroll <= 1 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} pos=${pos.map((v) => v.toFixed(2)).join(',')} toast=${toast.t} pip=${toast.pip} clash=${clash.join('+')} gone=${gone === null} sum=${sum.state} scroll=${sum.scroll}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E52() { // IMPROVEMENTS E21: the way home is drawn as y = 2^x — a real throw turns, drops steeply and flattens into the glove: drawn height only falls, concave up, never down by the ground, on screen, caught; 3 sizes + the traced curve (e21 screenshot)
    const out = [], errs = [];
    const save = JSON.stringify({ v: 1, coins: 0, throwsTotal: 20, upgrades: { arm: 8, twist: 7, aerofoil: 6, grip: 6, snag: 4, counterweight: 6 }, relics: ['kite'], daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch', 'holdToStretch'] });
    for (const [vw, vh, mob] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
      const p = await open({ init: `localStorage.setItem('haulerang_save_v1', ${JSON.stringify(save)});`, viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mob ? '&device=mobile' : '') });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 36);
      let g = await G(p), n = 0, shot = false, offscreen = 0, caughtTry = false, rise = 0, bottom = Infinity, prev = null, turnX = null;
      const out21 = [], ret21 = [];
      while (g.state === 'FLIGHT' && n++ < 1500) {
        const c = await p.evaluate(() => window.__hr.render.cam);
        if (g.phase === 'OUT' && c.ay !== null) out21.push([g.x, c.ay]);
        if (g.phase === 'RETURN' && c.ay !== null && g.x >= 0) {
          ret21.push([g.x, c.ay]);
          turnX ??= g.x;
          // the apex itself is left out: a spent updraft may still lift a little there, and with next to no forward speed
          // a slope means nothing
          if (prev && g.x < 0.98 * turnX) rise = Math.max(rise, c.ay - prev[1]);
          prev = [g.x, c.ay];
          bottom = Math.min(bottom, c.ay);
          if (c.by !== null && (c.by < -40 || c.by > 760)) offscreen++;
          if (!shot && g.x <= 1500) { await snap(p, `e21_return_game_${vw}x${vh}.png`); shot = true; }
          if (!caughtTry && g.ttH !== null && g.ttH <= 4) { caughtTry = true; await p.keyboard.press('Space'); }
        }
        await step(p, 2); g = await G(p);
      }
      const v = await p.evaluate(() => ({ r: window.__hr.game.lastResult }));
      // the drawn height at each share of the way still to fly, and the four chords between them (flatter each time)
      const at = (u) => ret21.reduce((b, q) => (Math.abs(q[0] - u * turnX) < Math.abs(b[0] - u * turnX) ? q : b))[1];
      const hs = [1, 0.75, 0.5, 0.25, 0].map(at), chords = hs.slice(1).map((h, i) => (hs[i] - h) / (turnX / 4));
      const convex = chords.every((c, i) => i === 0 || c < chords[i - 1]) && chords[0] > 3 * chords[3];
      if (vw === 1280) { // the whole flight traced over the game frame: the measured path, one world scale on both axes
        await p.evaluate(({ up, down }) => {
          const all = up.concat(down), maxX = Math.max(...all.map((q) => q[0])), maxY = Math.max(...all.map((q) => q[1]));
          const k = Math.min(1100 / maxX, 480 / maxY), X = (x) => 90 + x * k, Y = (y) => 620 - y * k;
          const line = (pts, col, w, dash) => `<polyline fill="none" stroke="${col}" stroke-width="${w}" stroke-dasharray="${dash}" points="${pts.map((q) => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(' ')}"/>`;
          const d = document.createElement('div'); d.id = 'e21trace';
          d.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;pointer-events:none';
          d.innerHTML = `<svg width="1280" height="720"><rect x="40" y="60" width="1200" height="600" rx="16" fill="rgba(12,20,40,0.88)"/><line x1="90" y1="620" x2="1210" y2="620" stroke="#8a93a8" stroke-width="2"/>${line(up, '#9aa4bd', 3, '8 8')}${line(down, '#ff3b30', 6, '')}<g fill="#fff" font-family="sans-serif" font-size="20"><text x="70" y="96">E21 measured drawn path (world scale 1:1)</text><text x="70" y="124" fill="#9aa4bd">dashed: out · red: return home (hand on the left)</text></g></svg>`;
          document.body.appendChild(d);
        }, { up: out21, down: ret21 });
        await snap(p, `e21_return_exp_1280x720.png`);
        await p.evaluate(() => document.getElementById('e21trace').remove());
      }
      const ok = rise <= 2 && convex && bottom >= 90 && shot && offscreen === 0 && v.r && v.r.endReason === 'caught' && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} rise=${rise.toFixed(0)} h=${hs.map((h) => h.toFixed(0)).join('/')} chords=${chords.map((c) => c.toFixed(2)).join('>')} bottom=${bottom.toFixed(0)} off=${offscreen} end=${v.r?.endReason}/${v.r?.quality ?? ''}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E53() { // IMPROVEMENTS B2: the rescue — chip on READY once there is a streak (no overlap), a real missed throw opens the summary with the rescue ad, watched it keeps the streak; the next miss offers none; 3 sizes
    const bad = [], seen = [];
    for (const [w, h, mob, locale] of [[1280, 720, false, 'en-US'], [844, 390, true, 'ko-KR'], [390, 844, true, 'en-US']]) {
      const tag = `${w}x${h}`;
      const p = await open({ viewport: { width: w, height: h }, locale, query: DEFAULT_QUERY + (mob ? '&device=mobile' : ''), init: seasonedSave });
      await bootReady(p); await step(p, 2);
      const chip = () => p.evaluate(() => {
        const b = window.__hr.render.hudBoxes.find((x) => x.id === 'freeSave'); if (!b) return null;
        const dom = Array.from(document.querySelectorAll('#ui button')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < b.x + b.w && b.x < r.right && r.top < b.y + b.h && b.y < r.bottom; }).map((e) => e.id);
        const k = document.getElementById('stage').getBoundingClientRect().height / 720;
        return { dom, top: Math.round((b.y - document.getElementById('stage').getBoundingClientRect().top) / k), h: Math.round(b.h / k) };
      });
      if ((await chip()) !== null) bad.push(`${tag} chip with no streak`);
      await throwAnd(p, 'catch'); await step(p, 40);
      const coins = await p.evaluate(() => window.__hr.game.coins);
      const ready = await chip();
      if (!ready || ready.dom.length || ready.h > 34 || ready.top < 28 || ready.top + ready.h > 70) bad.push(`${tag} chip ${JSON.stringify(ready)}`);
      bad.push(...await hudCheck(p, `${tag} READY`, w, h)); await snap(p, `b2_ready_${tag}.png`);
      const miss = async () => {
        await holdSpace(p, 36);
        let n = 0; while ((await G(p)).state === 'FLIGHT' && n++ < 1500) await step(p, 2);
        await step(p, 70);
        return p.evaluate(() => ({ state: window.__hr.game.state, streak: window.__hr.game.streak, rescue: !!document.getElementById('btnRescue'), cause: document.getElementById('sumCause')?.textContent, coins: window.__hr.game.coins }));
      };
      const first = await miss();
      await snap(p, `b2_offer_${tag}.png`);
      await p.click('#btnRescue'); await sleep(p, 700); await step(p, 2);
      const after = await p.evaluate(() => ({ state: window.__hr.game.state, streak: window.__hr.game.streak, summary: !!document.getElementById('summary'), rescued: window.__hr.game.save.rescued, toast: document.getElementById('toast')?.textContent ?? '' }));
      bad.push(...await hudCheck(p, `${tag} SAVED`, w, h)); await snap(p, `b2_saved_${tag}.png`);
      const gone = (await chip()) === null;
      const second = await miss();
      const ok = first.state === 'RUN_SUMMARY' && first.rescue && first.streak === 0 && !!first.cause && first.coins === coins && after.state === 'READY' && after.streak === 1 && after.rescued && !after.summary
        && /Streak of 1|1연속/.test(after.toast) && gone && second.state === 'RUN_SUMMARY' && !second.rescue && p.errs.length === 0;
      if (!ok) bad.push(`${tag} ${JSON.stringify({ coins, first, after, gone, second, errs: p.errs })}`);
      seen.push(`${tag} "${after.toast}"`);
      await p.ctx.close();
    }
    return [bad.length === 0, `${seen.join('; ')} problems=${JSON.stringify(bad)}`];
  },
  async E54() { // offlineProgress: back after 13 h → the Daily Basket first, then a small claim pill on READY (no overlap, one tap, once); a throw hides it; 3 sizes
    const bad = [], seen = [];
    for (const [w, h, mob, locale] of [[1280, 720, false, 'en-US'], [844, 390, true, 'ko-KR'], [390, 844, true, 'en-US']]) {
      const tag = `${w}x${h}`;
      const init = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 50, throwsTotal: 20, bestM: 300, lastVisitMs: Date.now() - 13 * 3600000, daily: { lastBasketDay: '2026-12-11', loginStreak: 1, lastSeenDay: '2026-12-11' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); }`;
      const p = await open({ viewport: { width: w, height: h }, locale, query: DEFAULT_QUERY + (mob ? '&device=mobile' : ''), init });
      await hookReady(p); await step(p, 2);
      const pill = () => p.evaluate(() => {
        const e = document.getElementById('offlineBtn'), r = e.getBoundingClientRect();
        if (!r.width || getComputedStyle(e).visibility === 'hidden') return null;
        const hit = (b) => b.x < r.right - 0.5 && r.left < b.x + b.w - 0.5 && b.y < r.bottom - 0.5 && r.top < b.y + b.h - 0.5;
        const hud = window.__hr.render.hudBoxes.filter(hit).map((b) => b.id);
        const dom = Array.from(document.querySelectorAll('#ui button')).filter((o) => { const q = o.getBoundingClientRect(); return o !== e && q.width > 0 && hit({ x: q.left, y: q.top, w: q.width, h: q.height }); }).map((o) => o.id);
        return { text: e.textContent, over: [...hud, ...dom], out: r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight };
      });
      const underBasket = await pill();
      await p.click('#basketClaim'); await step(p, 2);
      const ready = await pill();
      await snap(p, `offline_${tag}.png`);
      const coins = await p.evaluate(() => window.__hr.game.coins);
      if (ready) { await p.click('#offlineBtn'); await step(p, 2); }
      const after = await p.evaluate(() => ({ coins: window.__hr.game.coins, state: window.__hr.game.state, toast: document.getElementById('toast')?.textContent ?? '' }));
      const gone = (await pill()) === null;
      // the forecast lives on the wind badge: it is there once the coins are taken, and opens with the marks
      if (!(await p.evaluate(() => window.__hr.render.hudBoxes.some((b) => b.id === 'footer')))) bad.push(`${tag} no wind badge after the claim`);
      await p.click('#windBadge'); await step(p, 2);
      const marks = await p.evaluate(() => ({ want: window.__hr.render.forecast.marks.map((m) => `${Math.round(m.x / 10)} m`), got: [...document.querySelectorAll('#windPopover .hr-wmark')].map((e) => e.textContent) }));
      if (!marks.want.length || JSON.stringify(marks.want) !== JSON.stringify(marks.got)) bad.push(`${tag} popover marks ${JSON.stringify(marks)}`);
      await p.click('#windBadge'); await step(p, 1);
      await p.reload(); await hookReady(p); await step(p, 2);
      const again = { pill: await pill(), coins: await p.evaluate(() => window.__hr.game.coins) };
      const ok = underBasket === null && ready && ready.over.length === 0 && !ready.out && after.coins === coins + 22 && after.state === 'READY' && gone
        && /22/.test(ready.text) && again.pill === null && again.coins === after.coins && p.errs.length === 0;
      if (!ok) bad.push(`${tag} ${JSON.stringify({ underBasket, ready, coins, after, gone, again, errs: p.errs })}`);
      seen.push(`${tag} "${ready?.text}"`);
      await p.ctx.close();
    }
    // a throw hides the pill and keeps the coins for the next READY
    const q = await open({ init: `localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 50, throwsTotal: 20, lastVisitMs: Date.now() - 2 * 3600000, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } }));` });
    await hookReady(q); await step(q, 2);
    const shown = await q.isVisible('#offlineBtn');
    await holdSpace(q, 30); await step(q, 2);
    const flying = await q.isVisible('#offlineBtn');
    if (!shown || flying) bad.push(`throw: shown=${shown} flying=${flying}`);
    await q.ctx.close();
    return [bad.length === 0, `${seen.join('; ')} problems=${JSON.stringify(bad)}`];
  },
  async E55() { // IMPROVEMENTS B3 + E27: session milestones — a countdown chip on READY, 2/5/8/10/12 min each pay once, told on READY or in the summary title; a reload starts over; 0 overlap at 3 sizes
    const bad = [], seen = [];
    for (const [w, h, mob, locale] of [[1280, 720, false, 'en-US'], [844, 390, true, 'ko-KR'], [390, 844, true, 'ko-KR']]) {
      const tag = `${w}x${h}`;
      // the offline pill waits too: the fullest READY screen
      const init = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, lastVisitMs: Date.now() - 13 * 3600000, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); }`;
      const p = await open({ viewport: { width: w, height: h }, locale, query: DEFAULT_QUERY + (mob ? '&device=mobile' : ''), init });
      await hookReady(p); await step(p, 2);
      const look = () => p.evaluate(() => {
        const c = window.__hr.render.sessionChip;
        return { text: c?.text ?? null, done: c?.done ?? null, box: window.__hr.render.hudBoxes.some((x) => x.id === 'session'), coins: window.__hr.game.coins };
      });
      // the line is not on the READY screen any more: it is read in the Orders panel
      const ready = async (label, shotName) => {
        const v = await look(); bad.push(...await hudCheck(p, `${tag} ${label}`, w, h));
        const panel = await goalsPanel(p, shotName);
        if (v.box || !panel || panel.session !== panel.chip?.text || panel.paid !== panel.chip?.done || panelFaults(panel).length) bad.push(`${tag} ${label} line ${JSON.stringify({ v, panel, faults: panelFaults(panel) })}`);
        return v;
      };
      const first = await ready('countdown', `session_next_${tag}.png`);
      await p.evaluate(() => window.__hr.ads.age(121)); await step(p, 2);
      const two = await look();
      await p.evaluate(() => window.__hr.ads.age(180)); await step(p, 2);
      const five = await ready('5 min', `session_paid_${tag}.png`);
      // the countdown keeps running while the panel stays open
      await p.click('#ordersBtn'); await step(p, 1);
      await p.evaluate(() => window.__hr.ads.age(1)); await step(p, 1);
      const open5 = await p.evaluate(() => document.getElementById('sessionLine')?.textContent);
      await sleep(p, 6300); await step(p, 2);
      const ticked = await p.evaluate(() => ({ line: document.getElementById('sessionLine')?.textContent, chip: window.__hr.render.sessionChip?.text }));
      if (!open5 || ticked.line === open5 || ticked.line !== ticked.chip) bad.push(`${tag} open panel not refreshed ${JSON.stringify({ open5, ticked })}`);
      await p.click('#btnOrdersBack'); await step(p, 1);
      await step(p, 30);
      const still = await look();
      // the 8- and 10-minute marks pass in flight: paid when the summary opens, told in a toast at the top
      await holdSpace(p, 36);
      await p.evaluate(() => { window.__hr.ads.age(300); window.__hr.game.forceEnd('stall'); });
      // (12 minutes is still ahead: it is paid on the READY that follows)
      for (let i = 0; i < 100 && (await p.evaluate(() => window.__hr.game.state)) !== 'RUN_SUMMARY'; i++) await step(p, 4);
      const sum = await p.evaluate(() => {
        const n = document.getElementById('toast');
        if (!n) return { text: null };
        const r = n.getBoundingClientRect();
        const hit = [...document.querySelectorAll('#summary button')].filter((e) => { const b = e.getBoundingClientRect(); return r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom; }).length;
        return { text: n.textContent, out: hit > 0 || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight, coins: window.__hr.game.coins };
      });
      await sleep(p, 250);
      await snap(p, `session_summary_${tag}.png`);
      await p.click('#btnAgain'); await step(p, 2);
      await p.evaluate(() => window.__hr.ads.age(121)); await step(p, 2);
      await sleep(p, 6200); await step(p, 2);
      const done = await ready('done');
      await p.evaluate(() => window.__hr.ads.age(3600)); await step(p, 2);
      const later = await look();
      await p.reload(); await hookReady(p); await step(p, 2);
      const again = await look();
      const ko = locale === 'ko-KR';
      const ok = first.coins === 120 && (ko ? /^2분 보상까지 [12]:\d\d \(\+5\)$/ : /^2-min bonus in [12]:\d\d \(\+5\)$/).test(first.text ?? '') && first.done === false
        && two.coins === 125 && two.text === (ko ? '2분 보상 +5코인' : '2-min bonus +5')
        && five.coins === 130 && five.done && (ko ? '5분 보상 +5코인' : '5-min bonus +5') === five.text && still.coins === 130
        && sum.coins === 140 && (ko ? /^10분 보상 \+10코인/ : /^10-min bonus \+10/).test(sum.text ?? '') && !sum.out
        && done.done && done.coins === 145 && done.text === (ko ? '이번 접속 보상 완료' : 'Session bonuses done') && later.coins === 145
        && (ko ? /^2분 보상까지 / : /^2-min bonus in /).test(again.text ?? '') && again.coins === 145 && p.errs.length === 0;
      if (!ok) bad.push(`${tag} ${JSON.stringify({ first, two, five, still, sum, done, later, again, errs: p.errs })}`);
      seen.push(`${tag} "${first.text}" "${five.text}" "${sum.text}" "${done.text}" coins ${sum.coins}`);
      await p.ctx.close();
    }
    return [bad.length === 0, `${seen.join('; ')} problems=${JSON.stringify(bad)}`];
  },
  async E56() { // the summary closes by its buttons only: a click or tap elsewhere does nothing, Space only after 1200 ms; 4 sizes
    const bad = [], seen = [];
    for (const [w, h, mob, locale] of [[1280, 720, false, 'en-US'], [800, 450, false, 'ko-KR'], [844, 390, true, 'ko-KR'], [390, 844, true, 'ko-KR']]) {
      const tag = `${w}x${h}`;
      const p = await open({ viewport: { width: w, height: h }, locale, query: DEFAULT_QUERY + (mob ? '&device=mobile' : ''), init: seasonedSave });
      await hookReady(p); await step(p, 2);
      const state = () => p.evaluate(() => window.__hr.game.state);
      const toSummary = async () => {
        await holdSpace(p, 36); await p.evaluate(() => window.__hr.game.forceEnd('stall'));
        for (let i = 0; i < 100 && (await state()) !== 'RUN_SUMMARY'; i++) await step(p, 4);
      };
      await toSummary();
      // too soon: the press is ignored
      await p.keyboard.press('Space'); await step(p, 2);
      const early = await state();
      await sleep(p, 500);
      await p.keyboard.press('Space'); await step(p, 2);
      const soon = await state();
      await sleep(p, 900); // past 1200 ms
      if (mob) await p.touchscreen?.tap(4, Math.round(h / 2)).catch(() => undefined);
      await p.mouse.click(4, Math.round(h / 2)); await step(p, 2); // off the panel
      const off = await state();
      await p.click('#sumCause'); await step(p, 2); // the panel body
      const body = await state();
      await p.keyboard.press('Space'); await step(p, 2);
      const space = await state();
      for (let i = 0; i < 200 && (await state()) !== 'RUN_SUMMARY'; i++) { if ((await state()) === 'FLIGHT') await p.evaluate(() => window.__hr.game.forceEnd('stall')); await step(p, 4); }
      await p.click('#btnWorkshop'); await step(p, 2); // a button keeps its own press
      const ws = await state();
      const ok = early === 'RUN_SUMMARY' && soon === 'RUN_SUMMARY' && off === 'RUN_SUMMARY' && body === 'RUN_SUMMARY' && ['WINDUP', 'FLIGHT'].includes(space) && ws === 'WORKSHOP' && p.errs.length === 0;
      if (!ok) bad.push(`${tag} ${JSON.stringify({ early, soon, off, body, space, ws, errs: p.errs })}`);
      seen.push(`${tag} ${ok ? 'ok' : 'BAD'}`);
      await p.ctx.close();
    }
    return [bad.length === 0, `${seen.join('; ')} problems=${JSON.stringify(bad)}`];
  },
  async E46() { // E6 teaser (E17: beyond the galaxy tier): deep in space a turning black hole with a small NEXT? badge (render only) — none near the ground; 3 sizes
    const out = [], errs = [];
    for (const [vw, vh] of [[1280, 720], [844, 390], [390, 844]]) {
      const p = await open({ init: seasonedSave, viewport: { width: vw, height: vh } });
      await hookReady(p); await step(p, 2);
      await holdSpace(p, 30); await step(p, 20); // a real flight first (the READY bar goes away)
      await p.evaluate(() => window.__hr.render.stage({ m: 60, mass: 0.2 })); await step(p, 10);
      const low = await p.evaluate(() => window.__hr.render.vfx.blackHole);
      await p.evaluate(() => window.__hr.render.stage({ m: 900, mass: 0.2, alt: 9600 })); await step(p, 30); // E17: beyond the galaxy tier
      const deep = await p.evaluate(() => ({ bh: window.__hr.render.vfx.blackHole, space: window.__hr.render.vfx.space }));
      await snap(p, `e6_blackhole_${vw}x${vh}.png`);
      const ok = low === 0 && deep.bh > 0.5 && p.errs.length === 0;
      out.push(`${vw}x${vh} ${ok ? 'ok' : 'BAD'} low=${low} deep=${deep.bh.toFixed(2)} space=${deep.space.toFixed(2)}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok /.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E02b() { // (T11 part) closing the page mid-throw: the haul is never saved, the wallet is the value before the throw
    const p = await open({ init: () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); } } });
    await hookReady(p); await step(p, 2);
    const before = await p.evaluate(() => window.__hr.game.coins);
    await holdSpace(p, 36);
    let g = await G(p), n = 0; while (g.phase !== 'RETURN' && n++ < 400) { await step(p, 4); g = await G(p); }
    const midHaul = await p.evaluate(() => window.__hr.game.run);
    await step(p, 20);
    await p.reload(); await hookReady(p);
    const after = await p.evaluate(() => ({ coins: window.__hr.game.coins, state: window.__hr.game.state, streak: window.__hr.game.streak, save: window.__hr.save.data }));
    await p.ctx.close();
    const ok = before === 120 && after.coins === 120 && after.state === 'READY' && after.streak === 0 && !('haul' in after.save) && after.save.throwsTotal === 21 && p.errs.length === 0;
    return [ok, `wallet before=${before} after reload=${after.coins} state=${after.state} streak=${after.streak} throwsTotal=${after.save.throwsTotal} run mid-throw=${JSON.stringify(midHaul)} errors=${p.errs.join('|')}`];
  },
  async E22() { // (T11) Run Summary: cause line for passed / early tap / stall / too heavy; layout at 4 sizes; Workshop ends the run
    const seasoned = () => { localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 50, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, relics: [], hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); };
    const toSummary = async (p, mode) => {
      await holdSpace(p, 36);
      let g = await G(p), n = 0, tapped = false;
      while (g.state === 'FLIGHT' && n++ < 2000) {
        if (mode === 'early' && !tapped && g.phase === 'RETURN' && g.ttH !== null && g.ttH < 20) { tapped = true; await p.keyboard.press('Space'); }
        if ((mode === 'stall' || mode === 'heavy') && g.phase === 'OUT' && g.x > 300) await p.evaluate((m) => window.__hr.game.forceEnd(m === 'stall' ? 'stall' : 'ground', m === 'heavy' ? 140 : undefined), mode);
        await step(p, 2); g = await G(p);
      }
      await step(p, 70);
      return p.evaluate(() => ({ state: window.__hr.game.state, cause: document.getElementById('sumCause')?.textContent, summary: window.__hr.game.summary }));
    };
    const layout = (p) => p.evaluate(() => {
      const r = (id) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, fs: parseFloat(getComputedStyle(e).fontSize) }; };
      const panel = document.getElementById('summary');
      return { panel: r('summary'), again: r('btnAgain'), ws: r('btnWorkshop'), cause: r('sumCause'), scroll: panel ? panel.scrollHeight - panel.clientHeight : -1, vw: innerWidth, vh: innerHeight };
    });
    const out = []; const causes = {}; let heavySag = null; const errs = []; let wsCheck = null;
    for (const vp of [{ width: 1280, height: 720 }, { width: 821, height: 462 }, { width: 1920, height: 1080 }, { width: 800, height: 450 }]) {
      const p = await open({ viewport: vp, init: seasoned });
      await hookReady(p); await step(p, 2);
      const modes = vp.width === 1280 ? ['passed', 'early', 'stall', 'heavy'] : ['passed'];
      for (const m of modes) {
        const s = await toSummary(p, m);
        causes[m] = s.cause; if (m === 'heavy') heavySag = s.summary.cause.params.sag;
        if (m === 'passed') {
          const L = await layout(p);
          const inside = (b) => b && b.x >= 0 && b.y >= 0 && b.x + b.w <= L.vw + 0.5 && b.y + b.h <= L.vh + 0.5;
          const ok = s.state === 'RUN_SUMMARY' && inside(L.panel) && inside(L.again) && inside(L.ws) && L.again.w > L.ws.w
            && L.again.x + L.again.w <= L.ws.x && L.cause.fs >= 12 && L.again.fs >= 12 && L.scroll <= 1;
          out.push(`${vp.width}x${vp.height}:${ok ? 'ok' : 'BAD ' + JSON.stringify(L)}`);
          await snap(p, `summary_${vp.width}x${vp.height}.png`);
        }
        await p.click('#btnAgain'); await step(p, 2);
      }
      if (vp.width === 1280) {
        // a catch (tap on time), then the READY Workshop button ends the run; banked coins stay
        await holdSpace(p, 36);
        let g = await G(p), n = 0; while (g.state === 'FLIGHT' && n++ < 2000) { if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 1.5) await p.keyboard.press('Space'); await step(p, 1); g = await G(p); }
        const caught = g.state; await step(p, 60); // E3: a PERFECT catch adds a 0.4 s slow-mo (render 0.6×) before the summary
        await onFromCatch(p);
        const c0 = await p.evaluate(() => ({ coins: window.__hr.game.coins, streak: window.__hr.game.streak }));
        await p.click('#workshopBtn'); await step(p, 2);
        const inWs = await p.evaluate(() => ({ state: window.__hr.game.state, coins: window.__hr.game.coins, streak: window.__hr.game.streak, calls: window.__hr.sdk.calls.slice(-3) }));
        await snap(p, `workshop_from_ready_1280x720.png`);
        await p.click('#btnBack'); await step(p, 2);
        const back = await p.evaluate(() => ({ state: window.__hr.game.state, calls: window.__hr.sdk.calls.slice(-2) }));
        wsCheck = { caught, c0, inWs, back };
      }
      errs.push(...p.errs); await p.ctx.close();
    }
    const causeOk = /^No catch/.test(causes.passed) && /^Too early/.test(causes.early) && /^Out of spin/.test(causes.stall) && /^Too heavy/.test(causes.heavy) && heavySag === 140;
    const w = wsCheck;
    const wsOk = w && w.caught === 'CAUGHT' && w.c0.streak === 1 && w.inWs.state === 'WORKSHOP' && w.inWs.streak === 0 && w.inWs.coins === w.c0.coins
      && w.inWs.calls.includes('gameplayStop') && w.inWs.calls.includes('context:set') && w.back.state === 'READY' && w.back.calls.includes('gameplayStart');
    const ok = out.every((x) => x.endsWith(':ok')) && causeOk && wsOk && errs.length === 0;
    return [ok, `layout ${out.join(' ')} causes=${JSON.stringify(causes)} workshop=${JSON.stringify(w)} errors=${errs.join('|')}`];
  },
  async E17() { // (T12) Workshop: costs per BALANCE §6, buying deducts and persists immediately, models/tailwind, fits 800×450
    const seed = () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 1000, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, relics: ['kite', 'weathervane'], models: { owned: ['woodie', 'triWing'], equipped: 'woodie' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); } };
    const cost = (base, exp, geo, lv) => Math.round(base * Math.pow(lv + 1, exp) * Math.pow(geo, lv));
    const fit = (p) => p.evaluate(() => { const w = document.getElementById('workshop'); if (!w) return null; const r = w.getBoundingClientRect();
      const over = [...w.querySelectorAll('.hr-card, .hr-group, .hr-ws-head')].filter((c) => c.scrollHeight > c.clientHeight + 1 || c.getBoundingClientRect().bottom > r.bottom + 0.5).map((c) => c.id || c.className);
      const tiny = [...w.querySelectorAll('button, .hr-prev, .hr-glabel')].map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 11.5).length;
      return { scroll: w.scrollHeight - w.clientHeight, over, tiny, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 }; });
    const sizes = []; const errs = [];
    for (const vp of [{ width: 800, height: 450 }, { width: 821, height: 462 }, { width: 1920, height: 1080 }]) {
      const p = await open({ viewport: vp, init: seed });
      await hookReady(p); await step(p, 2);
      await p.click('#workshopBtn'); await step(p, 1);
      const f = await fit(p);
      const twEq = same(await box(p, 'buyTailwind'), await box(p, 'tailwindAd'));   // T14: ad twin = coin button (±1 px, font, colour)
      sizes.push(`${vp.width}x${vp.height}:${f && f.scroll <= 1 && f.over.length === 0 && f.tiny === 0 && f.inside && twEq ? 'ok' : 'BAD ' + JSON.stringify(f) + ' tailwindEqual=' + twEq}`);
      await snap(p, `workshop_${vp.width}x${vp.height}.png`);
      errs.push(...p.errs); await p.ctx.close();
    }
    // buy, equip, tailwind; saved immediately (no debounce wait); reload keeps it
    const p = await open({ init: seed });
    await hookReady(p); await step(p, 2);
    await p.click('#workshopBtn'); await step(p, 1);
    const shown = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[id^=buy_]')].map((b) => [b.id.slice(4), Number(b.dataset.cost)])));
    // UPU 1: nothing bought yet → Arm Lv1 at the starter price; the other cards show their table price behind a lock
    const locks = await p.evaluate(() => Object.fromEntries(['twist', 'grip', 'aerofoil', 'snag', 'counterweight'].map((id) => [id, { locked: document.getElementById(`card_${id}`).classList.contains('locked'), off: document.getElementById(`buy_${id}`).disabled, line: document.getElementById(`prev_${id}`).textContent }])));
    const locksOk = Object.values(locks).every((l) => l.locked && l.off) && /Arm Power/.test(locks.twist.line) && /Twist/.test(locks.grip.line);
    const expected = { arm: 5, twist: cost(42, 1.12, 1.7, 0), aerofoil: cost(54, 1.15, 1.7, 0), grip: cost(48, 1.10, 1.7, 0), snag: cost(60, 1.15, 1.7, 0), counterweight: cost(66, 1.18, 1.7, 0) };
    const buys = [];
    for (let i = 0; i < 3; i++) {
      const c = await p.evaluate(() => Number(document.getElementById('buy_arm').dataset.cost));
      await p.click('#buy_arm');
      const after = await p.evaluate(() => ({ coins: window.__hr.game.coins, stored: JSON.parse(localStorage.getItem('haulerang_save_v1')), text: document.getElementById('wsCoins').textContent, prev: document.getElementById('prev_arm').textContent }));
      buys.push({ c, expect: i === 0 ? 5 : cost(36, 1.10, 1.7, i), coins: after.coins, storedArm: after.stored.upgrades.arm, storedCoins: after.stored.coins, text: after.text, prev: after.prev });
    }
    await p.click('#buyTailwind');
    const st = await p.evaluate(() => ({ stored: JSON.parse(localStorage.getItem('haulerang_save_v1')), tw: document.getElementById('buyTailwind').textContent, lockedDisabled: document.getElementById('trail_rainbow').disabled }));
    await snap(p, `workshop_bought_1280x720.png`);
    await p.reload(); await hookReady(p);
    await p.click('#workshopBtn'); await step(p, 1);
    const re = await p.evaluate(() => ({ lv: document.querySelector('#card_arm .hr-lv').textContent, coins: window.__hr.game.coins, eq: window.__hr.save.data.models.equipped, tw: window.__hr.save.data.tailwindThrowsLeft }));
    errs.push(...p.errs); await p.ctx.close();
    let coins = 1000; const buyOk = buys.every((b, i) => { coins -= b.expect; return b.c === b.expect && b.coins === coins && b.storedArm === i + 1 && b.storedCoins === coins && b.text === String(coins); });
    const ok = sizes.every((x) => x.endsWith(':ok')) && locksOk && JSON.stringify(shown) === JSON.stringify(expected) && buyOk && /Speed 56 → 65 m\/s/.test(buys[2].prev)
      && st.stored.tailwindThrowsLeft === 3 && /throws left: 3/.test(st.tw) && st.lockedDisabled
      && re.lv === 'Lv 3/16' && re.tw === 3 && re.coins === st.stored.coins && errs.length === 0;
    return [ok, `fit ${sizes.join(' ')} costs=${JSON.stringify(shown)} buys=${JSON.stringify(buys.map((b) => [b.c, b.coins, b.storedArm, b.prev]))} tailwind="${st.tw}" reload=${JSON.stringify(re)} errors=${errs.join('|')}`];
  },
  async E28() { // boomerang shop: own button, picture + effect per boomerang, buy = equipped + saved, gameplayStop while open, fits; tooltip shows on entry
    const seed = () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 2000, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, relics: ['kite'] })); } };
    const sizes = [], errs = [];
    for (const [vw, vh, query] of [[800, 450, DEFAULT_QUERY], [1920, 1080, DEFAULT_QUERY], [800, 450, DEFAULT_QUERY + '&device=mobile']]) {
      const q = await open({ viewport: { width: vw, height: vh }, init: seed, query }); await hookReady(q); await step(q, 2);
      await q.click('#boomerangBtn'); await step(q, 1);
      const f = await q.evaluate(() => { const w = document.getElementById('boomerangShop'), r = w.getBoundingClientRect();
        const over = [...w.querySelectorAll('.hr-card, .hr-relic, .hr-bname, .hr-bfx, button')].filter((c) => c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().bottom > r.bottom + 0.5).map((c) => c.id || c.textContent);
        const font = Math.min(...[...w.querySelectorAll('b, span, button')].filter((x) => x.textContent.trim()).map((x) => parseFloat(getComputedStyle(x).fontSize)));
        const pics = [...w.querySelectorAll('.hr-bpic')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n > 2000 && c.clientHeight >= 20; });
        return { over, font, cards: pics.length, painted: pics.every(Boolean), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, scroll: w.scrollHeight - w.clientHeight }; });
      sizes.push(f.over.length === 0 && f.font >= 11.5 && f.cards === 15 && f.painted && f.inside && f.scroll <= 1 ? 'ok' : JSON.stringify(f));
      errs.push(...q.errs); await q.ctx.close();
    }
    const p = await open({ init: seed }); await hookReady(p); await step(p, 2);
    const tip = await p.evaluate(() => window.__hr.game.pullTip);
    const dot = await p.evaluate(() => document.getElementById('boomerangBtn').classList.contains('hr-dot'));
    await p.click('#workshopBtn'); await step(p, 1); const inWorkshop = await p.evaluate(() => document.querySelectorAll('#workshop [id^=model_]').length); await p.click('#btnBack'); await step(p, 1);
    await p.click('#boomerangBtn'); await step(p, 1);
    const locked = await p.evaluate(() => document.getElementById('model_phantom').disabled);
    await p.click('#model_frog'); await step(p, 1);
    const bought = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('haulerang_save_v1')); return { coins: d.coins, m: d.models }; });
    await p.click('#model_woodie'); await p.click('#model_frog'); await p.click('#btnBoomBack'); await step(p, 1);
    // E13: a no-match line, so the queue is empty and the press on the way out is Froggy's hop (not a starting item)
    await p.keyboard.down('Space'); await step(p, 1); await p.evaluate(() => window.__hr.game.forceReels(['seven', 'fire', 'star']));
    await step(p, 35); await p.keyboard.up('Space'); await step(p, 1);
    await step(p, 12); await p.keyboard.press('Space'); await step(p, 3);
    const hop = await p.evaluate(() => ({ state: window.__hr.game.state, hopped: window.__hr.game.hopped, tip: window.__hr.game.pullTip }));
    await p.reload(); await hookReady(p);
    const re = await p.evaluate(() => window.__hr.save.data.models.equipped);
    errs.push(...p.errs); await p.ctx.close();
    const ok = sizes.every((x) => x === 'ok') && tip === true && dot && inWorkshop === 0 && locked && bought.coins === 200 && bought.m.equipped === 'frog' && bought.m.owned.length === 2 && hop.state === 'FLIGHT' && hop.tip === false && hop.hopped === 1 && re === 'frog' && errs.length === 0;
    return [ok, `fit ${sizes.join(' ')} tip=${tip} dot=${dot} modelsInWorkshop=${inWorkshop} locked=${locked} bought=${JSON.stringify(bought)} hop=${JSON.stringify(hop)} reload=${re} errors=${errs.join('|')}`];
  },
  async E29() { // optional online ranking (ADR 0004): offline = no request + local best; online (mocked) = only the Run Summary posts this run's own record, once; Skip sends nothing, failures fall back quietly; fits
    const LB = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
    const board = Array.from({ length: 20 }, (_, i) => ({ nickname: `Pilot${i + 1}`, score: 200 - i * 9, wave: 0, created_at: `2026-12-1${i % 9}T00:00:00Z` }));
    const out = [], errs = [];
    const toSummary = async (p) => { await throwAnd(p, 'catch'); await throwAnd(p, 'catch'); await throwAnd(p, 'far'); await step(p, 2); return p.evaluate(() => ({ state: window.__hr.game.state, bank: window.__hr.game.summary?.runBank ?? 0, best: Math.round(window.__hr.game.summary?.distanceM ?? 0), coins: window.__hr.game.summary?.bestThrowCoins ?? 0, post: window.__hr.lb.post })); };
    const strip = (p) => p.evaluate(() => { const e = document.getElementById('lbStrip'); return e ? { cls: e.className, msg: document.getElementById('lbMsg')?.textContent, btns: [...e.querySelectorAll('button')].map((b) => b.id) } : null; });
    // 1) offline (?nosdk=1, the default): no request at all, the strip and the panel show the local best only
    {
      const p = await open({ init: adSave({ bestM: 777 }) });
      const reqs = []; p.on('request', (r) => { if (r.url().includes('supabase')) reqs.push(r.url()); });
      await hookReady(p); await step(p, 2);
      await p.click('#rankBtn'); await step(p, 1); await sleep(p, 150);
      const panel = await p.evaluate(() => ({ off: !!document.getElementById('rankOffline'), best: document.getElementById('rankBest')?.textContent, playing: window.__hr.sdk.calls.filter((c) => c.startsWith('gameplay')).pop() }));
      const fit = await modalCheck(p, 'RANK offline', '#rankPanel', 1280, 720);
      await p.click('#rankBack'); await step(p, 1);
      const back = await p.evaluate(() => ({ playing: window.__hr.sdk.calls.filter((c) => c.startsWith('gameplay')).pop(), panel: !!document.getElementById('rankPanel') }));
      const s = await toSummary(p);
      const st = await strip(p);
      const ok = panel.off && /777 m/.test(panel.best) && panel.playing === 'gameplayStop' && fit.length === 0 && back.playing === 'gameplayStart' && !back.panel
        && s.state === 'RUN_SUMMARY' && s.bank > 0 && s.post.dist === 'skipped' && s.post.throw === 'skipped' && st && /777 m/.test(st.msg) && st.btns.length === 0 && reqs.length === 0;
      out.push(ok ? 'offline ok' : `offline ${JSON.stringify({ panel, fit, back, s, st, reqs })}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    // 2) online against a mock: Skip sends nothing; the next run's panel shows its own records and posts its best throw once; typing never throws
    {
      const posts = [], gets = [];
      const p = await open({ init: adSave({ bestM: 9999, stats: { catches: 20, bestThrowCoins: 8888 } }), query: DEFAULT_QUERY + '&lb=on' });
      await p.ctx.route(`${LB}**`, (r) => {
        if (r.request().method() === 'POST') { const b = JSON.parse(r.request().postData()); posts.push({ b, h: r.request().headers() }); board.push({ ...b, created_at: '2026-12-18T00:00:00Z' }); board.sort((a, c) => c.score - a.score); return r.fulfill({ status: 201, body: '' }); }
        gets.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board.slice(0, 20)) });
      });
      await hookReady(p); await step(p, 2);
      const s1 = await toSummary(p);
      const ask = await strip(p);
      const fitSum = await modalCheck(p, 'SUMMARY ranking', '#summary', 1280, 720);
      await p.click('#lbSkip'); await step(p, 1);
      const skipped = { post: await p.evaluate(() => window.__hr.lb.post), st: await strip(p), posts: posts.length };
      await p.click('#btnAgain'); await step(p, 2);
      const s2 = await toSummary(p);
      await p.click('#lbPostOpen'); await step(p, 1); await sleep(p, 200);
      const runCard = await p.evaluate(() => ({ title: document.getElementById('lbRunTitle')?.textContent, rows: [...document.querySelectorAll('#lbRun .hr-lbrunrow')].map((e) => e.textContent), btns: [...document.querySelectorAll('#lbRun button')].map((b) => b.id), cta: !!document.getElementById('lbPostBest') }));
      await p.click('#lbPostDist'); await step(p, 1); await sleep(p, 200);
      const form = await p.evaluate(() => ({ ask: document.querySelector('#lbForm .hr-lbask')?.textContent, disabled: document.getElementById('lbPost').disabled, focus: document.activeElement?.id, rows: document.querySelectorAll('#rankTable .hr-rankrow').length, note: document.getElementById('lbNotice')?.textContent }));
      const fitForm = await modalCheck(p, 'RANK form', '#rankPanel', 1280, 720);
      await p.fill('#lbNick', '   '); const blank = await p.evaluate(() => document.getElementById('lbPost').disabled);
      await p.fill('#lbNick', ''); await p.focus('#lbNick');
      await p.keyboard.type('Ace Pilot'); await p.keyboard.press('Space'); await step(p, 3);
      const typed = await p.evaluate(() => ({ v: document.getElementById('lbNick').value, state: window.__hr.game.state, queue: window.__hr.tickLog?.length }));
      await p.keyboard.press('Enter'); await sleep(p, 400); await step(p, 1);
      await p.click('#lbPost', { timeout: 1000 }).catch(() => undefined); await sleep(p, 150);   // a second press: nothing more is sent (the form is usually gone: don't wait 30 s for it)
      const done = await p.evaluate(() => ({ me: document.querySelector('#rankTable .hr-rankrow.me .hr-rankname')?.textContent, sub: document.getElementById('rankSub')?.textContent, form: !!document.getElementById('lbForm'), rows: document.querySelectorAll('#rankTable .hr-rankrow').length, nick: localStorage.getItem('haulerang.lb.nick'), distDone: document.getElementById('lbDoneDist')?.textContent ?? null, throwBtn: !!document.getElementById('lbPostThrow') }));
      const fitTable = await modalCheck(p, 'RANK table', '#rankPanel', 1280, 720);
      await p.click('#rankBack'); await step(p, 1);
      const after = { st: await strip(p), post: await p.evaluate(() => window.__hr.lb.post), summaryShown: await p.evaluate(() => getComputedStyle(document.getElementById('summary')).display !== 'none') };
      const b = posts[0]?.b ?? {}, h = posts[0]?.h ?? {};
      const ok = s1.bank > 0 && s1.best > 0 && s1.coins > 0 && ask && ask.msg === "Post this run's records to the ranking?" && ask.btns.join() === 'lbPostOpen,lbSkip' && fitSum.length === 0 && skipped.post.dist === 'skipped' && skipped.post.throw === 'skipped' && skipped.posts === 0 && skipped.st.btns.join() === 'lbView'
        && s2.post.dist === 'ask' && s2.post.throw === 'ask' && runCard.title === 'THIS RUN' && runCard.rows.length === 2 && runCard.btns.join() === 'lbPostDist,lbPostThrow' && !runCard.cta
        && form.ask === `Post this run's best throw, ${s2.best.toLocaleString('en-US')} m, to the ranking?` && form.disabled && form.focus === 'lbNick' && form.rows === 10 && form.note && blank && fitForm.length === 0
        && typed.v === 'Ace Pilot ' && typed.state === 'RUN_SUMMARY'
        && posts.length === 1 && b.game_slug === 'haulerang' && b.mode === 'haulerang_dist' && b.wave === 0 && b.nickname === 'Ace Pilot' && b.score === s2.best && b.score !== 9999 && h['prefer'] === 'return=minimal' && /^Bearer sb_publishable_/.test(h['authorization'] ?? '')
        && done.me?.startsWith('Ace Pilot') && !done.form && done.rows === 10 && /#\d+|20위/.test(done.sub) && done.nick === 'Ace Pilot' && fitTable.length === 0 && done.distDone === 'Posted!' && done.throwBtn
        && after.post.dist === 'sent' && after.post.throw === 'ask' && after.st.btns.join() === 'lbPostOpen,lbSkip' && after.summaryShown && gets.every((u) => u.includes('game_slug=eq.haulerang'));
      out.push(ok ? 'online ok' : `online ${JSON.stringify({ s1, ask, fitSum, skipped, s2, runCard, form, fitForm, blank, typed, posts, done, fitTable, after })}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    // 3) online but failing: the table falls back to the local best, the post says so, nothing throws or blocks
    {
      const p = await open({ init: adSave({ bestM: 55 }), query: DEFAULT_QUERY + '&lb=on' });
      await p.ctx.route(`${LB}**`, (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 500, body: 'no' }) : r.abort()));
      await hookReady(p); await step(p, 2);
      await p.click('#rankBtn'); await step(p, 1); await sleep(p, 300);
      const off = await p.evaluate(() => !!document.getElementById('rankOffline'));
      await p.click('#rankBack'); await step(p, 1);
      await toSummary(p);
      await p.click('#lbPostOpen'); await step(p, 1);
      await p.click('#lbPostDist'); await step(p, 1);
      await p.fill('#lbNick', 'Pip'); await p.click('#lbPost'); await sleep(p, 400); await step(p, 1);
      const failed = await p.evaluate(() => ({ msg: document.getElementById('lbFormMsg')?.textContent, post: window.__hr.lb.post }));
      await p.click('#rankBack'); await step(p, 1);
      await p.click('#lbSkip'); await step(p, 1);   // the coin record is skipped too: only the failed distance is left
      const st = await strip(p);
      await p.click('#btnAgain'); await step(p, 2);
      const g = await p.evaluate(() => window.__hr.game.state);
      const ok = off && failed.post.dist === 'failed' && failed.post.throw === 'ask' && !!failed.msg && st.cls.includes('failed') && g === 'READY';
      out.push(ok ? 'failing ok' : `failing ${JSON.stringify({ off, failed, st, g })}`);
      errs.push(...p.errs.filter((e) => !/supabase|Failed to load resource/.test(e))); await p.ctx.close();
    }
    // 4) small and touch screens: the summary line, the run card, the form and the table fit without scrolling. A landscape phone
    // (844×390) letterboxes the 16:9 stage, so every panel shrinks with it: there fit and no scrolling are checked.
    // (Portrait is letterboxed to a 390×219 stage for the whole game, where the existing 48 px touch buttons already scroll.)
    const phoneFit = async (p, label, sel, vw, vh) => {
      const r = await p.evaluate((q) => { const m = document.querySelector(q), b = m.getBoundingClientRect();
        const sc = [m, ...m.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible').map((e) => e.id || e.className);
        return { sc, inside: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 }; }, sel);
      return r.sc.length === 0 && r.inside ? [] : [`${label}: ${JSON.stringify(r)}`];
    };
    for (const [vw, vh, extra] of [[800, 450, ''], [800, 450, '&device=mobile'], [844, 390, '&device=mobile'], [1920, 1080, '']]) {
      const fitCheck = vw === 844 ? phoneFit : modalCheck;
      const p = await open({ viewport: { width: vw, height: vh }, init: adSave(), query: DEFAULT_QUERY + '&lb=on' + extra });
      await p.ctx.route(`${LB}**`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board.slice(0, 20)) }));
      await hookReady(p); await step(p, 2);
      const bar = await p.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); const a = r('rankBtn'), o = r('ordersBtn'); return a.left >= 0 && a.right <= o.left + 0.5; });
      await p.click('#rankBtn'); await step(p, 1); await sleep(p, 150);
      const f1 = await fitCheck(p, `RANK ${vw}x${vh}${extra}`, '#rankPanel', vw, vh);
      await p.click('#rankBack'); await step(p, 1);
      await toSummary(p);
      const f2 = await fitCheck(p, `SUMMARY ${vw}x${vh}${extra}`, '#summary', vw, vh);
      await snap(p, `qa/summary_ranking_${vw}x${vh}${extra ? '_m' : ''}.jpg`, { type: 'jpeg', quality: 72 });
      await p.click('#lbPostOpen'); await step(p, 1); await sleep(p, 150);
      const f3 = await fitCheck(p, `RUN ${vw}x${vh}${extra}`, '#rankPanel', vw, vh);
      await snap(p, `qa/ranking_run_${vw}x${vh}${extra ? '_m' : ''}.jpg`, { type: 'jpeg', quality: 72 });
      await p.click('#lbPostDist'); await step(p, 1); await sleep(p, 150);
      const f4 = await fitCheck(p, `FORM ${vw}x${vh}${extra}`, '#rankPanel', vw, vh);
      await snap(p, `qa/ranking_form_${vw}x${vh}${extra ? '_m' : ''}.jpg`, { type: 'jpeg', quality: 72 });
      const bad = [...f1, ...f2, ...f3, ...f4, ...(bar ? [] : ['ready bar overlap'])];
      out.push(bad.length ? bad.join(';') : `fit ${vw}x${vh}${extra}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    const ok = out.every((x) => / ok$|^fit /.test(x)) && errs.length === 0;
    return [ok, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E36() { // ADR 0004 amendment: the "current ranking" card on READY — visible, clear of everything, throw-through
    const LB = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
    const board = Array.from({ length: 20 }, (_, i) => ({ nickname: i === 1 ? 'Pip' : `Boomerang Player ${i + 1}`, score: 3000 - i * 100, wave: 0, created_at: 't' }));
    const nick = `localStorage.setItem('haulerang.lb.nick', 'Pip');`;
    const firstUpgrade = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); (${seasonedSave})(); }`;
    const out = [], errs = [];
    const clash = cardClash;
    const shown = (p) => p.evaluate(() => { const c = document.getElementById('rankCard'); return !!c && c.getBoundingClientRect().width > 0 && getComputedStyle(c).visibility !== 'hidden'; });
    const cases36 = [
      [1280, 720, '', 'en-US', adSave({ bestM: 55 }) + nick],
      [390, 844, '&device=mobile', 'ko-KR', adSave({ bestM: 55 }) + nick],
      [844, 390, '&device=mobile', 'ko-KR', adSave() + nick],
      [800, 450, '&device=mobile', 'en-US', firstUpgrade + nick],
      [844, 390, '&device=mobile', 'ko-KR', firstUpgrade + nick],
      [1280, 720, '', 'en-US', undefined],
    ];
    for (const [vw, vh, extra, locale, init] of cases36) {
      const tag = `${vw}x${vh}${extra ? 'm' : ''}${init ? '' : ' first visit'}`;
      const p = await open({ viewport: { width: vw, height: vh }, locale, init, query: DEFAULT_QUERY + '&lb=on' + extra });
      const reqs = [];
      const urls = [];
      await p.ctx.route(`${LB}**`, (r) => { reqs.push(r.request().method()); urls.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board) }); });
      await hookReady(p); await step(p, 2);
      await p.waitForFunction(() => document.querySelectorAll('#rankCard .hr-rcardrow').length === 5, null, { timeout: 5000 });
      await sleep(p, 200); await step(p, 30); // the pull tip has finished popping in
      const bad = [];
      const shownCard = await p.evaluate(() => ({ head: document.getElementById('rankCardOpen').textContent, first: document.querySelector('#rankCard .hr-rcardscore')?.textContent, mine: document.querySelector('#rankCard .hr-rcardmine')?.textContent }));
      if (!/TOP 5/.test(shownCard.head) || !/\(m\)/i.test(shownCard.head) || shownCard.first !== '3,000 m' || (!!init && init.includes('bestM') && !/: 55 m/.test(shownCard.mine)) || !/mode=eq\.haulerang_dist&/.test(urls[0] ?? '')) bad.push(`card ${JSON.stringify({ shownCard, urls })}`);
      const c = await clash(p);
      if (c.hit.length || !c.inside) bad.push(`layout ${JSON.stringify(c)}`);
      await snap(p, `e36_rank_card_${vw}x${vh}${init ? '' : '_first'}.png`);
      if (vw === 390) {
        // portrait: the card sits under the letterboxed stage; a press on the stage still throws
        const s = await p.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom }; });
        if (c.box[1] < s.bottom) bad.push('card covers the stage');
        await p.mouse.move(s.x, s.y);
      } else {
        // landscape: the press lands on a ranking row and must reach the canvas underneath
        const r = await p.evaluate(() => { const b = document.querySelectorAll('#rankCard .hr-rcardrow')[2].getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
        await p.mouse.move(r.x, r.y);
      }
      // the title opens the full panel (gameplayStop) and Back brings the card again, from the cache
      await p.click('#rankCardOpen'); await step(p, 1);
      const opened = { panel: await p.evaluate(() => !!document.getElementById('rankPanel')), card: await shown(p), call: (await calls(p)).filter((x) => x.startsWith('gameplay')).pop() };
      await p.click('#rankBack'); await step(p, 1);
      const back = { card: await shown(p), call: (await calls(p)).filter((x) => x.startsWith('gameplay')).pop() };
      if (!opened.panel || opened.card || !/stop/i.test(opened.call) || !back.card || !/start/i.test(back.call)) bad.push(`panel ${JSON.stringify({ opened, back })}`);
      if (reqs.join() !== 'GET') bad.push(`requests ${reqs.join()}`);
      const at = await p.evaluate((portrait) => { const r = portrait ? document.getElementById('stage').getBoundingClientRect() : document.querySelectorAll('#rankCard .hr-rcardrow')[2].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, vw === 390);
      await p.mouse.move(at.x, at.y); await p.mouse.down(); await step(p, 10);
      const winding = { state: (await G(p)).state, card: await shown(p) };
      await p.mouse.up(); await step(p, 2);
      for (let i = 0; i < 40 && (await G(p)).state === 'WINDUP'; i++) await step(p, 1);
      const flown = (await G(p)).state;
      if (winding.state !== 'WINDUP' || winding.card || flown !== 'FLIGHT') bad.push(`throw ${JSON.stringify({ winding, flown })}`);
      errs.push(...p.errs); await p.ctx.close();
      out.push(bad.length ? `${tag}: ${bad.join(' ')}` : `${tag} ok ${c.box.join(',')}`);
    }
    // READY is a lookup only: no post control on the card or in the panel opened from it (posting lives in the Run Summary)
    {
      const posts = [];
      const p = await open({ init: adSave({ bestM: 1728.4 }) + nick, query: DEFAULT_QUERY + '&lb=on' });
      await p.ctx.route(`${LB}**`, (r) => {
        if (r.request().method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board) });
        posts.push(JSON.parse(r.request().postData()));
        return r.fulfill({ status: 201, body: '' });
      });
      await hookReady(p); await step(p, 2);
      const card = await p.evaluate(() => ({ post: !!document.getElementById('rankCardPost'), done: !!document.getElementById('rankCardDone'), btns: [...document.querySelectorAll('#rankCard button')].map((b) => b.id).join() }));
      await p.click('#rankCardOpen'); await step(p, 1); await sleep(p, 150);
      const panel = await p.evaluate(() => ({ cta: !!document.getElementById('lbPostBest'), run: !!document.getElementById('lbRun'), form: !!document.getElementById('lbForm'), postIds: [...document.querySelectorAll('#rankPanel button')].map((b) => b.id).filter((id) => id.startsWith('lbPost')) }));
      await snap(p, 'e36_rank_panel_lookup.png');
      await p.click('#rankBack'); await step(p, 1);
      const ok = card.btns === 'rankCardOpen' && !card.post && !card.done && !panel.cta && !panel.run && !panel.form && panel.postIds.length === 0 && posts.length === 0;
      out.push(ok ? 'lookup ok' : `lookup ${JSON.stringify({ card, panel, posts })}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    // offline (no lb=on): no request, no error text, only the local best
    {
      const p = await open({ init: adSave({ bestM: 55 }) });
      const reqs = []; p.on('request', (r) => { if (r.url().includes('supabase')) reqs.push(r.url()); });
      await hookReady(p); await step(p, 2);
      await p.waitForSelector('#rankCard', { state: 'visible' });
      const txt = await p.evaluate(() => document.querySelector('#rankCard .hr-rcardbody').textContent);
      const c = await clash(p);
      const ok = reqs.length === 0 && txt === 'My longest throw: 55 m' &&c.hit.length === 0 && c.inside;
      out.push(ok ? 'offline ok' : `offline ${JSON.stringify({ reqs, txt, c })}`);
      errs.push(...p.errs); await p.ctx.close();
    }
    return [out.every((x) => / ok/.test(x)) && errs.length === 0, `${out.join(' | ')} errors=${errs.join('|')}`];
  },
  async E02c() { // (T13) play → buy → settings → reload restores coins, levels, relics, models, settings, language
    const seed = () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 200, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, relics: ['kite', 'weathervane'], models: { owned: ['woodie', 'triWing'], equipped: 'woodie' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); } };
    const p = await open({ init: seed });
    await hookReady(p); await step(p, 2);
    await holdSpace(p, 36);
    let g = await G(p), n = 0; while (g.state === 'FLIGHT' && n++ < 2000) { if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 1.5) await p.keyboard.press('Space'); await step(p, 1); g = await G(p); }
    await step(p, 60); // E3: a PERFECT catch adds a 0.4 s slow-mo (render 0.6×) before the summary
    await onFromCatch(p);
    await p.click('#workshopBtn'); await step(p, 1);
    await p.click('#buy_arm'); await p.click('#btnBack'); await step(p, 1);
    await p.click('#boomerangBtn'); await step(p, 1); await p.click('#model_triWing'); await p.click('#btnBoomBack'); await step(p, 1);
    await p.click('#pauseBtn'); await p.click('#btnSettings');
    await p.click('#set_catchCam'); await p.click('#set_muted'); await p.click('#lang_ko');
    const koLabel = await p.evaluate(() => document.getElementById('btnSettingsBack')?.textContent);
    const before = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('haulerang_save_v1')); return { coins: d.coins, arm: d.upgrades.arm, relics: d.relics, model: d.models.equipped, settings: d.settings }; });
    await p.reload(); await hookReady(p); await step(p, 2);
    const after = await p.evaluate(() => { const d = window.__hr.save.data; return { coins: d.coins, arm: d.upgrades.arm, relics: d.relics, model: d.models.equipped, settings: d.settings, hint: document.getElementById('pauseBtn')?.getAttribute('aria-label'), muted: window.__hr.audio.muted }; });
    await p.ctx.close();
    const same = JSON.stringify({ ...before }) === JSON.stringify({ coins: after.coins, arm: after.arm, relics: after.relics, model: after.model, settings: after.settings });
    const ok = g.state === 'CAUGHT' && before.coins > 200 - 30 && before.arm === 1 && before.model === 'triWing' && before.settings.catchCam === false && before.settings.muted === true && before.settings.locale === 'ko'
      && koLabel === '돌아가기' && same && after.hint === '일시정지' && after.muted === true && p.errs.length === 0;
    return [ok, `caught=${g.state} saved=${JSON.stringify(before)} restored=${JSON.stringify(after)} koBack=${koLabel} errors=${p.errs.join('|')}`];
  },
  async E11() { // (T13) Auto is English for every SDK/browser locale, ko-KR included; the settings override wins and persists
    const hintOf = async (locale, query = DEFAULT_QUERY) => { const p = await open({ locale, query, koSetting: false });await hookReady(p); await step(p, 2); const r = await p.evaluate(() => ({ hint: window.__hr.game.hint, pause: document.getElementById('pauseBtn').getAttribute('aria-label') })); const e = p.errs; await p.ctx.close(); return { ...r, e }; };
    const fr = await hintOf('fr-FR'), ko = await hintOf('ko-KR'), en = await hintOf('en-GB');
    const p = await open({ locale: 'fr-FR', init: () => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, settings: { locale: 'ko' } })); } } });
    await hookReady(p); await step(p, 2);
    const over = await p.evaluate(() => window.__hr.game.hint);
    await p.click('#pauseBtn'); await p.click('#btnSettings'); await p.click('#lang_auto');
    const back = await p.evaluate(() => document.getElementById('btnSettingsBack').textContent);
    await p.ctx.close();
    const ok2 = fr.hint === 'TAP TO THROW' && en.hint === 'TAP TO THROW' && ko.hint === 'TAP TO THROW' && ko.pause === 'Pause' && over === '탭해서 던지기' && back === 'Back' && [fr, ko, en].every((x) => x.e.length === 0) && p.errs.length === 0;
    return [ok2, `fr=${fr.hint}/${fr.pause} ko=${ko.hint}/${ko.pause} en=${en.hint} override(ko on fr-FR)=${over} → auto: ${back} errors=${p.errs.join('|')}`];
  },
  async E13() { // (T13) mobile layout from the device type only: desktop with touch → desktop layout; ?device=mobile → ≥ 48 px buttons, no overlap with the hand or HUD
    const seed = () => localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 80, throwsTotal: 5, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' } }));
    const rects = (p) => p.evaluate(() => {
      const r = (id) => { const b = document.getElementById(id)?.getBoundingClientRect(); return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; };
      const st = document.getElementById('stage').getBoundingClientRect();
      return { mobile: document.getElementById('ui').classList.contains('hr-mobile'), mute: r('muteBtn'), pause: r('pauseBtn'), ws: r('workshopBtn'), stage: { x: st.x, y: st.y, w: st.width, h: st.height } };
    });
    const ctxD = await newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: true });
    await ctxD.route('https://sdk.crazygames.com/**', (r) => r.abort()); await ctxD.addInitScript(seed);
    const d = await ctxD.newPage(); await d.goto(`${BASE}?${DEFAULT_QUERY}`); await hookReady(d); await step(d, 2);
    const desk = await rects(d); await ctxD.close();
    const ctxM = await newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    await ctxM.route('https://sdk.crazygames.com/**', (r) => r.abort()); await ctxM.addInitScript(seed);
    const m = await ctxM.newPage(); const errs = []; m.on('pageerror', (e) => errs.push(e.message));
    await m.goto(`${BASE}?${DEFAULT_QUERY}&device=mobile`); await hookReady(m); await step(m, 2);
    const mob = await rects(m);
    await snap(m, `mobile_ready_844x390.png`);
    await ctxM.close();
    const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const S = mob.stage;
    const hand = { x: S.x, y: S.y + S.h * 0.5, w: S.w * 0.32, h: S.h * 0.5 };     // Pip + glove + wind footer (left)
    const hud = { x: S.x, y: S.y, w: S.w, h: S.h * 0.22 };                         // distance / wallet / haul rows
    const btns = [mob.mute, mob.pause, mob.ws];
    const ok = !desk.mobile && mob.mobile && btns.every((b) => b && b.w >= 48 && b.h >= 48 && !overlap(b, hand) && !overlap(b, hud))
      && !overlap(mob.mute, mob.pause) && !overlap(mob.pause, mob.ws) && desk.mute.w < 70 && errs.length === 0;
    return [ok, `desktop+touch mobile=${desk.mobile} · ?device=mobile mobile=${mob.mobile} mute=${JSON.stringify(mob.mute)} pause=${JSON.stringify(mob.pause)} ws=${JSON.stringify(mob.ws)} errors=${errs.join('|')}`];
  },
  async E18() { // (T13) tab hidden mid-flight: the loop freezes, no gameplayStop from us, held input released, clean resume
    const p = await open({ init: seasonedSave });
    await hookReady(p); await step(p, 2);
    await holdSpace(p, 36); await step(p, 20);
    await p.keyboard.down('Space');                      // holding (stretch) when the tab goes away
    await step(p, 3);
    const t0 = await p.evaluate(() => ({ ticks: window.__hr.ticks, calls: window.__hr.sdk.calls.length, state: window.__hr.game.state }));
    const vis = (v) => p.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await vis('hidden'); await step(p, 30);
    const hidden = await p.evaluate(() => ({ ticks: window.__hr.ticks, calls: window.__hr.sdk.calls.slice(), audio: window.__hr.audio.state }));
    // 5 frames after resume = 4 ticks: the first frame re-primes the clock, the hidden gap is skipped, never replayed
    await vis('visible'); await step(p, 5);
    const back = await p.evaluate(() => ({ ticks: window.__hr.ticks, state: window.__hr.game.state, held: window.__hr.input.log.slice(-3).map((x) => x.down) }));
    await p.keyboard.up('Space');
    await p.ctx.close();
    const newCalls = hidden.calls.slice(t0.calls);
    const ok = t0.state === 'FLIGHT' && hidden.ticks === t0.ticks && !newCalls.includes('gameplayStop') && back.ticks - hidden.ticks === 4 && back.state === 'FLIGHT' && back.held.every((h) => h === false) && p.errs.length === 0;
    return [ok, `ticks ${t0.ticks} → hidden ${hidden.ticks} → visible+5 ${back.ticks}; calls while hidden=${JSON.stringify(newCalls)} audio=${hidden.audio} held after resume=${back.held} state=${back.state} errors=${p.errs.join('|')}`];
  },
  async E04() { // (T14) no ad/rewarded button anywhere during READY → WINDUP → FLIGHT → CAUGHT (DOM every 10 ticks)
    const p = await open({ init: adSave() });
    await hookReady(p); await step(p, 2);
    const seen = []; const scan = async () => { const r = await p.evaluate(() => ({ s: window.__hr.game.state, ads: [...document.querySelectorAll('[data-ad], #offer, #offerAd')].filter((e) => e.getBoundingClientRect().width > 0).length })); seen.push(r); };
    await scan();
    await p.keyboard.down('Space'); for (let i = 0; i < 4; i++) { await step(p, 9); await scan(); } await p.keyboard.up('Space'); await step(p, 1);
    let g = await G(p), n = 0;
    while (g.state === 'FLIGHT' && n++ < 400) { if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 10.5) { while ((await G(p)).ttH > 1.5) await step(p, 1); await p.keyboard.press('Space'); } await step(p, 10); await scan(); g = await G(p); }
    for (let i = 0; i < 4; i++) { await step(p, 10); await scan(); }
    await p.ctx.close();
    const states = [...new Set(seen.map((x) => x.s))];
    const ok = ['READY', 'WINDUP', 'FLIGHT', 'CAUGHT'].every((st) => states.includes(st)) && seen.every((x) => x.ads === 0) && p.errs.length === 0;
    return [ok, `samples=${seen.length} states=${states.join('>')} adButtonsSeen=${seen.reduce((a, x) => a + x.ads, 0)} errors=${p.errs.join('|')}`];
  },
  async E05() { // rescue: equal ad / "Throw again" buttons, video icon + Ad, the streak kept only after adFinished, once a session
    const p = await open({ init: adSave() });
    await bootReady(p); await step(p, 2);
    await throwAnd(p, 'catch');
    await throwAnd(p, 'near');
    const ad = await box(p, 'btnRescue'), again = await box(p, 'btnAgain');
    const order = await p.evaluate(() => [...document.querySelectorAll('#summary .hr-btnrow button')].map((b) => b.id).join());
    await snap(p, `rescue_offer_1280x720.png`);
    await p.click('#btnRescue');
    const during = await p.evaluate(() => ({ state: window.__hr.game.state, streak: window.__hr.game.streak, spinner: !!document.getElementById('adSpinner') }));
    await sleep(p, 700); await step(p, 2);
    const after = await p.evaluate(() => ({ state: window.__hr.game.state, streak: window.__hr.game.streak, rescued: window.__hr.game.save.rescued, ready: window.__hr.game.save.ready, summary: !!document.getElementById('summary'), toast: document.getElementById('toast')?.textContent }));
    await throwAnd(p, 'near');
    const second = await p.evaluate(() => ({ rescue: !!document.getElementById('btnRescue'), buttons: [...document.querySelectorAll('#summary .hr-btnrow button')].map((b) => b.id).join() }));
    await p.ctx.close();
    const ok = order === 'btnRescue,btnAgain,btnWorkshop' && same(ad, again) && ad.visible && ad.svg && /^\s*Ad\s+Save streak$/.test(ad.text) && !ad.disabled
      && during.state === 'RUN_SUMMARY' && during.streak === 0 && during.spinner && after.state === 'READY' && after.streak === 1 && after.rescued && !after.ready && !after.summary && /Streak of 1 kept/.test(after.toast)
      && !second.rescue && second.buttons === 'btnAgain,btnWorkshop' && p.errs.length === 0;
    return [ok, `order=${order} ad=${JSON.stringify(ad)} during=${JSON.stringify(during)} after=${JSON.stringify(after)} second=${JSON.stringify(second)} errors=${p.errs.join('|')}`];
  },
  async E06() { // no midgame beside the rescue's ad nor after a catch, even past 180 s; a summary never shows two ad buttons
    const count = (l) => l.filter((x) => x === 'requestAd:midgame').length;
    const p = await open({ init: adSave() });
    await bootReady(p); await step(p, 2);
    await p.evaluate(() => window.__hr.ads.age(400));
    await throwAnd(p, 'catch'); const afterCatch = count(await calls(p));
    await throwAnd(p, 'far', 220);
    const s = await p.evaluate(() => ({ rescue: window.__hr.game.summary.rescue, ads: document.querySelectorAll('#summary [data-ad]').length, offer: !!document.getElementById('offer') }));
    const onRescue = count(await calls(p));
    await p.click('#btnAgain'); await step(p, 2);
    await throwAnd(p, 'near'); const plainMiss = count(await calls(p));
    await p.ctx.close();
    const ok = s.rescue && s.ads === 1 && !s.offer && afterCatch === 0 && onRescue === 0 && plainMiss === 1 && p.errs.length === 0;
    return [ok, `${JSON.stringify(s)} midgames after catch=${afterCatch} rescue summary=${onRescue} plain miss=${plainMiss} errors=${p.errs.join('|')}`];
  },
  async E07() { // (T14) midgame: not before 180 s, not before run 3 of a first session; on RUN_SUMMARY enter afterwards; never on navigation buttons
    const count = (l) => l.filter((x) => x === 'requestAd:midgame').length;
    const p = await open({ init: adSave() });
    await hookReady(p); await step(p, 2);
    await throwAnd(p, 'near'); const early = count(await calls(p));          // < 180 s
    await p.click('#btnAgain'); await step(p, 2);
    await p.evaluate(() => window.__hr.ads.age(200));
    await throwAnd(p, 'near'); const late = count(await calls(p));
    await sleep(p, 700);
    // navigation never requests one: Workshop, buy, back, pause, settings
    await p.click('#btnWorkshop'); await step(p, 1);
    await p.click('[id^=buy_]:not([disabled])'); await p.click('#btnBack'); await step(p, 1);
    await p.click('#pauseBtn'); await p.click('#btnSettings'); await p.click('#btnSettingsBack'); await p.click('#btnResume');
    const nav = count(await calls(p));
    await p.ctx.close();
    // first session ever (runsTotal 0): runs 1 and 2 never, run 3 yes — even past 180 s
    const q = await open({ init: adSave({ runsTotal: 0 }) });
    await hookReady(q); await step(q, 2);
    await q.evaluate(() => window.__hr.ads.age(400));
    const firstRuns = [];
    for (let k = 0; k < 3; k++) { await throwAnd(q, 'near'); firstRuns.push(count(await calls(q))); await sleep(q, 600); await q.click('#btnAgain'); await step(q, 2); }
    await q.ctx.close();
    const ok = early === 0 && late === 1 && nav === 1 && JSON.stringify(firstRuns) === '[0,0,1]' && p.errs.length === 0 && q.errs.length === 0;
    return [ok, `before 180 s=${early} after=${late} after navigation=${nav} first session runs 1..3=${firstRuns} errors=${p.errs.concat(q.errs).join('|')}`];
  },
  async E08() { // (T14) ?adfail=1: rewarded → "Ad unavailable — try again later", spinner hides, no reward, game continues
    const p = await open({ query: DEFAULT_QUERY + '&adfail=1', init: adSave() });
    await bootReady(p); await step(p, 2);
    await throwAnd(p, 'catch');
    await throwAnd(p, 'far', 220);
    await p.click('#btnRescue'); await sleep(p, 400);
    const r = await p.evaluate(() => ({ state: window.__hr.game.state, streak: window.__hr.game.streak, spinner: !!document.getElementById('adSpinner'), toast: document.getElementById('toast')?.textContent, rescue: document.getElementById('btnRescue')?.disabled, flow: window.__hr.ads.state }));
    await p.click('#btnAgain'); await step(p, 2);
    const again = await throwAnd(p, 'catch');
    await p.ctx.close();
    const ok = r.state === 'RUN_SUMMARY' && r.streak === 0 && !r.spinner && r.toast === 'Ad unavailable — try again later' && r.rescue === false && r.flow === 'IDLE' && again.state === 'READY' && p.errs.length === 0;
    return [ok, `${JSON.stringify(r)} next throw=${again.state} errors=${p.errs.join('|')}`];
  },
  async E09() { // (T14) ?adblock=1 and ?adsdisabled=1: after the first signal no clickable ad button anywhere, a note, coin options work, no popups, 10 runs
    const out = [];
    for (const flag of ['adblock', 'adsdisabled']) {
      const p = await open({ query: DEFAULT_QUERY + `&${flag}=1`, init: adSave({ coins: 2000 }) });
      let dialogs = 0; p.on('dialog', (d) => { dialogs++; void d.dismiss(); });
      await bootReady(p); await step(p, 2);
      await throwAnd(p, 'catch');
      await throwAnd(p, 'far', 220);
      // ads switched off only shows itself on the first request: the summary is redrawn with the button disabled
      if (flag === 'adsdisabled') { await p.click('#btnRescue'); await sleep(p, 400); }
      const ad = await box(p, 'btnRescue'), note = await p.evaluate(() => document.getElementById('adNote')?.textContent);
      await p.click('#btnWorkshop'); await step(p, 1);
      const tw = await box(p, 'tailwindAd'), twNote = await p.evaluate(() => document.getElementById('adNote')?.textContent);
      await p.click('#buyTailwind'); const twOn = await p.evaluate(() => window.__hr.save.data.tailwindThrowsLeft);
      await snap(p, `ads_off_workshop_${flag}.png`);
      await p.click('#btnBack'); await step(p, 1);
      let runs = 0, clickableAds = 0;
      for (let k = 0; k < 10; k++) {
        await throwAnd(p, k % 2 ? 'catch' : 'near');
        if ((await G(p)).state === 'RUN_SUMMARY') {
          clickableAds += await p.evaluate(() => [...document.querySelectorAll('[data-ad]')].filter((b) => !b.disabled).length);
          await p.click('#btnAgain'); await step(p, 2);
        }
        runs++;
      }
      out.push({ flag, ad: ad && ad.disabled, note, tw: tw && tw.disabled, twNote, twOn, runs, clickableAds, dialogs, errs: p.errs.length });
      await p.ctx.close();
    }
    const ok = out.every((o) => o.ad && o.note === 'Ads unavailable' && o.tw&& o.twNote === 'Ads unavailable' && o.twOn === 3 && o.runs === 10 && o.clickableAds === 0 && o.dialogs === 0 && o.errs === 0);
    return [ok, JSON.stringify(out)];
  },
  async E10() { // (T14) midgame adError → summary usable at once (spinner gone, buttons work)
    const p = await open({ query: DEFAULT_QUERY + '&adfail=1', init: adSave() });
    await hookReady(p); await step(p, 2);
    await p.evaluate(() => window.__hr.ads.age(400));
    await throwAnd(p, 'near');
    const t0 = Date.now(); await p.waitForFunction(() => !document.getElementById('adSpinner'), null, { timeout: 3000 }); const waited = Date.now() - t0;
    const log = await p.evaluate(() => ({ calls: window.__hr.sdk.calls.slice(-4), flow: window.__hr.ads.log, toast: document.getElementById('toast')?.textContent ?? null }));
    await p.click('#btnAgain'); await step(p, 2);
    const st = await p.evaluate(() => window.__hr.game.state);
    await p.ctx.close();
    const ok = log.calls.includes('requestAd:midgame') && log.flow.length === 1 && log.flow[0][0] === 'midgame' && log.flow[0][1] === false && waited < 1000 && !/Ad unavailable/.test(log.toast ?? '') && st === 'READY' && p.errs.length === 0;
    return [ok, `midgame ${JSON.stringify(log.flow)} spinner gone after ${waited} ms, toast=${log.toast}, Throw again → ${st} errors=${p.errs.join('|')}`];
  },
  async E19() { // (T14, QA 5) no <a>, no fullscreen API, no external URL in the build except the SDK script and the leaderboard (ADR 0004)
    const { readdirSync, statSync } = await import('node:fs');
    const files = []; const walk = (d) => { for (const f of readdirSync(d)) { const q = `${d}/${f}`; if (statSync(q).isDirectory()) walk(q); else files.push(q); } }; walk('dist');
    const urls = [];
    for (const f of files.filter((x) => /\.(html|js|css)$/.test(x))) { const txt = readFileSync(f, 'utf8'); for (const m of txt.matchAll(/https?:\/\/[^\s"'`)<>]+/g)) urls.push(m[0]); }
    // the SDK script and the optional leaderboard endpoint (ADR 0004, exact URL) are the only outside addresses
    const external = [...new Set(urls)].filter((u) => !u.startsWith('https://sdk.crazygames.com/crazygames-sdk-v3.js') && u !== 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards' && !/^http:\/\/www\.w3\.org\/2000\/svg/.test(u));
    const p = await open({ init: () => { window.__fs = 0; const f = () => { window.__fs++; return Promise.resolve(); }; Element.prototype.requestFullscreen = f; Element.prototype.webkitRequestFullscreen = f; } });
    await hookReady(p); await step(p, 2);
    await holdSpace(p, 36); await step(p, 200);
    await p.click('#pauseBtn'); await p.click('#btnSettings');
    const dom = await p.evaluate(() => ({ anchors: document.querySelectorAll('a').length, fs: window.__fs, iframes: document.querySelectorAll('iframe').length }));
    await p.ctx.close();
    const ok = external.length === 0 && dom.anchors === 0 && dom.fs === 0 && dom.iframes === 0 && p.errs.length === 0;
    return [ok, `files=${files.length} external=${JSON.stringify(external)} ${JSON.stringify(dom)} errors=${p.errs.join('|')}`];
  },
  async E16() { // (T16, QA 12) daily basket once per UTC day (?day=), 2× rewarded path, equal "Claim", lenient streak strip
    const base = { daily: { lastBasketDay: '2026-12-11', loginStreak: 3, lastSeenDay: '2026-12-11' } };
    const p = await open({ init: adSave(base) });
    await hookReady(p); await step(p, 2);
    const strip = () => p.evaluate(() => [...document.querySelectorAll('#basketStrip .hr-day')].filter((e) => e.classList.contains('on')).length);
    const open1 = await p.evaluate(() => ({ basket: !!document.getElementById('basketPanel'), calls: window.__hr.sdk.calls.slice(), bar: getComputedStyle(document.getElementById('readyBar')).display }));
    const s1 = await strip();
    const claim = await box(p, 'basketClaim'), ad = await box(p, 'basketAd');
    await snap(p, `basket_1280x720.png`);
    // the press on the canvas does nothing while the basket is open
    await p.keyboard.down('Space'); await step(p, 10); await p.keyboard.up('Space'); await step(p, 2);
    const blocked = await p.evaluate(() => window.__hr.game.state);
    const c0 = await p.evaluate(() => window.__hr.game.coins);
    const amount = Number((await p.textContent('#basketCoins')).replace('+', ''));
    await p.click('#basketAd'); await p.waitForTimeout(700);
    const after = await p.evaluate(() => ({ coins: window.__hr.game.coins, basket: !!document.getElementById('basketPanel'), toast: document.getElementById('toast')?.textContent, stored: JSON.parse(localStorage.getItem('haulerang_save_v1')).daily, calls: window.__hr.sdk.calls.slice(-6) }));
    await p.reload(); await hookReady(p); await step(p, 2);
    const again = await p.evaluate(() => !!document.getElementById('basketPanel'));
    await p.ctx.close();
    // two days later (one missed): 4 → 4 cells (lose one, gain today); 1× path
    const q = await open({ query: DEFAULT_QUERY.replace('day=2026-12-12', 'day=2026-12-14'), init: adSave({ daily: { lastBasketDay: '2026-12-12', loginStreak: 4, lastSeenDay: '2026-12-12' } }) });
    await hookReady(q); await step(q, 2);
    const s2 = await q.evaluate(() => [...document.querySelectorAll('#basketStrip .hr-day')].filter((e) => e.classList.contains('on')).length);
    const qa = Number((await q.textContent('#basketCoins')).replace('+', '')), q0 = await q.evaluate(() => window.__hr.game.coins);
    await q.click('#basketClaim');
    const q1 = await q.evaluate(() => ({ coins: window.__hr.game.coins, calls: window.__hr.sdk.calls.slice(-2), state: window.__hr.game.state }));
    await q.ctx.close();
    const ok = open1.basket && !open1.calls.includes('gameplayStart') && open1.bar === 'none' && s1 === 4 && same(claim, ad) && ad.svg && /Ad/.test(ad.text) && blocked === 'READY'
      && after.coins === c0 + 2 * amount && !after.basket && /Basket: \+/.test(after.toast) && after.stored.lastBasketDay === '2026-12-12' && after.calls.includes('gameplayStart') && !again
      && s2 === 4 && q1.coins === q0 + qa && JSON.stringify(q1.calls) === '["loadingStop","gameplayStart"]' && p.errs.length === 0 && q.errs.length === 0;
    return [ok, `day1 strip=${s1} equal=${same(claim, ad)} blocked=${blocked} 2×: ${c0}+2×${amount}=${after.coins} toast=${after.toast} reload basket=${again} · day3 strip=${s2} 1×: ${q0}+${qa}=${q1.coins} calls=${q1.calls} errors=${p.errs.concat(q.errs).join('|')}`];
  },
  async E23() { // (T16, QA 12) orders: a miss never completes a catch order; the catch completes it → toast + saved + paid once; panel + reroll (the 2nd order is acorn1: since E15's clusters one throw fills apples8)
    const orders = { day: '2026-12-12', rerolledToday: false, active: [{ id: 'catches10', progress: 9, done: false, claimed: false }, { id: 'acorn1', progress: 0, done: false, claimed: false }, { id: 'runBank800', progress: 0, done: false, claimed: false }] };
    const p = await open({ init: adSave({ orders }) });
    await hookReady(p); await step(p, 2);
    await throwAnd(p, 'near');
    const miss = await p.evaluate(() => window.__hr.save.data.orders.active[0]);
    await p.click('#btnAgain'); await step(p, 2);
    const c0 = await p.evaluate(() => window.__hr.game.coins);
    const g = await throwAnd(p, 'catch');
    const st = await p.evaluate(() => ({ toast: document.getElementById('toast')?.textContent ?? null, coins: window.__hr.game.coins, bank: window.__hr.game.lastBank?.bank ?? 0, stored: JSON.parse(localStorage.getItem('haulerang_save_v1')).orders.active[0], btn: document.getElementById('ordersBtn').textContent }));
    await p.click('#ordersBtn'); await step(p, 1);
    const panel = await p.evaluate(() => ({ rows: document.querySelectorAll('#ordersPanel .hr-order').length, done: document.querySelectorAll('#ordersPanel .hr-order.done').length, calls: window.__hr.sdk.calls.slice(-1) }));
    await snap(p, `orders_1280x720.png`);
    const fit = await modalCheck(p, 'ORDERS', '#ordersPanel', 1280, 720);
    await p.click('#btnReroll'); await step(p, 1);
    const rr = await p.evaluate(() => ({ ids: window.__hr.save.data.orders.active.map((a) => a.id), used: document.getElementById('btnReroll').disabled }));
    await p.click('#btnOrdersBack'); await step(p, 1);
    const back = await p.evaluate(() => ({ calls: window.__hr.sdk.calls.slice(-1), state: window.__hr.game.state, midgame: window.__hr.sdk.calls.includes('requestAd:midgame') }));
    await p.ctx.close();
    const pay = st.coins - c0 - st.bank;
    const ok = miss.progress === 9 && !miss.done && g.state === 'READY' && /Order done: \+\d+/.test(st.toast ?? '') && st.stored.done && st.stored.claimed && pay > 0 && /1\/3/.test(st.btn)
      && panel.rows === 3 && panel.done === 1 && panel.calls[0] === 'gameplayStop' && fit.length === 0 && rr.ids[0] === 'catches10' && !rr.ids.slice(1).includes('acorn1') && rr.used
      && back.calls[0] === 'gameplayStart' && !back.midgame && p.errs.length === 0;
    return [ok, `after miss=${JSON.stringify(miss)} catch toast="${st.toast}" order pay=${pay} stored=${JSON.stringify(st.stored)} btn="${st.btn}" panel=${JSON.stringify(panel)} fit=${fit} reroll=${JSON.stringify(rr)} back=${JSON.stringify(back)} errors=${p.errs.join('|')}`];
  },
  async E15() { // arrival ghost: visible in RETURN only, predicts the real arrival height within ±10 px (QA 3)
    const p = await open({ init: seasonedSave });
    await hookReady(p); await step(p, 2);
    await holdSpace(p, 36);
    let g = await G(p), n = 0, outGhost = false, maxErrTicks = 0;
    const ghosts = [];
    while (g.state === 'FLIGHT' && n++ < 2000) {
      await step(p, 1); g = await G(p);
      if (g.phase === 'OUT' && g.ghostDrawn) outGhost = true;
      if (g.phase === 'RETURN' && g.ghost && g.ghost.arrived) ghosts.push(g.ghost.arrivalY);
      if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 0) break;
    }
    const arrival = g.y;
    const errs = ghosts.map((y) => Math.abs(y - arrival)); maxErrTicks = Math.max(0, ...errs);
    await p.ctx.close();
    const ok = ghosts.length >= 5 && maxErrTicks <= 10 && !outGhost && p.errs.length === 0;
    return [ok, `ghost samples=${ghosts.length} arrival y=${arrival?.toFixed(1)} max |ghost − arrival|=${maxErrTicks.toFixed(2)} px ghostInOut=${outGhost} errors=${p.errs.join('|')}`];
  },
  async E14m1() { // (M1 part of E14) HUD numbers ≥ 24 px and body ≥ 18 px on screen at 821×462; screenshots
    const p = await open({ viewport: { width: 821, height: 462 } });
    await hookReady(p); await step(p, 2);
    const px = await p.evaluate(() => window.__hr.render.hudPx);
    await snap(p, `m1_ready_821x462.png`);
    await holdSpace(p, 36); await step(p, 120);
    await snap(p, `m1_flight_821x462.png`);
    const big = await open({ viewport: { width: 1920, height: 1080 } });
    await hookReady(big); await step(big, 2); await holdSpace(big, 36); await step(big, 160);
    await snap(big, `m1_flight_1920x1080.png`);
    await p.ctx.close(); await big.ctx.close();
    const ok = px.number >= 24 && px.body >= 18 && p.errs.length === 0 && big.errs.length === 0;
    return [ok, `821x462: number ${px.number.toFixed(1)} px, body ${px.body.toFixed(1)} px errors=${p.errs.concat(big.errs).join('|')}`];
  },
  async E24m1() { // (M1 frame budget) real RAF at 1920×1080, a 20 s scripted session: render ≤ 8 ms per frame on average
    const p = await open({ viewport: { width: 1920, height: 1080 }, query: 'nosdk=1&test=1&seed=7&day=2026-12-12' });
    await hookReady(p);
    await p.evaluate(() => window.__hr.render.resetPerf());
    const t0 = Date.now(); let throws = 0;
    while (Date.now() - t0 < 20000) {
      const s = await p.evaluate(() => window.__hr.game.state);
      if (s === 'READY') { await p.keyboard.down('Space'); await p.waitForTimeout(600); await p.keyboard.up('Space'); throws++; }
      else if (s === 'FLIGHT') { const t = await p.evaluate(() => window.__hr.game.ticksToHand); if (t !== null && t < 3) await p.keyboard.press('Space'); }
      else if (s === 'RUN_SUMMARY') await p.click('#btnAgain');
      await p.waitForTimeout(50);
    }
    const perf = await p.evaluate(() => window.__hr.render.perf);
    await p.ctx.close();
    const ok = perf.frames > 300 && perf.avgMs <= 8 && p.errs.length === 0;
    return [ok, `frames=${perf.frames} avg render ${perf.avgMs.toFixed(2)} ms max ${perf.maxMs.toFixed(1)} ms throws=${throws} errors=${p.errs.join('|')}`];
  },
  async E21() { // (T09) canvas context loss → offscreen caches rebuilt, pixel samples match the biome palette
    const p = await open();
    await hookReady(p); await step(p, 2);
    const sample = () => p.evaluate(() => { const c = document.getElementById('stage'); const d = c.getContext('2d').getImageData(Math.floor(c.width / 2), 1, 1, 1).data; return [d[0], d[1], d[2]]; });
    const before = await sample(); const r0 = await p.evaluate(() => window.__hr.render.cacheRebuilds);
    await p.evaluate(() => { const c = document.getElementById('stage'); c.dispatchEvent(new Event('contextlost', { cancelable: true })); });
    await step(p, 3);
    await p.evaluate(() => { const c = document.getElementById('stage'); c.dispatchEvent(new Event('contextrestored')); });
    await step(p, 3);
    const after = await sample(); const r1 = await p.evaluate(() => window.__hr.render.cacheRebuilds);
    // a visibility round trip rebuilds them again
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await step(p, 3);
    const r2 = await p.evaluate(() => window.__hr.render.cacheRebuilds);
    await snap(p, `e21_after_restore_1280x720.png`);
    await p.ctx.close();
    const orchardTop = [0x1f, 0x86, 0xea];
    const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 6);
    const ok = close(after, before) && close(after, orchardTop) && r1 > r0 && r2 > r1 && p.errs.length === 0;
    return [ok, `sky before=${before} after=${after} palette=${orchardTop} rebuilds ${r0}→${r1}→${r2} errors=${p.errs.join('|')}`];
  },
  async E21b() { // (T09) biome screenshots at 1920×1080 and 821×462 with a full haul stack; render ≤ 8 ms avg with it
    const all = () => { localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 500, throwsTotal: 40, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, bestM: 2700, relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'], hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); };
    const haul = ['apple', 'pear', 'apple', 'melon', 'gem', 'apple', 'relic', 'pear', 'goldenAcorn', 'apple', 'gem', 'melon', 'apple', 'pear'];
    const scenes = [['biome1', 60], ['biome2', 200], ['biome3', 500], ['biome4', 1000], ['biome5', 1800], ['biome6', 2700]];
    const out = []; let perf = null; const errs = [];
    for (const vp of [{ width: 1920, height: 1080 }, { width: 821, height: 462 }]) {
      const p = await open({ viewport: vp, init: all });
      await hookReady(p); await step(p, 2);
      for (const [name, m] of scenes) {
        await p.evaluate(([mm, h]) => window.__hr.render.stage({ m: mm, haul: h, trail: 'rainbow' }), [m, haul]);
        await snap(p, `${name}_${vp.width}x${vp.height}.png`);
        out.push(`${name}@${vp.width}`);
      }
      if (vp.width === 1920) {
        // one redraw per animation frame (a synchronous burst of hundreds of draws never flushes the canvas and is not
        // what a player's browser does); 30 warm-up frames, then 180 measured
        const frames = async (n) => p.evaluate(async (k) => { for (let i = 0; i < k; i++) { window.__hr.render.redraw(); await new Promise((r) => requestAnimationFrame(r)); } }, n);
        await frames(30);
        await p.evaluate(() => window.__hr.render.resetPerf());
        await frames(180);
        perf = await p.evaluate(() => window.__hr.render.perf);
      }
      errs.push(...p.errs); await p.ctx.close();
    }
    const ok = perf && perf.frames >= 180 && perf.avgMs <= 8 && errs.length === 0;
    return [ok, `shots=${out.length} full-stack render avg ${perf?.avgMs.toFixed(2)} ms max ${perf?.maxMs.toFixed(1)} ms over ${perf?.frames} frames errors=${errs.join('|')}`];
  },
  async E12() { // (T10, QA 15/16) mute: SDK muteAudio wins over the toggle; toggle persists; ad mute only adStarted→done
    const A = (p) => p.evaluate(() => { const a = window.__hr.audio; return { muted: a.muted, src: a.sources, state: a.state, gain: a.gain, btn: document.getElementById('muteBtn')?.dataset.muted }; });
    const settle = (p) => p.waitForTimeout(250);
    // 1) ?muteAudio=true: toggling the in-game sound on (key and button) never unmutes
    const p = await open({ query: DEFAULT_QUERY + '&muteAudio=true' });
    await hookReady(p);
    await p.keyboard.press('KeyM'); await p.keyboard.press('KeyM'); await settle(p);
    const sdk1 = await A(p);
    await p.click('#muteBtn'); await p.click('#muteBtn'); await settle(p);
    const sdk2 = await A(p);
    const st = await p.evaluate(() => window.__hr.game.state);
    await p.ctx.close();
    // 2) no SDK mute: the toggle mutes/unmutes (gain), persists across a reload
    const q = await open({ query: DEFAULT_QUERY });
    await hookReady(q);
    await q.keyboard.press('KeyM'); await settle(q);
    const off = await A(q);
    await q.click('#muteBtn'); await settle(q);
    const on = await A(q);
    // ad: muted only between adStarted and the end (stub, ?adfast=1), gain back afterwards
    await q.evaluate(() => window.__hr.audio.testAd());
    const mid = []; for (let i = 0; i < 8; i++) { await q.waitForTimeout(70); mid.push((await A(q)).src.ad); }
    await q.waitForTimeout(600); await settle(q);
    const adLog = await q.evaluate(() => window.__hr.audio.adLog);
    const after = await A(q);
    await q.click('#muteBtn'); await settle(q);
    await q.reload(); await hookReady(q);
    const reloaded = await A(q);
    await snap(q, `e12_muted_1280x720.png`);
    await q.ctx.close();
    const ok = sdk1.muted && sdk1.src.sdk && !sdk1.src.user && sdk1.gain !== null && sdk1.gain < 0.01 && sdk1.btn === '1'
      && sdk2.muted && sdk2.gain < 0.01 && sdk2.btn === '1' && st === 'READY'
      && off.muted && off.src.user && off.gain < 0.01 && !on.muted && on.gain > 0.7 && on.btn === '0'
      && JSON.stringify(adLog) === '[["requested",false],["started",true],["finished",false]]' && mid.includes(true) && !after.muted && after.gain > 0.7
      && reloaded.src.user && reloaded.muted && reloaded.btn === '1' && p.errs.length === 0 && q.errs.length === 0;
    return [ok, `sdk-muted: ${JSON.stringify(sdk1)} → after button ${JSON.stringify(sdk2)} state=${st} · toggle: off gain=${off.gain?.toFixed(3)} on gain=${on.gain?.toFixed(3)} · ad=${JSON.stringify(adLog)} mid=${mid.map(Number).join('')} after gain=${after.gain?.toFixed(3)} · reload user=${reloaded.src.user} errors=${p.errs.concat(q.errs).join('|')}`];
  },
  async E12b() { // (T10) iOS-like user agent: a suspended AudioContext resumes on touchend
    const ctx = await newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
    await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${BASE}?${DEFAULT_QUERY}&device=mobile`);
    await hookReady(p);
    const s0 = await p.evaluate(() => window.__hr.audio.state);
    await p.touchscreen.tap(420, 200); await p.waitForTimeout(150);
    const s1 = await p.evaluate(() => window.__hr.audio.state);
    await p.evaluate(() => window.__hr.audio.suspend()); await p.waitForTimeout(100);
    const s2 = await p.evaluate(() => window.__hr.audio.state);
    await p.touchscreen.tap(420, 200); await p.waitForTimeout(150);
    const s3 = await p.evaluate(() => window.__hr.audio.state);
    await ctx.close();
    const ok = s0 === 'none' && s1 === 'running' && s2 === 'suspended' && s3 === 'running' && errs.length === 0;
    return [ok, `before=${s0} first touch=${s1} suspended=${s2} touchend=${s3} errors=${errs.join('|')}`];
  },
  async E03() { // keys / scroll / context menu (T03 stub of E03; QA row 11): Space/arrows never scroll, right-click shows no
    // menu, Escape is not bound, AZERTY code mapping, the held button reaches the tick input, P pauses the loop
    const p = await open({ init: () => { document.addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.style.height = '4000px'; document.body.appendChild(d); }); } });
    await hookReady(p);
    await p.mouse.move(640, 360);
    const scroll0 = await p.evaluate(() => [window.scrollY, document.scrollingElement.scrollTop]);
    for (const k of ['Space', 'ArrowDown', 'PageDown', 'ArrowUp']) { await p.keyboard.press(k); }
    await p.mouse.wheel(0, 0);
    const scroll1 = await p.evaluate(() => [window.scrollY, document.scrollingElement.scrollTop]);
    const prevented = await p.evaluate(() => {
      const fire = (type, init) => { const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }); window.dispatchEvent(e); return e.defaultPrevented; };
      const cm = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 640, clientY: 360 });
      document.getElementById('stage').dispatchEvent(cm);
      return { space: fire('keydown', { code: 'Space', key: ' ' }), down: fire('keydown', { code: 'ArrowDown', key: 'ArrowDown' }), escape: fire('keydown', { code: 'Escape', key: 'Escape' }), ctxMenu: cm.defaultPrevented };
    });
    await p.evaluate(() => { const f = (code, key) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); f('Escape', 'Escape'); f('Semicolon', 'm'); f('KeyM', ','); f('KeyW', 'w'); });
    const actions = await p.evaluate(() => window.__hr.input.actions);
    // let go of the synthetic Space first (it had no keyup), or the mouse press is not a new edge
    await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true })); });
    await step(p, 2);
    // the one button: mouse down on the play area for 20 ticks, then up → tick log shows press, held, release
    await p.mouse.down(); await p.evaluate(() => window.__hr.step(20)); await p.mouse.up(); await p.evaluate(() => window.__hr.step(3));
    const log = await p.evaluate(() => window.__hr.input.log.map((x) => `${+x.pressed}${+x.released}${+x.down}`).join(''));
    const t0 = await p.evaluate(() => window.__hr.ticks);
    await p.keyboard.press('KeyP');
    const pausedTicks = await p.evaluate(() => { window.__hr.step(10); return window.__hr.ticks; });
    const calls = await p.evaluate(() => window.__hr.sdk.calls);
    await snap(p, `input_e03_1280x720.png`);
    await p.ctx.close();
    const pressedIdx = log.indexOf('101'), heldRun = (log.match(/001/g) || []).length, released = log.includes('010');
    const ok = scroll1.every((v) => v === 0) && scroll0.every((v) => v === 0) && prevented.space && prevented.down && !prevented.escape && prevented.ctxMenu
      && JSON.stringify(actions) === '["mute"]' && pressedIdx >= 0 && heldRun >= 15 && released && pausedTicks === t0 && calls.includes('gameplayStop') && p.errs.length === 0;
    return [ok, `scroll=${scroll1} prevented=${JSON.stringify(prevented)} actions=${JSON.stringify(actions)} press@${pressedIdx} held=${heldRun} released=${released} pause: ticks ${t0}→${pausedTicks}, gameplayStop=${calls.includes('gameplayStop')} errors=${p.errs.join('|')}`];
  },
  async E20s() { // stub SDK boot: call order, read-before-write save, flags reach the adapter (QA rows 9, 10, 17)
    const p = await open({ query: DEFAULT_QUERY + '&muteAudio=true&device=mobile', init: () => localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 42, relics: ['kite', 'bell'] })) });
    await hookReady(p);
    const r = await p.evaluate(async () => {
      const h = window.__hr;
      const before = h.sdk.calls;
      const ad = await h.sdk.requestAd('rewarded');
      const happy = [h.sdk.happytime('pb'), h.sdk.happytime('relic1'), h.sdk.happytime('relic3'), h.sdk.happytime('relic3')];
      h.save.setCoins(43); h.save.flush();
      return { env: h.env, day: h.day, calls: before, ad, happy, mute: h.sdk.muteAudio, device: h.sdk.deviceType, kind: h.save.kind, coins: h.save.data.coins, stored: JSON.parse(localStorage.getItem('haulerang_save_v1')).coins };
    });
    await p.ctx.close();
    const order = ['loadingStart', 'init:stub', 'completion:40', 'loadingStop', 'gameplayStart'];
    const ok = JSON.stringify(r.calls) === JSON.stringify(order) && r.env === 'stub' && r.day === '2026-12-12' && r.ad[0] === true && JSON.stringify(r.happy) === '[false,false,true,false]'
      && r.mute === true && r.device === 'mobile' && r.kind === 'localStorage' && r.coins === 43 && r.stored === 43 && p.errs.length === 0;
    return [ok, `calls=${r.calls.join(',')} env=${r.env} day=${r.day} ad=${r.ad} happy=${r.happy} mute=${r.mute} device=${r.device} backend=${r.kind} coins=${r.stored} errors=${p.errs.join('|')}`];
  },
  async E20() { // real CrazyGames SDK v3 in 'local' mode (needs network to sdk.crazygames.com): call order, Data module, demo ad (QA 9, 18, 19)
    const p = await open({ query: 'test=1', sdk: 'real' });
    const loaded = await p.waitForFunction(() => window.__hr && window.__hr.booted, null, { timeout: 25000 }).then(() => true, () => false);
    if (!loaded) { const env = await p.evaluate(() => typeof window.CrazyGames); await p.ctx.close(); return [false, `boot did not finish (CrazyGames=${env}) errors=${p.errs.join('|')}`]; }
    const r = await p.evaluate(async () => {
      const h = window.__hr;
      const boot = h.sdk.calls;
      const ad = await Promise.race([h.sdk.requestAd('rewarded'), new Promise((ok) => setTimeout(() => ok(['pending']), 40000))]);
      h.sdk.happytime('pb');
      return { env: h.env, boot, ad, kind: h.save.kind, all: h.sdk.calls };
    });
    // T14: play → Workshop (gameplayStop) → rewarded Tailwind → back (gameplayStart), real RAF
    let flow = [];
    if (r.env === 'local') {
      await p.keyboard.down('Space'); await p.waitForTimeout(600); await p.keyboard.up('Space');
      // a fresh save's first throws are assist-caught: back on READY the Workshop button ends the run (gameplayStop)
      await p.waitForFunction(() => ['READY', 'RUN_SUMMARY'].includes(window.__hr.game.state) && window.__hr.save.data.throwsTotal > 0, null, { timeout: 20000 }).catch(() => undefined);
      // (the real SDK throttles gameplay calls closer than 1 s apart)
      if (await p.evaluate(() => window.__hr.game.state === 'RUN_SUMMARY')) { await p.waitForTimeout(1200); await p.click('#btnAgain'); await p.waitForTimeout(1200); }
      const mark = await p.evaluate(() => window.__hr.sdk.calls.length);
      await p.click('#workshopBtn');
      await p.click('#tailwindAd');
      await p.waitForFunction(() => window.__hr.ads.state === 'IDLE' && window.__hr.ads.log.length > 0, null, { timeout: 40000 }).catch(() => undefined);
      await p.click('#btnBack');
      flow = await p.evaluate((m) => window.__hr.sdk.calls.slice(m), mark);
    }
    await p.ctx.close();
    if (r.env !== 'local') return [r.env === 'stub' && /init:stub/.test(r.boot.join()), `SKIPPED: real SDK unreachable or not local (env=${r.env}), boot fell back cleanly: ${r.boot.join(',')}`];
    const order = ['loadingStart', 'init:local', 'data.getItem', 'loadingStop', 'gameplayStart'];
    const adLog = r.all.slice(r.all.indexOf('requestAd:rewarded'));
    const idx = (k, from = 0) => flow.indexOf(k, from);
    const iStop = flow.lastIndexOf('gameplayStop', idx('requestAd:rewarded')), iReq = idx('requestAd:rewarded'), iSt = idx('adStarted', iReq), iFin = idx('adFinished', iSt), iStart = idx('gameplayStart', iFin);
    const flowOk = iStop >= 0 && iStop < iReq && iReq < iSt && iSt < iFin && iFin < iStart;
    const ok = JSON.stringify(r.boot) === JSON.stringify(order) && r.kind === 'sdk' && adLog[0] === 'requestAd:rewarded' && r.all.includes('happytime:refused:pb') && !r.all.includes('happytime') && flowOk && p.errs.length === 0;
    return [ok, `env=${r.env} boot=${r.boot.join(',')} backend=${r.kind} ad=${JSON.stringify(r.ad)} adLog=${adLog.join(',')} play→ad flow=${flow.join(',')} errors=${p.errs.join('|')}`];
  },
};
/** E28: the run event's READY banner (every kind, EN/KO) keeps clear of the HUD, after a catch too (streak, free-save
 *  chip, goal card and session chip all up); a throw carries the event and the chain event pays through the real path */
function e28(vw, vh, mobile) {
  return async () => {
    const tag = `${vw}x${vh}`, bad = [];
    const query = DEFAULT_QUERY + (mobile ? '&device=mobile' : '');
    // every canvas string, so the compact chip's words can be checked
    const spy = `window.__txt = new Set(); { const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__txt.add(String(s)); return o.call(this, s, ...a); }; }`;
    for (const locale of ['en', 'ko']) {
      const p = await open({ query, viewport: { width: vw, height: vh }, init: `${adSave({ runsTotal: 2, settings: { locale } })}\n${spy}` });
      await hookReady(p); await step(p, 2);
      const armed = await p.evaluate(() => window.__hr.game.event);
      if (armed?.id !== 'gold' || armed.left !== 3) bad.push(`${locale} third run not armed: ${JSON.stringify(armed)}`);
      const check = async (label) => {
        for (const id of ['gold', 'wind', 'chain']) {
          await p.evaluate((i) => { window.__hr.game.setEvent(i); window.__txt.clear(); window.__hr.step(1); }, id);
          const boxes = await p.evaluate(() => window.__hr.render.hudBoxes.map((b) => b.id));
          if (!boxes.includes('event')) bad.push(`${locale} ${label} ${id}: no banner (${boxes})`);
          // one compact line: the event's name, its effect and the throws left, under the journey bar
          const line = await p.evaluate(() => {
            const b = window.__hr.render.hudBoxes.find((x) => x.id === 'event'), k = document.getElementById('stage').getBoundingClientRect().height / 720;
            const banner = window.__hr.game.eventBanner, left = window.__hr.game.event.left;
            return { title: banner.title, text: [...window.__txt].find((s) => s.startsWith(banner.title)) ?? null, left: String(left), h: b ? Math.round(b.h / k) : null };
          });
          const fx = { gold: /×2/, wind: /more rings|고리·별 증가/, chain: /\+\d+/ }[id];
          if (!line.text || !fx.test(line.text) || !new RegExp(`${line.left} left|${line.left}번 남음`).test(line.text) || line.h > 34) bad.push(`${locale} ${label} ${id}: chip ${JSON.stringify(line)}`);
          bad.push(...await hudCheck(p, `${locale} ${label} ${id}`, vw, vh));
          await snap(p, `qa/event_${id}_${locale}_${label}_${tag}.jpg`, { type: 'jpeg', quality: 72 });
        }
      };
      await check('ready');
      await p.evaluate(() => window.__hr.game.setEvent('chain'));
      const g = await throwAnd(p, 'catch');
      const after = await p.evaluate(() => ({ e: window.__hr.game.event, streak: window.__hr.game.streak }));
      if (g.state !== 'READY' || after.streak !== 1 || after.e?.left !== 2 || after.e.catches !== 1) bad.push(`${locale} after catch ${g.state} ${JSON.stringify(after)}`);
      await check('streak');
      await p.evaluate(() => window.__hr.game.setEvent('gold'));
      await p.keyboard.down('Space'); await step(p, 30); await p.keyboard.up('Space'); await step(p, 20);
      const flown = await p.evaluate(() => window.__hr.game.throwEvent);
      if (flown !== 'gold') bad.push(`${locale} throw event ${flown}`);
      bad.push(...await hudCheck(p, `${locale} OUT gold`, vw, vh));
      await p.evaluate(() => window.__hr.render.stage({ m: 90 }));
      await snap(p, `qa/event_flight_${locale}_${tag}.jpg`, { type: 'jpeg', quality: 72 });
      if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
      await p.ctx.close();
    }
    return [bad.length === 0, bad.length ? bad.join('; ') : `banner clear of the HUD: 3 kinds × 2 states × en/ko at ${tag}${mobile ? ' mobile' : ''}`];
  };
}
cases['E28e_821x462'] = e28(821, 462, false);
cases['E28e_844x390m'] = e28(844, 390, true);
cases['E28e_1920x1080'] = e28(1920, 1080, false);
for (const [w, h] of QA_SIZES) cases[`E14_${w}x${h}`] = e14(w, h);
for (const [name, m] of [['biome1', 60], ['biome2', 200], ['biome3', 500], ['biome4', 1000], ['biome5', 1800], ['biome6', 2700]]) cases[`E24_${name}`] = e24(name, m);

// UPU benchmark 3 item 1: "TAP TO EVOLVE!" only on a card the wallet just reached; buying pops it and Pip says a line
const e57 = (vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`;
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + (mobile ? '&device=mobile' : ''),
    init: `localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 50, throwsTotal: 20, runsTotal: 3, upgrades: { arm: 2, twist: 1 }, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] }))})` });
  await hookReady(p); await step(p, 2);
  const tags = () => p.evaluate(() => [...document.querySelectorAll('.hr-evolve')].map((c) => c.id).sort());
  await p.click('#workshopBtn'); await step(p, 2);
  const before = await tags(); // Grip (48) was affordable at boot; the rest are locked or too dear
  if (before.length) bad.push(`already affordable cards speak: ${before}`);
  await p.click('#btnBack'); await step(p, 2);
  await p.evaluate(() => window.__hr.save.setCoins(400));
  await p.click('#workshopBtn'); await step(p, 2);
  const after = await tags();
  if (after.join() !== 'card_arm,card_twist') bad.push(`newly affordable: ${after}`);
  await snap(p, `e57_cue_${tag}.png`);
  await p.click('#buy_twist'); await p.waitForSelector('#buyQuip', { timeout: 2000 });
  const pop = await p.evaluate(() => ({ quip: document.getElementById('buyQuip').textContent, burst: !!document.querySelector('#card_twist .hr-burst') }));
  if (!pop.burst || !pop.quip.startsWith('Pip')) bad.push(`purchase ${JSON.stringify(pop)}`);
  await p.click('#btnBack'); await step(p, 2);
  await p.click('#workshopBtn'); await step(p, 2);
  if ((await tags()).length) bad.push('a seen card speaks again');
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `cue on newly affordable cards only, gone once seen, Pip line on buy (${tag})`];
};
cases['E57_1280x720'] = e57(1280, 720, false, 'en-US');
cases['E57_390x844m'] = e57(390, 844, true, 'ko-KR');

// UPU benchmark 3 item 3: three card colours, "now → next" on every card (MAX at the top), no scroll, tappable buttons
const e58 = (vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`, portrait = vh > vw;
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + (mobile ? '&device=mobile' : ''),
    init: `localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 500, throwsTotal: 20, runsTotal: 3, upgrades: { arm: 2, twist: 1, grip: 1, aerofoil: 1, snag: 10 }, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] }))})` });
  await hookReady(p); await step(p, 2);
  await p.click('#workshopBtn'); await step(p, 2);
  const look = () => p.evaluate(() => {
    const w = document.getElementById('workshop'), r = w.getBoundingClientRect(), cards = [...w.querySelectorAll('.hr-card')];
    return {
      cats: cards.map((c) => c.dataset.cat), colours: new Set(cards.map((c) => getComputedStyle(c).borderTopColor)).size,
      lines: cards.map((c) => c.querySelector('.hr-now').textContent),
      over: [...w.querySelectorAll('.hr-card, .hr-group, .hr-ws-head')].filter((c) => c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1).map((c) => c.id || c.className),
      scroll: w.scrollHeight - w.clientHeight, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      font: Math.min(...[...w.querySelectorAll('b, span, button, .hr-now')].filter((x) => x.textContent.trim() && x.offsetParent).map((x) => parseFloat(getComputedStyle(x).fontSize))),
      tap: Math.min(...[...w.querySelectorAll('.hr-buy, .hr-tab')].map((b) => b.getBoundingClientRect().height)),
    };
  });
  const fits = (f, name) => {
    // a phone on its side keeps the Workshop's older small print (the Tailwind pair is 1.75em = 10.1 px at 390 high)
    if (f.over.length || f.scroll > 1 || !f.inside || f.font < (vh < 420 && !portrait ? 10 : 11.5)) bad.push(`${name} fit ${JSON.stringify({ over: f.over, scroll: f.scroll, inside: f.inside, font: f.font })}`);
    if (portrait && f.tap < 44) bad.push(`${name} tap target ${f.tap}`);
  };
  const up = await look(); fits(up, 'upgrades');
  if (up.cats.join() !== 'throw,throw,catch,catch,haul,haul' || up.colours !== 3) bad.push(`colours ${up.cats} ${up.colours}`);
  if (!up.lines[0].includes('→') || !(locale.startsWith('ko') ? /최대/ : /MAX/).test(up.lines[4])) bad.push(`preview ${JSON.stringify(up.lines)}`);
  await p.waitForTimeout(250); // past the panel's fade-in
  await snap(p, `e58_upgrades_${tag}.png`);
  await p.click('#tab_perks'); await step(p, 1);
  const perks = await look(); fits(perks, 'perks');
  if (perks.colours !== 3 || !perks.lines.every((l) => /x\d\.\d\d → x\d\.\d\d/.test(l))) bad.push(`perks ${perks.colours} ${JSON.stringify(perks.lines)}`);
  await snap(p, `e58_perks_${tag}.png`);
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `three colours, now → next, no scroll (${tag})`];
};
cases['E58_1280x720'] = e58(1280, 720, false, 'en-US');
cases['E58_800x450'] = e58(800, 450, false, 'en-US');
cases['E58_844x390m'] = e58(844, 390, true, 'ko-KR');
cases['E58_390x844m'] = e58(390, 844, true, 'ko-KR');

// UPU benchmark 3 item 4: BEST is drawn from the first READY frame; the first Run Summary is clean (no FIRST FLIGHT! / journey badges)
const e59 = (vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`;
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + (mobile ? '&device=mobile' : '') });
  await hookReady(p); await step(p, 1);
  bad.push(...await hudCheck(p, 'first frame', vw, vh));
  const ids = await p.evaluate(() => window.__hr.render.hudBoxes.map((r) => r.id));
  if (!ids.includes('best')) bad.push(`no BEST on the first frame: ${ids}`);
  await snap(p, `e59_ready_${tag}.png`);
  const title = () => p.evaluate(() => {
    const h = document.querySelector('#summary h2'), panel = document.getElementById('summary'), r = panel.getBoundingClientRect();
    return { first: document.getElementById('sumFirst')?.textContent ?? null, way: document.getElementById('sumWay')?.textContent ?? null,
      over: h.scrollWidth > h.clientWidth + 1, scroll: panel.scrollHeight - panel.clientHeight, inside: r.top >= 0 && r.bottom <= innerHeight + 0.5,
      // the corner chips may not sit on the title or the session note
      hits: (() => { const g = document.createRange(); g.selectNodeContents(h.firstChild); const text = [...g.getClientRects(), ...(document.getElementById('sumSession')?.getClientRects() ?? [])];
        return ['sumFirst', 'sumWay'].filter((id) => { const t = document.getElementById(id)?.getBoundingClientRect(); return t && text.some((a) => a.left < t.right - 1 && t.left < a.right - 1 && a.top < t.bottom - 2 && t.top < a.bottom - 2); }); })(),
      covered: [...document.querySelectorAll('.hr-toast')].some((x) => { const a = x.getBoundingClientRect(), b = h.getBoundingClientRect(); return a.height > 0 && a.top < b.bottom && a.bottom > b.top; }) };
  });
  // throw and never tap to catch: the first throw is assisted, and its catch opens the first Run Summary
  let state = (await G(p)).state;
  for (let i = 0; i < 400 && state !== 'RUN_SUMMARY'; i++) {
    if (state === 'READY') await p.keyboard.press('Space');
    await step(p, 60); state = (await G(p)).state;
  }
  if (state !== 'RUN_SUMMARY') bad.push(`state ${state}`);
  else {
    await p.waitForTimeout(250);
    const a = await title();
    if (a.first !== null || a.way !== null || a.over || a.scroll > 1 || !a.inside || a.covered || a.hits.length) bad.push(`first summary ${JSON.stringify(a)}`);
    await snap(p, `e59_summary_${tag}.png`);
  }
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `BEST from the first frame, a clean first Run Summary (${tag})`];
};
cases['E59_1280x720'] = e59(1280, 720, false, 'en-US');
cases['E59_800x450'] = e59(800, 450, false, 'en-US');
cases['E59_844x390m'] = e59(844, 390, true, 'ko-KR');
cases['E59_390x844m'] = e59(390, 844, true, 'ko-KR');

// 2026-12-30 feedback: the GOOD / PERFECT zone on the glove agrees with the sim's window, and catches in a row show ×2, ×3
const e60 = (vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`, ko = locale.startsWith('ko');
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + (mobile ? '&device=mobile' : '') });
  await hookReady(p); await step(p, 1);
  const look = () => p.evaluate(() => { const g = window.__hr.game; return { state: g.state, phase: g.phase, ttH: g.ticksToHand, zone: g.catchZone, combo: g.comboText, run: g.run }; });
  const combos = [], homes = [];
  let shot = 0;
  // throws 1–3 catch themselves (assist): three in a row
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 100 && (await look()).state === 'CAUGHT'; i++) await step(p, 4);
    await onFromCatch(p); // the catch's Run Summary → "Throw again": the same run
    await p.keyboard.press('Space'); await step(p, 2);
    let v = await look(), home = 0;
    for (let i = 0; i < 1500 && v.state !== 'CAUGHT' && v.state !== 'MISSED'; i++) {
      const near = v.phase === 'RETURN' && v.ttH < 30;
      await step(p, near ? 1 : 6); home += v.phase === 'RETURN' ? (near ? 1 : 6) : 0;
      v = await look();
      const z = v.zone;
      if (z) {
        const want = z.ticks > z.goodTicks || z.ticks < -z.passTicks || !z.reach ? 'none' : Math.abs(z.ticks) <= z.perfectTicks ? 'perfect' : 'good';
        if (z.at !== want || z.goodTicks !== 12 || z.perfectTicks !== 2) bad.push(`zone ${JSON.stringify(z)}`); // grip 0, first 15 throws ×2
        if (k === 0 && shot === 0 && z.at === 'good') { shot = 1; await snap(p, `e60_zone_${tag}.png`); }
        if (k === 0 && shot === 1 && z.at === 'perfect') { shot = 2; await snap(p, `e60_perfect_${tag}.png`); }
      }
    }
    if (v.state !== 'CAUGHT') { bad.push(`throw ${k + 1}: ${v.state}`); break; }
    combos.push(v.combo); homes.push(home);
    if (k === 2) { await step(p, 3); await snap(p, `e60_combo_${tag}.png`); }
  }
  const word = ko ? '캐치 연속' : 'CATCH COMBO';
  if (shot === 0) bad.push('the zone never showed GOOD');
  // the first catch brings the first treasure, so its badge is the coins it banked
  if (!(ko ? /^\+\d+코인$/ : /^\+\d+ coins$/).test(combos[0] ?? '') || combos[1] !== `${word} ×2!` || combos[2] !== `${word} ×3!`) bad.push(`badges ${JSON.stringify(combos)}`);
  if (homes.some((h) => h <= 0 || h > 90)) bad.push(`way home too long (ticks): ${homes}`);
  // the third catch's own Run Summary shows the combo
  let state = (await G(p)).state;
  for (let i = 0; i < 500 && state !== 'RUN_SUMMARY'; i++) {
    if (state === 'READY') await p.keyboard.press('Space');
    await step(p, 60); state = (await G(p)).state;
  }
  const sum = await p.evaluate(() => { const el = document.getElementById('summary'); return { combo: document.getElementById('sumCombo')?.textContent ?? null, scroll: el ? el.scrollHeight - el.clientHeight : -1 }; });
  if (sum.combo !== (ko ? '캐치 연속 ×3' : 'Combo ×3') || sum.scroll > 1) bad.push(`summary ${state} ${JSON.stringify(sum)}`);
  await p.waitForTimeout(250);
  await snap(p, `e60_summary_${tag}.png`);
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `zone = sim window, ×2 then ×3, summary ×3, way home ${homes.join('/')} ticks (${tag})`];
};
cases['E60_1280x720'] = e60(1280, 720, false, 'en-US');
cases['E60_907x510'] = e60(907, 510, false, 'en-US');
cases['E60_844x390m'] = e60(844, 390, true, 'ko-KR');
cases['E60_390x844m'] = e60(390, 844, true, 'ko-KR');
// 1-B: the forecast and bird / branch warnings before the throw — one wind badge bottom left (no card over the middle);
// its popover clears the HUD and the DOM buttons and lists what the flight then shows
/** the open popover: its text, its marks, what it overlaps and whether it is inside the viewport */
const popLook = (p) => p.evaluate(() => {
  const pop = document.getElementById('windPopover'), r = pop.getBoundingClientRect();
  if (!r.width || getComputedStyle(pop).visibility === 'hidden') return null;
  const others = window.__hr.render.hudBoxes.map((b) => ({ id: b.id, left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h }));
  for (const e of document.querySelectorAll('#ui button, #rankCard')) { const q = e.getBoundingClientRect(); if (q.width > 0 && getComputedStyle(e).visibility !== 'hidden') others.push({ id: e.id, left: q.left, top: q.top, right: q.right, bottom: q.bottom }); }
  const badge = document.getElementById('windBadge').getBoundingClientRect();
  return {
    title: pop.querySelector('.hr-wtitle')?.textContent ?? '', effect: pop.querySelector('.hr-weffect')?.textContent ?? '', tip: pop.querySelector('.hr-wtip')?.textContent ?? '',
    marks: [...pop.querySelectorAll('.hr-wmark')].map((e) => e.textContent), want: window.__hr.render.forecast.marks.map((m) => `${Math.round(m.x / 10)} m`),
    over: others.filter((b) => r.left < b.right - 0.5 && b.left < r.right - 0.5 && r.top < b.bottom - 0.5 && b.top < r.bottom - 0.5).map((b) => b.id),
    inside: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    above: r.bottom <= badge.top + 0.5, font: parseFloat(getComputedStyle(pop).fontSize),
  };
});
const popFaults = (v) => !v ? ['no popover'] : [
  ...(v.title && v.effect && v.tip ? [] : ['popover lines missing']),
  ...(v.marks.length && JSON.stringify(v.marks) === JSON.stringify(v.want) ? [] : [`popover marks ${v.marks} != ${v.want}`]),
  ...(v.over.length ? [`popover over ${v.over}`] : []),
  ...(v.inside && v.above && v.font >= 11.5 ? [] : [`popover ${JSON.stringify({ inside: v.inside, above: v.above, font: v.font })}`]),
];
const e61 =(vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`, extra = mobile ? '&device=mobile' : '';
  const init = adSave({ bestM: 300, throwsTotal: 48 }); // lifetime throw 48 with seed 7: a branch at 69 m
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + extra, init });
  await hookReady(p); await step(p, 2);
  const look = () => p.evaluate(() => {
    const r = window.__hr.render, boxes = r.hudBoxes, shown = (id) => { const e = document.getElementById(id); return !!e && e.getBoundingClientRect().width > 0; };
    return { card: boxes.some((b) => b.id === 'forecast'), footer: boxes.some((b) => b.id === 'footer'), badge: shown('windBadge'), pop: shown('windPopover'), forecast: r.forecast, state: window.__hr.game.state };
  });
  const ready = await look();
  if (ready.card) bad.push('the route card is still on READY');
  if (!ready.footer || !ready.badge || ready.pop) bad.push(`wind badge ${JSON.stringify({ footer: ready.footer, badge: ready.badge, pop: ready.pop })}`);
  const risks = ready.forecast.marks.filter((m) => m.type === 'bird' || m.type === 'branch');
  if (risks.length === 0) bad.push(`no bird or branch listed: ${JSON.stringify(ready.forecast.marks)}`);
  bad.push(...await hudCheck(p, 'READY', vw, vh));
  await snap(p, `e61_ready_${tag}.png`);
  // a tap opens it and never throws; a second tap closes it
  await p.click('#windBadge'); await step(p, 12);
  bad.push(...popFaults(await popLook(p)));
  if ((await look()).state !== 'READY') bad.push('the badge tap started a throw');
  await snap(p, `e61_popover_${tag}.png`);
  await p.click('#windBadge'); await step(p, 1);
  if ((await look()).pop) bad.push('a second tap left the popover open');
  await p.click('#windBadge'); await step(p, 1);
  await p.keyboard.press('Space'); await step(p, 8);
  const wind = await look();
  if (wind.card || wind.badge || wind.pop) bad.push(`WINDUP still shows ${JSON.stringify({ card: wind.card, badge: wind.badge, pop: wind.pop })}`);
  if (JSON.stringify(wind.forecast.marks) !== JSON.stringify(ready.forecast.marks)) bad.push('the WINDUP forecast differs from READY');
  bad.push(...await hudCheck(p, 'WINDUP', vw, vh));
  await snap(p, `e61_windup_${tag}.png`);
  // fly up to the first one: it is drawn in the world where the card said
  const first = risks[0];
  let seen = false, g = await G(p);
  for (let i = 0; first && i < 600 && (g.state === 'WINDUP' || (g.state === 'FLIGHT' && g.phase === 'OUT')) && g.x < first.x - 250; i++) { await step(p, 1); g = await G(p); }
  if (first && g.state === 'FLIGHT') {
    const v = await look();
    seen = v.forecast.obstacles.some((o) => Math.abs(o.x - first.x) < 1e-6);
    if (!seen) bad.push(`obstacle at ${first.x} not drawn (blade at ${g.x})`);
    if (v.card || v.badge || v.pop) bad.push('the forecast is still up in flight');
    bad.push(...await hudCheck(p, 'FLIGHT', vw, vh));
    await snap(p, `e61_flight_${tag}.png`);
  }
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  // a new player: the coached throws keep the screen clean (the badge is there, closed)
  const q = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + extra });
  await hookReady(q); await step(q, 2);
  const fresh = await q.evaluate(() => ({ card: window.__hr.render.hudBoxes.some((b) => b.id === 'forecast'), obstacles: window.__hr.render.forecast.obstacles.length }));
  if (fresh.card || fresh.obstacles) bad.push(`first throw: ${JSON.stringify(fresh)}`);
  await q.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `marks ${ready.forecast.marks.map((m) => `${m.type}@${Math.round(m.x / 10)}m`).join(' ')}, drawn in flight ${seen} (${tag})`];
};
cases['E61_1280x720'] = e61(1280, 720, false, 'en-US');
cases['E61_907x510'] = e61(907, 510, false, 'en-US');
cases['E61_844x390m'] = e61(844, 390, true, 'ko-KR');
cases['E61_390x844m'] = e61(390, 844, true, 'ko-KR');
// 1-C: English UI on any system locale (canvas and DOM), the first treasure, today's distance on READY and the summary
/** collects every Hangul string the canvas is asked to draw */
const hangulSpy = `window.__ko = []; for (const f of ['fillText', 'strokeText']) { const o = CanvasRenderingContext2D.prototype[f]; CanvasRenderingContext2D.prototype[f] = function (s, ...a) { if (/[ㄱ-ㅎ가-힣]/.test(s)) window.__ko.push(String(s)); return o.call(this, s, ...a); }; }`;
const hangulIn = (p, where) => p.evaluate((w) => {
  const attrs = [...document.querySelectorAll('*')].flatMap((e) => ['aria-label', 'title', 'placeholder', 'alt', 'data-say', 'data-nudge', 'data-gift'].map((a) => e.getAttribute(a)).filter(Boolean));
  return [document.body.innerText, ...attrs, ...window.__ko].filter((s) => /[ㄱ-ㅎ가-힣]/.test(s)).slice(0, 4).map((s) => `${w}: ${s}`);
}, where);
const e62 = (vw, vh, mobile) => async () => {
  const bad = [], tag = `${vw}x${vh}`, extra = mobile ? '&device=mobile' : '';
  const view = { viewport: { width: vw, height: vh }, locale: 'ko-KR', koSetting: false, query: DEFAULT_QUERY + extra };
  const p = await open({ ...view, init: hangulSpy });
  await hookReady(p); await step(p, 2);
  bad.push(...await hangulIn(p, 'first READY'));
  // the first throw: one press, the treasure is snatched on the way out and banked by the auto-catch
  await p.keyboard.press('Space');
  const said = [];
  let n = 0, g = await G(p);
  while ((g.state === 'WINDUP' || g.state === 'FLIGHT' || n === 0) && n < 1800) {
    await step(p, 1); n++;
    const c = await p.evaluate(() => window.__hr.render.vfx.callout);
    if (c && said.at(-1) !== c) { said.push(c); if (c.startsWith('TREASURE')) await snap(p, `e62_${c.includes('BANKED') ? 'banked' : 'snatched'}_${tag}.png`); }
    g = await G(p);
  }
  if (g.state !== 'CAUGHT') bad.push(`first throw ${g.state}`);
  if (!said.includes('TREASURE SNATCHED!') || !said.includes('TREASURE BANKED!')) bad.push(`callouts ${said}`);
  await step(p, 80);
  await onFromCatch(p); // the catch's Run Summary, then READY with the same run
  const ready = await p.evaluate(() => ({ state: window.__hr.game.state, run: window.__hr.game.run, boxes: window.__hr.render.hudBoxes.map((b) => b.id), goals: window.__hr.game.goals, lang: document.documentElement.lang }));
  if (ready.state !== 'READY' || !ready.run.treasure || ready.boxes.includes('goals') || !ready.goals.some((s) => /^TODAY \d+ m · Beat it again tomorrow!$/.test(s)) || ready.lang !== 'en') bad.push(`after the catch ${JSON.stringify(ready)}`);
  // still coached (throw 2 of 5): the panel holds today's record only, as the READY card did
  const coached = await goalsPanel(p);
  if (!coached || JSON.stringify(coached.rows) !== JSON.stringify(ready.goals.filter((s) => s.startsWith('TODAY '))) || coached.scroll.length || !coached.inside) bad.push(`coached panel ${JSON.stringify(coached)}`);
  bad.push(...await hangulIn(p, 'panel'));
  bad.push(...await hudCheck(p, 'READY first', vw, vh), ...await hangulIn(p, 'READY'));
  await snap(p, `e62_ready_${tag}.png`);
  for (const [open_, close] of [['#workshopBtn', '#btnBack'], ['#boomerangBtn', '#btnBoomBack'], ['#pauseBtn', null]]) {
    await p.click(open_); await step(p, 1); bad.push(...await hangulIn(p, open_));
    if (close) { await p.click(close); await step(p, 1); }
  }
  await p.click('#btnSettings'); await step(p, 1); bad.push(...await hangulIn(p, 'settings'));
  const koButton = await p.evaluate(() => document.getElementById('lang_ko')?.textContent);
  if (koButton !== 'Korean') bad.push(`language button ${koButton}`);
  const errs = [...p.errs];
  await p.ctx.close();
  // a day later: yesterday's 400 m is on READY as the one to beat; today's best is saved (the summary has no today line)
  const q = await open({ ...view, init: `${adSave({ daily: { lastBasketDay: '2026-12-12', loginStreak: 2, lastSeenDay: '2026-12-12', distance: { day: '2026-12-11', bestM: 400, prevDay: null, prevM: 0 } } })}\n${hangulSpy}` });
  await hookReady(q); await step(q, 2);
  const day2 = await q.evaluate(() => ({ goals: window.__hr.game.goals, card: window.__hr.render.hudBoxes.some((b) => b.id === 'goals'), daily: (document.querySelector('.hr-dailybtn')?.getBoundingClientRect().width ?? 0) > 0 }));
  const panel2 = await goalsPanel(q);
  if (day2.card || !day2.daily || !day2.goals.includes('TODAY 0 m · 400 m to beat yesterday') || panelFaults(panel2).length) bad.push(`day two READY ${JSON.stringify({ day2, panel2 })}`);
  bad.push(...await hudCheck(q, 'READY day two', vw, vh), ...await hangulIn(q, 'READY day two'));
  await snap(q, `e62_day2_ready_${tag}.png`);
  await holdSpace(q, 14); await step(q, 20); await q.evaluate(() => window.__hr.game.forceEnd('stall')); await step(q, 70);
  const sum = await q.evaluate(() => ({ today: document.getElementById('sumToday')?.textContent ?? null, saved: window.__hr.save.data.daily.distance }));
  if (sum.today !== null || !(sum.saved.bestM > 0) || sum.saved.day !== '2026-12-12' || sum.saved.prevM !== 400) bad.push(`summary ${JSON.stringify(sum)}`);
  // portrait scales the whole stage down (small text there predates 1-C): check fit and scroll only
  const fit = await modalCheck(q, 'SUMMARY', '#summary', vw, vh);
  const unfit = (m) => { const r = JSON.parse(m.slice(m.indexOf('{'))); return r.scroll > 0 || r.x < -0.5 || r.y < -0.5 || r.r > vw + 0.5 || r.b > vh + 0.5; };
  bad.push(...(vh > vw ? fit.filter(unfit) : fit), ...await hangulIn(q, 'summary'));
  await snap(q, `e62_day2_summary_${tag}.png`);
  errs.push(...q.errs);
  await q.ctx.close();
  if (errs.length) bad.push(`errors=${errs.join('|')}`);
  return [bad.length === 0, bad.length ? bad.join('; ') : `English on ko-KR, treasure banked in ${n} ticks, today ${sum.saved.bestM} m (${tag})`];
};
cases['E62_1280x720'] = e62(1280, 720, false);
cases['E62_907x510'] = e62(907, 510, false);
cases['E62_390x844m'] = e62(390, 844, true);
// 1-C wall clock (real rAF, no ?manual=1): load → first throw ≤ 5 s, → treasure banked ≤ 30 s
cases['E63'] = async () => {
  const out = [];
  let ok = true;
  for (const [w, h, extra] of [[1280, 720, ''], [390, 844, '&device=mobile']]) {
    const p = await open({ viewport: { width: w, height: h }, query: 'nosdk=1&test=1&seed=7&day=2026-12-12' + extra });
    await p.waitForFunction(() => window.__hr, null, { timeout: 15000, polling: 'raf' });
    await p.keyboard.press('Space');
    const thrown = await (await p.waitForFunction(() => (window.__hr.game.state === 'FLIGHT' ? performance.now() : null), null, { timeout: 10000, polling: 'raf' })).jsonValue();
    const banked = await (await p.waitForFunction(() => (window.__hr.game.run.treasure ? performance.now() : null), null, { timeout: 30000, polling: 'raf' })).jsonValue();
    ok = ok && thrown <= 5000 && banked <= 30000 && p.errs.length === 0;
    out.push(`${w}x${h}: first throw ${(thrown / 1000).toFixed(2)} s, treasure banked ${(banked / 1000).toFixed(2)} s`);
    await p.ctx.close();
  }
  return [ok, out.join(' | ')];
};
// hotfix 1-D: the Workshop's buy cues (card outline, tag, finger) stay under the Launch Pad at every size, and come back
const e64 = (vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`;
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + (mobile ? '&device=mobile' : ''),
    init: `localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 0, throwsTotal: 20, runsTotal: 3, upgrades: { arm: 6, twist: 5, grip: 5 }, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] }))})` });
  await hookReady(p); await step(p, 2);
  await p.evaluate(() => window.__hr.save.setCoins(50000));
  await p.click('#workshopBtn'); await step(p, 2); await p.waitForTimeout(250);
  // every cue on the Workshop: is it shown, and is it what lies on top at its own centre? (tag and finger take no pointer,
  // so they are made hittable for the look)
  const cues = () => p.evaluate(() => {
    const els = [...document.querySelectorAll('#workshop .hr-evolve, #workshop .hr-evo, #workshop .hr-finger')];
    for (const e of els) e.style.pointerEvents = 'auto';
    const out = els.map((e) => {
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
      const top = on ? document.elementFromPoint(x, y) : null;
      return { name: `${e.closest('.hr-card').id}:${e.classList[e.classList.length - 1]}`, on, shown: r.width > 0 && getComputedStyle(e).visibility !== 'hidden', own: !!top && e.contains(top), pad: !!top?.closest('#launchPad') };
    });
    for (const e of els) e.style.pointerEvents = '';
    return out;
  });
  const before = await cues();
  if (!before.some((c) => c.name === 'card_grip:hr-evo') || !before.some((c) => c.name.endsWith('hr-finger'))) bad.push(`no cues on the Workshop: ${before.map((c) => c.name)}`);
  // on its own screen a tag lies over its neighbours, never under them
  const tagsUnder = before.filter((c) => c.name.endsWith(':hr-evo') && c.on && !c.own).map((c) => c.name);
  if (tagsUnder.length) bad.push(`tags covered on the Workshop: ${tagsUnder}`);
  await snap(p, `E64-workshop_${tag}.png`);
  await p.click('#btnPad'); await step(p, 2); await p.waitForTimeout(250);
  const under = await cues();
  const leaks = under.filter((c) => c.shown || (c.on && c.own)).map((c) => c.name);
  if (leaks.length) bad.push(`cues over the Launch Pad: ${leaks}`);
  // landscape: the stacking alone must hold as well (other overlays do not hide what is below them). The upright phone's
  // Workshop is a full screen with its own z-index, so there the hiding above is what keeps the pad on top
  if (vw > vh) {
    const force = await p.addStyleTag({ content: '#ui #workshop { visibility: visible !important; }' });
    const through = (await cues()).filter((c) => c.on && !c.pad).map((c) => c.name);
    if (through.length) bad.push(`cues painted through the Launch Pad: ${through}`);
    await force.evaluate((e) => e.remove());
  }
  // the Pad's own tags (its items are affordable too) cover neither its text nor its buttons
  const own = await p.evaluate(() => {
    const pad = document.getElementById('launchPad'), rects = (s) => [...pad.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
    const sub = document.createRange(); sub.selectNodeContents(pad.querySelector('.hr-padsub'));
    const tags = rects('.hr-evo'), under = [...sub.getClientRects(), ...rects('.hr-buy'), ...rects('.hr-ws-head')];
    return { tags: tags.length, hit: tags.filter((a) => under.some((b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)).length, scroll: pad.scrollHeight - pad.clientHeight };
  });
  if (!own.tags || own.hit || own.scroll > 1) bad.push(`Pad tags ${JSON.stringify(own)}`);
  await snap(p, `E64-pad_${tag}.png`);
  await p.click('#btnPadBack'); await step(p, 2);
  const back = await cues();
  if (back.length !== before.length || back.some((c) => !c.shown)) bad.push(`after Back ${JSON.stringify(back)}`);
  const coins = await p.evaluate(() => window.__hr.game.coins);
  await p.click('#buy_grip'); await step(p, 1);
  if (!((await p.evaluate(() => window.__hr.game.coins)) < coins)) bad.push('buying after Back did nothing');
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `${before.length} cues under the Launch Pad, back afterwards (${tag})`];
};
cases['E64_1280x720'] = e64(1280, 720, false, 'en-US');
cases['E64_907x510'] = e64(907, 510, false, 'en-US');
cases['E64_844x390m'] = e64(844, 390, true, 'ko-KR');
cases['E64_390x844m'] = e64(390, 844, true, 'ko-KR');
// the ranking in two halves: READY is lookup only (card + panel), the Run Summary posts this run's own distance and coin
// throw — size, fit, one POST per record, and only this run's values (never the saved best)
const e65 = (vw, vh, mobile, locale) => async () => {
  const LB = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
  const tag = `${vw}x${vh}`, bad = [], sizes = {}, errs = [];
  const ko = locale.startsWith('ko');
  const text = ko
    ? { askRun: '이번 판 기록을 랭킹에 등록할까요?', askDist: (n) => `이번 판 최고 거리 ${n}를 랭킹에 올릴까요?`, askThrow: (n) => `한 판 최고 코인 ${n}을 랭킹에 올릴까요?`, posted: '등록 완료', sent: '랭킹에 등록했어요!', runTitle: '이번 판 기록' }
    : { askRun: "Post this run's records to the ranking?", askDist: (n) => `Post this run's best throw, ${n}, to the ranking?`, askThrow: (n) => `Post this run's best coin throw, ${n} coins, to the ranking?`, posted: 'Posted!', sent: 'Posted to the ranking!', runTitle: 'THIS RUN' };
  const view = { viewport: { width: vw, height: vh }, locale };
  const query = DEFAULT_QUERY + (mobile ? '&device=mobile' : '');
  // the saved bests are high, so a run's own record never equals them: a post that sent them is caught here
  const save = adSave({ bestM: 4321, stats: { catches: 20, bestThrowCoins: 2222 } });
  const online = async (init, status = () => 201) => {
    const board = Array.from({ length: 20 }, (_, i) => ({ nickname: `Boomerang Player ${i + 1}`, score: 3000 - i * 100, wave: 0, created_at: 't' }));
    const posts = [];
    const p = await open({ ...view, init, query: query + '&lb=on' });
    await p.ctx.route(`${LB}**`, (r) => {
      if (r.request().method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board.slice(0, 20)) });
      const b = JSON.parse(r.request().postData()), s = status(posts.push(b));
      if (s < 300) { const i = board.findIndex((e) => e.nickname === b.nickname); if (i >= 0) board.splice(i, 1); board.push({ ...b, created_at: 't' }); board.sort((a, c) => c.score - a.score); board.splice(19, 0, ...board.splice(board.findIndex((e) => e.nickname === b.nickname), 1)); } // ranked last of the Top 20
      return r.fulfill({ status: s, body: '' });
    });
    await hookReady(p); await step(p, 2);
    await p.waitForFunction(() => document.querySelectorAll('#rankCard .hr-rcardrow').length === 5, null, { timeout: 5000 });
    await sleep(p, 200); await step(p, 30);
    return { p, posts };
  };
  /** a visible element's size and state, and whether it is what lies on top at its own centre (null: not shown) */
  const btn = (p, id) => p.evaluate((i) => {
    const e = document.getElementById(i);
    if (!e || !e.getBoundingClientRect().width || getComputedStyle(e).visibility === 'hidden') return null;
    const r = e.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height * 10) / 10, text: e.textContent, disabled: e.disabled, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e };
  }, id);
  /** inside the viewport and nothing in it scrolls (the panels shrink with a phone's letterboxed stage, as in E29) */
  const fit = async (p, label, sel) => {
    const r = await p.evaluate((q) => { const m = document.querySelector(q), b = m.getBoundingClientRect();
      const sc = [m, ...m.querySelectorAll('*')].filter((e) => (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).map((e) => e.id || e.className);
      return { sc, inside: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 }; }, sel);
    if (r.sc.length || !r.inside) bad.push(`${label} ${JSON.stringify(r)}`);
  };
  /** pairs among these elements that overlap */
  const overlapping = (p, sel) => p.evaluate((q) => {
    const els = [...document.querySelectorAll(q)].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden');
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
      if (!els[i].contains(els[j]) && !els[j].contains(els[i]) && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${els[i].id || els[i].className}×${els[j].id || els[j].className}`);
    }
    return out;
  }, sel);
  const card = async (p, label) => {
    const c = await cardClash(p), inner = await overlapping(p, '#rankCard > *');
    // nothing squeezed: the card is as tall as what it holds
    const squeezed = await p.evaluate(() => { const e = document.getElementById('rankCard'); return e.scrollHeight - e.clientHeight; });
    if (c.hit.length || !c.inside || inner.length || squeezed > 1) bad.push(`${label} card ${JSON.stringify({ c, inner, squeezed })}`);
    if (vh > vw) { const bottom = await p.evaluate(() => document.getElementById('stage').getBoundingClientRect().bottom); if (c.box[1] < bottom) bad.push(`${label} card covers the stage`); }
    return c.box;
  };
  const panel = async (p, label) => {
    await fit(p, label, '#rankPanel');
    const hit = await overlapping(p, '#rankPanel .hr-rankhead, #rankPanel #lbRun, #rankPanel #lbForm, #rankPanel #rankBody, #rankPanel #rankBest, #rankPanel .hr-rankfoot button');
    if (hit.length) bad.push(`${label} overlap ${hit}`);
  };
  const lastCall = async (p) => (await calls(p)).filter((c) => c.startsWith('gameplay')).pop();
  const state = (p) => p.evaluate(() => ({ state: window.__hr.game.state, panel: !!document.getElementById('rankPanel'), form: !!document.getElementById('lbForm') }));

  // 1) READY is a lookup only; the Run Summary's panel shows this run's two records and posts each once, its own values
  {
    const { p, posts } = await online(save);
    const c0 = await p.evaluate(() => ({ post: !!document.getElementById('rankCardPost'), done: !!document.getElementById('rankCardDone'), btns: [...document.querySelectorAll('#rankCard button')].map((b) => b.id).join() }));
    if (c0.post || c0.done || c0.btns !== 'rankCardOpen') bad.push(`card controls ${JSON.stringify(c0)}`);
    sizes.cardBox = (await card(p, 'READY')).join(',');
    await snap(p, `E65-ready_${tag}.png`);
    // the panel from the READY bar button and from the card's title: lookup only — no CTA, no run card, no form
    for (const from of ['rankBtn', 'rankCardOpen']) {
      await p.click(`#${from}`); await step(p, 1); await sleep(p, 200);
      const look = await p.evaluate(() => ({ cta: !!document.getElementById('lbPostBest'), run: !!document.getElementById('lbRun'), form: !!document.getElementById('lbForm'), post: [...document.querySelectorAll('#rankPanel button')].map((b) => b.id).filter((id) => id.startsWith('lbPost')) }));
      if (look.cta || look.run || look.form || look.post.length) bad.push(`${from} lookup ${JSON.stringify(look)}`);
      await panel(p, `${from} table`);
      if (from === 'rankBtn') await snap(p, `E65-panel_${tag}.png`);
      await p.click('#rankBack'); await step(p, 1);
    }
    // end the run: both of its records are on offer (two catches, then a far miss)
    await throwAnd(p, 'catch'); await throwAnd(p, 'catch'); await throwAnd(p, 'far'); await step(p, 2);
    const sum = await p.evaluate(() => { const s = window.__hr.game.summary; return { far: Math.round(s.distanceM), coins: s.bestThrowCoins, state: window.__hr.game.state, post: window.__hr.lb.post }; });
    if (!(sum.state === 'RUN_SUMMARY' && sum.far > 0 && sum.coins > 0 && sum.far !== 4321 && sum.coins !== 2222) || sum.post.dist !== 'ask' || sum.post.throw !== 'ask') bad.push(`run ${JSON.stringify(sum)}`);
    const askMsg = await p.evaluate(() => document.getElementById('lbMsg')?.textContent);
    if (askMsg !== text.askRun) bad.push(`summary ask ${askMsg}`);
    const strip = await btn(p, 'lbPostOpen');
    if (!strip || strip.h < (vw === 1280 || mobile ? 42 : 0) || !strip.top) bad.push(`summary button ${JSON.stringify(strip)}`);
    sizes.summary = strip?.h;
    await fit(p, 'SUMMARY', '#summary');
    const hit = await overlapping(p, '#summary h2, #summary .hr-score, #summary .hr-sumsub, #summary .hr-btnrow, #summary #lbStrip, #summary #lbMsg, #summary #lbPostOpen, #summary #lbSkip');
    if (hit.length) bad.push(`summary overlap ${hit}`);
    await snap(p, `E65-summary_${tag}.png`);
    // the run card: this run's own distance and coin throw, each with its own Post
    await p.click('#lbPostOpen'); await step(p, 1); await sleep(p, 200);
    const run1 = await p.evaluate(() => ({
      title: document.getElementById('lbRunTitle')?.textContent, dist: document.getElementById('lbRunDist')?.textContent ?? '', coin: document.getElementById('lbRunThrow')?.textContent ?? '',
      btns: [...document.querySelectorAll('#lbRun button')].map((b) => b.id).join(), cta: !!document.getElementById('lbPostBest'),
    }));
    if (run1.title !== text.runTitle || !run1.dist.includes(`${sum.far.toLocaleString('en-US')} m`) || run1.dist.includes('4,321') || !run1.coin.includes(sum.coins.toLocaleString('en-US')) || run1.coin.includes('2,222') || run1.btns !== 'lbPostDist,lbPostThrow' || run1.cta) bad.push(`run card ${JSON.stringify(run1)}`);
    await panel(p, 'run card');
    await snap(p, `E65-run_${tag}.png`);
    // distance: the form asks for this run's best throw → one POST → only that side says Posted!
    await p.click('#lbPostDist'); await step(p, 1); await sleep(p, 200);
    const form = await p.evaluate(() => ({ ask: document.querySelector('#lbForm .hr-lbask')?.textContent, nick: !!document.getElementById('lbNick'), post: !!document.getElementById('lbPost'), skip: !!document.getElementById('lbSkipForm'), notice: !!document.getElementById('lbNotice'), focus: document.activeElement?.id ?? '', rows: document.querySelectorAll('#rankTable .hr-rankrow').length, runShown: document.getElementById('lbRun').getBoundingClientRect().width > 0 }));
    if (form.ask !== text.askDist(`${sum.far.toLocaleString('en-US')} m`) || !form.nick || !form.post || !form.skip || !form.notice || (form.focus === 'lbNick') === mobile || form.rows !== 10 || form.runShown || (await lastCall(p)) !== 'gameplayStop') bad.push(`dist form ${JSON.stringify(form)} ${await lastCall(p)}`);
    await panel(p, 'dist form');
    await snap(p, `E65-form_${tag}.png`);
    await p.fill('#lbNick', 'Ace Pilot');
    if (mobile) await p.click('#lbPost'); else await p.press('#lbNick', 'Enter');
    await sleep(p, 500); await step(p, 1);
    const sent1 = posts[0] ?? {};
    if (posts.length !== 1 || Object.keys(sent1).sort().join() !== 'game_slug,mode,nickname,score,wave' || sent1.game_slug !== 'haulerang' || sent1.mode !== 'haulerang_dist' || sent1.wave !== 0 || sent1.nickname !== 'Ace Pilot' || sent1.score !== sum.far) bad.push(`dist posts ${JSON.stringify(posts)} far=${sum.far}`);
    const done = await p.evaluate(() => ({ me: document.querySelector('#rankTable .hr-rankrow.me .hr-rankname')?.textContent ?? null, sub: document.getElementById('rankSub')?.textContent, form: !!document.getElementById('lbForm'), distDone: document.getElementById('lbDoneDist')?.textContent ?? null, distBtn: !!document.getElementById('lbPostDist'), throwBtn: !!document.getElementById('lbPostThrow'), throwDone: !!document.getElementById('lbDoneThrow') }));
    if (done.form || !/#20|20위/.test(done.sub ?? '') || done.distDone !== text.posted || done.distBtn || !done.throwBtn || done.throwDone) bad.push(`after dist ${JSON.stringify(done)}`);
    await panel(p, 'dist posted');
    await snap(p, `E65-runposted_${tag}.png`);
    // coin throw: its own form, its own POST of bestThrowCoins
    await p.click('#lbPostThrow'); await step(p, 1); await sleep(p, 200);
    const form2 = await p.evaluate(() => ({ ask: document.querySelector('#lbForm .hr-lbask')?.textContent, focus: document.activeElement?.id ?? '' }));
    if (form2.ask !== text.askThrow(sum.coins.toLocaleString('en-US')) || (form2.focus === 'lbNick') === mobile) bad.push(`coin form ${JSON.stringify(form2)}`);
    await panel(p, 'coin form');
    await p.fill('#lbNick', 'Ace Pilot');
    if (mobile) await p.click('#lbPost'); else await p.press('#lbNick', 'Enter');
    await sleep(p, 500); await step(p, 1);
    const sent2 = posts[1] ?? {};
    if (posts.length !== 2 || sent2.game_slug !== 'haulerang' || sent2.mode !== 'haulerang_throw' || sent2.wave !== 0 || sent2.nickname !== 'Ace Pilot' || sent2.score !== sum.coins) bad.push(`coin posts ${JSON.stringify(posts)} coins=${sum.coins}`);
    const both = await p.evaluate(() => ({ distDone: document.getElementById('lbDoneDist')?.textContent ?? null, throwDone: document.getElementById('lbDoneThrow')?.textContent ?? null, btns: document.querySelectorAll('#lbRun button').length, sub: document.getElementById('rankSub')?.textContent }));
    if (both.distDone !== text.posted || both.throwDone !== text.posted || both.btns !== 0 || !/#20|20위/.test(both.sub ?? '')) bad.push(`both posted ${JSON.stringify(both)}`);
    await panel(p, 'both posted');
    await snap(p, `E65-runboth_${tag}.png`);
    await p.click('#rankBack'); await step(p, 1);
    const after = await p.evaluate(() => ({ post: window.__hr.lb.post, msg: document.getElementById('lbMsg')?.textContent, btns: [...document.getElementById('lbStrip').querySelectorAll('button')].map((b) => b.id).join(), shown: getComputedStyle(document.getElementById('summary')).display !== 'none', state: window.__hr.game.state }));
    if (after.post.dist !== 'sent' || after.post.throw !== 'sent' || after.msg !== text.sent || after.btns !== 'lbView' || !after.shown || after.state !== 'RUN_SUMMARY' || (await lastCall(p)) !== 'gameplayStop') bad.push(`after ${JSON.stringify(after)}`);
    await snap(p, `E65-summaryposted_${tag}.png`);
    // no way to send again: the summary offers the lookup only, and the next READY is still lookup only
    await p.click('#lbView'); await step(p, 1); await sleep(p, 200);
    if (await p.evaluate(() => !!document.getElementById('lbRun') || !!document.getElementById('lbForm') || [...document.querySelectorAll('#rankPanel button')].some((b) => b.id.startsWith('lbPost')))) bad.push('the summary lookup after posting still offers a post');
    await p.click('#rankBack'); await step(p, 1);
    await p.click('#btnAgain'); await step(p, 2);
    const ready = await p.evaluate(() => ({ state: window.__hr.game.state, post: !!document.getElementById('rankCardPost'), done: !!document.getElementById('rankCardDone'), btns: [...document.querySelectorAll('#rankCard button')].map((b) => b.id).join() }));
    if (ready.state !== 'READY' || ready.post || ready.done || ready.btns !== 'rankCardOpen') bad.push(`ready after post ${JSON.stringify(ready)}`);
    await card(p, 'after');
    if (posts.length !== 2) bad.push(`extra posts ${posts.length}`);
    errs.push(...p.errs); await p.ctx.close();
  }
  // 2) post the distance, leave the coin record: only the posted side says Posted!, the other stays on offer; Skip skips it
  {
    const { p, posts } = await online(save);
    await throwAnd(p, 'catch'); await throwAnd(p, 'catch'); await throwAnd(p, 'far'); await step(p, 2);
    const sum = await p.evaluate(() => { const s = window.__hr.game.summary; return { far: Math.round(s.distanceM), coins: s.bestThrowCoins }; });
    await p.click('#lbPostOpen'); await step(p, 1);
    await p.click('#lbPostDist'); await step(p, 1);
    await p.fill('#lbNick', 'Pip'); await p.click('#lbPost'); await sleep(p, 500); await step(p, 1);
    if (posts.length !== 1 || posts[0]?.mode !== 'haulerang_dist' || posts[0]?.score !== sum.far) bad.push(`partial post ${JSON.stringify(posts)}`);
    await p.click('#rankBack'); await step(p, 1);
    const part = await p.evaluate(() => ({ post: window.__hr.lb.post, msg: document.getElementById('lbMsg')?.textContent, cls: document.getElementById('lbStrip').className, btns: [...document.getElementById('lbStrip').querySelectorAll('button')].map((b) => b.id).join() }));
    if (part.post.dist !== 'sent' || part.post.throw !== 'ask' || !part.cls.includes('ask') || part.btns !== 'lbPostOpen,lbSkip' || part.msg !== text.askThrow(sum.coins.toLocaleString('en-US'))) bad.push(`partial strip ${JSON.stringify(part)}`);
    await p.click('#lbPostOpen'); await step(p, 1); await sleep(p, 150);
    const again = await p.evaluate(() => ({ distDone: document.getElementById('lbDoneDist')?.textContent ?? null, distBtn: !!document.getElementById('lbPostDist'), throwBtn: !!document.getElementById('lbPostThrow') }));
    if (again.distDone !== text.posted || again.distBtn || !again.throwBtn) bad.push(`partial card ${JSON.stringify(again)}`);
    await p.click('#rankBack'); await step(p, 1);
    await p.click('#lbSkip'); await step(p, 1);
    const end = await p.evaluate(() => ({ post: window.__hr.lb.post, btns: [...document.getElementById('lbStrip').querySelectorAll('button')].map((b) => b.id).join() }));
    if (end.post.dist !== 'sent' || end.post.throw !== 'skipped' || end.btns !== 'lbView' || posts.length !== 1) bad.push(`partial skip ${JSON.stringify(end)}`);
    errs.push(...p.errs); await p.ctx.close();
  }
  // 3) a failed post: the form says so, the record is spent (no retry), the other record can still be skipped
  {
    const { p, posts } = await online(save, (n) => (n === 1 ? 500 : 201));
    await throwAnd(p, 'catch'); await throwAnd(p, 'catch'); await throwAnd(p, 'far'); await step(p, 2);
    await p.click('#lbPostOpen'); await step(p, 1);
    await p.click('#lbPostDist'); await step(p, 1);
    await p.fill('#lbNick', 'Pip'); await p.click('#lbPost'); await sleep(p, 500); await step(p, 1);
    const failed = await p.evaluate(() => ({ msg: document.getElementById('lbFormMsg')?.textContent, post: window.__hr.lb.post }));
    if (!failed.msg || failed.post.dist !== 'failed' || failed.post.throw !== 'ask') bad.push(`failed post ${JSON.stringify(failed)}`);
    await panel(p, 'failed');
    await p.click('#rankBack'); await step(p, 1);
    await p.click('#lbSkip'); await step(p, 1);
    const st = await p.evaluate(() => ({ post: window.__hr.lb.post, cls: document.getElementById('lbStrip').className, btns: [...document.getElementById('lbStrip').querySelectorAll('button')].map((b) => b.id).join(), msg: document.getElementById('lbMsg')?.textContent }));
    if (!st.cls.includes('failed') || st.post.dist !== 'failed' || st.post.throw !== 'skipped' || st.btns !== 'lbView' || !st.msg) bad.push(`failed strip ${JSON.stringify(st)}`);
    await p.click('#btnAgain'); await step(p, 2);
    if ((await p.evaluate(() => window.__hr.game.state)) !== 'READY' || posts.length !== 1) bad.push(`failed → ready ${posts.length}`);
    errs.push(...p.errs.filter((e) => !/supabase|Failed to load resource/.test(e))); await p.ctx.close();
  }
  // 4) with the first-upgrade tag above the Workshop the card still stands clear
  {
    const fresh = `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], bestM: 55, stats: { catches: 20 } }))}); }`;
    const { p } = await online(fresh);
    if (!(await p.evaluate(() => !!document.querySelector('.hr-nudge')))) bad.push('nudge state not set up');
    sizes.nudgeBox = (await card(p, 'nudge')).join(',');
    await snap(p, `E65-nudge_${tag}.png`);
    errs.push(...p.errs); await p.ctx.close();
  }
  // 5) offline: no post control anywhere on READY
  {
    const p = await open({ ...view, init: save, query });
    await hookReady(p); await step(p, 2);
    const c = await p.evaluate(() => ({ post: !!document.getElementById('rankCardPost'), done: !!document.getElementById('rankCardDone') }));
    await p.click('#rankBtn'); await step(p, 1); await sleep(p, 150);
    const panelOff = await p.evaluate(() => [...document.querySelectorAll('#rankPanel button')].some((b) => b.id.startsWith('lbPost')));
    if (c.post || c.done || panelOff) bad.push('offline shows a post control');
    errs.push(...p.errs); await p.ctx.close();
  }
  if (errs.length) bad.push(`errors=${errs.join('|')}`);
  return [bad.length === 0, `${tag} ${JSON.stringify(sizes)}${bad.length ? ` BAD ${bad.join('; ')}` : ' no overlap, no scroll'}`];
};
cases['E65_1280x720'] = e65(1280, 720, false, 'en-US');
cases['E65_907x510'] = e65(907, 510, false, 'en-US');
cases['E65_844x390m'] = e65(844, 390, true, 'ko-KR');
cases['E65_390x844m'] = e65(390, 844, true, 'ko-KR');
// the fullest READY screen (Lv 8, mid-journey): every source of READY clutter at once, with the ranking card as a slim
// lookup only (no post button) — no two boxes overlap, the centre stays clear, the goals and the forecast are one tap away
const e66 = (vw, vh, mobile) => async () => {
  const LB = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
  const tag = `${vw}x${vh}`, bad = [], heights = {};
  const save = adSave({ coins: 40, throwsTotal: 48, bestM: 2600, relics: ['kite', 'weathervane'], upgrades: { arm: 8, twist: 7, grip: 8, aerofoil: 8, counterweight: 8 }, growth: { level: 8, xp: 900, gems: 9 },
    stats: { catches: 20, bestThrowCoins: 1234 }, daily: { lastBasketDay: '2026-12-12', loginStreak: 1, lastSeenDay: '2026-12-12', windGoal: { day: '2026-12-12', progress: 4, done: true }, distance: { day: '2026-12-12', bestM: 2600, prevDay: null, prevM: 0 } } });
  const board = Array.from({ length: 20 }, (_, i) => ({ nickname: `Boomerang Player ${i + 1}`, score: 3000 - i * 100, wave: 0, created_at: 't' }));
  const posts = [];
  const p = await open({ viewport: { width: vw, height: vh }, locale: 'ko-KR', query: DEFAULT_QUERY + '&lb=on' + (mobile ? '&device=mobile' : ''), init: `${save}\nlocalStorage.setItem('haulerang.lb.nick', 'Pip');` });
  await p.ctx.route(`${LB}**`, (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board.slice(0, 20)) });
    posts.push(JSON.parse(r.request().postData()));
    return r.fulfill({ status: 201, body: '' });
  });
  await bootReady(p); await step(p, 2); // not hookReady: the free save stays, its chip is part of the load
  await throwAnd(p, 'catch'); await step(p, 40); // a streak arms the free save
  // 188 s in: the 2-minute bonus is paid, then its 6 s notice passes and the 5-minute countdown shows
  await p.evaluate(() => window.__hr.ads.age(121)); await step(p, 2);
  await sleep(p, 6200);
  await p.evaluate(() => { window.__hr.ads.age(67); window.__hr.game.setEvent('gold'); }); await step(p, 3);
  await p.waitForFunction(() => document.querySelectorAll('#rankCard .hr-rcardrow').length === 5, null, { timeout: 5000 });
  await sleep(p, 200); await step(p, 90); // toasts and callouts of the catch are gone
  await sleep(p, 3200); await step(p, 90);
  const setup = await p.evaluate(() => ({ state: window.__hr.game.state, save: window.__hr.game.save.ready, event: window.__hr.game.event, marks: window.__hr.render.forecast.marks.length, goals: window.__hr.game.goals, chip: window.__hr.render.sessionChip, boxes: window.__hr.render.hudBoxes.map((b) => b.id) }));
  if (setup.state !== 'READY' || !setup.save || setup.event?.id !== 'gold' || setup.event.left !== 3 || setup.marks !== 4 || !['freeSave', 'event', 'journey', 'growth', 'footer'].every((id) => setup.boxes.includes(id))) bad.push(`setup ${JSON.stringify(setup)}`);
  const g = setup.goals;
  if (g.length !== 4 || !/m$|\)$/.test(g[0]) || !/Lv9/.test(g[1]) || !/오늘의 바람: .*완료!/.test(g[2]) || g[3] !== '오늘 2600 m · 내일 다시 도전!') bad.push(`goals ${JSON.stringify(g)}`);
  if (!/^5분 보상까지 1:\d\d \(\+\d+\)$/.test(setup.chip?.text ?? '')) bad.push(`countdown ${JSON.stringify(setup.chip)}`);
  const journey = await p.evaluate(() => { const seen = []; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { seen.push(String(s)); return o.call(this, s, ...a); }; window.__hr.step(1); CanvasRenderingContext2D.prototype.fillText = o; return seen.find((s) => s.includes('9/9')) ?? null; });
  if (journey !== '9/9 · 100.0%') bad.push(`journey ${journey}`);

  const overlapping = () => p.evaluate(() => {
    const els = [...document.querySelectorAll('#rankCard > *')].filter((e) => e.getBoundingClientRect().width > 0);
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${els[i].id || els[i].className}×${els[j].id || els[j].className}`);
    }
    return out;
  });
  const check = async (state) => {
    bad.push(...await hudCheck(p, state, vw, vh));
    const gone = await offReady(p);
    if (gone.length) bad.push(`${state} still on READY: ${gone}`);
    const c = await cardClash(p), inner = await overlapping();
    if (c.hit.length || !c.inside || inner.length) bad.push(`${state} card ${JSON.stringify({ c, inner })}`);
    if (vh > vw) { const bottom = await p.evaluate(() => document.getElementById('stage').getBoundingClientRect().bottom); if (c.box[1] < bottom) bad.push(`${state} card covers the stage`); }
    heights[state] = c.box[3];
    // the badge (hud box 'footer') against every button, the card included
    const badge = await badgeClash(p);
    if (badge.over.length || !badge.inside) bad.push(`${state} badge ${JSON.stringify(badge)}`);
    await snap(p, `e66_overloaded_${state}_${tag}.png`);
    await p.click('#windBadge'); await step(p, 1);
    const pop = await popLook(p);
    bad.push(...popFaults(pop).map((f) => `${state} ${f}`));
    if (pop && (pop.marks.length !== 4 || !pop.marks.every((m) => / m$/.test(m)))) bad.push(`${state} popover marks ${pop.marks}`);
    await snap(p, `e66_overloaded_${state}_popover_${tag}.png`);
    await p.click('#windBadge'); await step(p, 1);
    bad.push(...panelFaults(await goalsPanel(p, `e66_overloaded_${state}_goals_${tag}.png`)).map((f) => `${state} ${f}`));
  };
  const ctrl = await p.evaluate(() => ({ post: !!document.getElementById('rankCardPost'), done: !!document.getElementById('rankCardDone'), btns: [...document.querySelectorAll('#rankCard button')].map((b) => b.id).join() }));
  if (ctrl.post || ctrl.done || ctrl.btns !== 'rankCardOpen') bad.push(`card controls ${JSON.stringify(ctrl)}`);
  await check('open');
  // the title opens the lookup panel: no post control, no run card, no form — and READY sends nothing
  await p.click('#rankCardOpen'); await step(p, 1); await sleep(p, 200);
  const look = await p.evaluate(() => ({ panel: !!document.getElementById('rankPanel'), cta: !!document.getElementById('lbPostBest'), run: !!document.getElementById('lbRun'), form: !!document.getElementById('lbForm'), post: [...document.querySelectorAll('#rankPanel button')].some((b) => b.id.startsWith('lbPost')) }));
  if (!look.panel || look.cta || look.run || look.form || look.post) bad.push(`lookup panel ${JSON.stringify(look)}`);
  await p.click('#rankBack'); await step(p, 3); await sleep(p, 200);
  if (posts.length !== 0) bad.push(`READY sent ${posts.length} POSTs`);
  // a tap off the popover closes it (the tap itself goes on to the game)
  await p.click('#windBadge'); await step(p, 1);
  await p.mouse.click(vw / 2, vh / 2); await step(p, 2);
  if (await popLook(p)) bad.push('an outside tap left the popover open');
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, `${tag} card ${JSON.stringify(heights)}${bad.length ? ` BAD ${bad.join('; ')}` : ' no overlap'}`];
};
cases['E66_1280x720'] = e66(1280, 720, false);
cases['E66_907x510'] = e66(907, 510, false);
cases['E66_844x390m'] = e66(844, 390, true);
cases['E66_390x844m'] = e66(390, 844, true);
// the wind in the world is soft flowing streams, never the old heavy <<< >>> ^ marks: the Cliffs' tail- and headwind
// bands in flight, and the Canyon's updraft column
const e67 = (vw, vh, mobile) => async () => {
  const tag = `${vw}x${vh}`, bad = [], found = {};
  const p = await open({ viewport: { width: vw, height: vh }, query: DEFAULT_QUERY + (mobile ? '&device=mobile' : ''), init: adSave({ bestM: 1500, upgrades: { arm: 16, twist: 12, grip: 8, aerofoil: 8, counterweight: 8 } }) });
  await hookReady(p); await step(p, 2);
  // a real throw, watched all the way out: every frame on the coast has streams and no chevrons; the frames with the
  // most tailwind and the most headwind on screen are the evidence shots, then the first updraft column of the canyon
  await holdSpace(p, 36);
  const best = { tail: -99, head: -99 };
  let coast = 0, column = null, g = await G(p);
  for (let i = 0; i < 700 && g.state === 'FLIGHT' && g.phase === 'OUT' && !column; i++) {
    await step(p, 3); g = await G(p);
    const m = g.x / 10, v = await p.evaluate(() => window.__hr.render.wind);
    if (v.chevrons !== 0) { bad.push(`chevrons at ${Math.round(m)} m`); break; }
    if (m >= 340 && m <= 660) {
      coast++;
      if (v.ribbons === 0 || v.ribbons !== v.tail + v.head) bad.push(`streams at ${Math.round(m)} m ${JSON.stringify(v)}`);
      for (const [dir, other] of [['tail', 'head'], ['head', 'tail']]) {
        if (!(v[dir] > 0 && v[dir] - v[other] > best[dir])) continue;
        best[dir] = v[dir] - v[other]; found[dir] = `${Math.round(m)}m ${v[dir]}/${v.ribbons}`;
        await snap(p, `e67_wind_ribbons_${dir}_${tag}.png`);
      }
    }
    if (m >= 850 && v.columns > 0) column = { m: Math.round(m), ...v };
  }
  if (!coast || !found.tail || !found.head) bad.push(`coast frames ${coast} ${JSON.stringify(found)}`);
  if (!column) bad.push(`no updraft column (flight ended at ${Math.round(g.x / 10)} m, ${g.state} ${g.phase})`);
  else await snap(p, `e67_updraft_column_${tag}.png`);
  bad.push(...await hudCheck(p, 'FLIGHT', vw, vh));
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, `${tag} ${JSON.stringify(found)} coast frames ${coast}, column ${JSON.stringify(column)}${bad.length ? ` BAD ${bad.slice(0, 6).join('; ')}` : ''}`];
};
cases['E67_1280x720'] = e67(1280, 720, false);
cases['E67_844x390m'] = e67(844, 390, true);
// the two single-throw rankings: the card and the READY panel read metres, the coin tab reads coins; only the Run
// Summary posts — its own distance to the distance board and its own best coin throw to the coin board, each alone
const e68 = (vw, vh, mobile, locale) => async () => {
  const LB = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
  const tag = `${vw}x${vh}`, bad = [];
  const ko = locale.startsWith('ko');
  const text = ko
    ? { head: '거리 (m)', mine: '내 최고 기록: 1,728 m', sub: '한 판 최고 코인', posted: '등록 완료', askDist: (n) => `이번 판 최고 거리 ${n}를 랭킹에 올릴까요?`, askThrow: (n) => `한 판 최고 코인 ${n}을 랭킹에 올릴까요?` }
    : { head: 'DISTANCE (m)', mine: 'My longest throw: 1,728 m', sub: 'single throw', posted: 'Posted!', askDist: (n) => `Post this run's best throw, ${n}, to the ranking?`, askThrow: (n) => `Post this run's best coin throw, ${n} coins, to the ranking?` };
  const dist = Array.from({ length: 20 }, (_, i) => ({ nickname: `Far${i + 1}`, score: 2000 - i * 50, wave: 0, created_at: 't' }));
  const coins = Array.from({ length: 20 }, (_, i) => ({ nickname: `Rich${i + 1}`, score: 5000 - i * 200, wave: 0, created_at: 't' }));
  const posts = [], gets = [];
  const init = `${adSave({ bestM: 1728, stats: { catches: 20, bestThrowCoins: 1234 } })}\nlocalStorage.setItem('haulerang.lb.nick', 'Pip');`;
  const p = await open({ viewport: { width: vw, height: vh }, locale, init, query: DEFAULT_QUERY + '&lb=on' + (mobile ? '&device=mobile' : '') });
  await p.ctx.route(`${LB}**`, (r) => {
    if (r.request().method() === 'POST') {
      const b = JSON.parse(r.request().postData()); posts.push(b);
      const rows = b.mode === 'haulerang_throw' ? coins : dist;
      rows.push({ ...b, created_at: 't' }); rows.sort((a, c) => c.score - a.score);
      return r.fulfill({ status: 201, body: '' });
    }
    const mode = new URL(r.request().url()).searchParams.get('mode');
    gets.push(mode);
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mode === 'eq.haulerang_throw' ? coins : dist) });
  });
  await hookReady(p); await step(p, 2);
  await p.waitForFunction(() => document.querySelectorAll('#rankCard .hr-rcardrow').length === 5, null, { timeout: 5000 });
  await sleep(p, 200); await step(p, 30);
  const clash = async (label) => {
    const c = await cardClash(p);
    const inner = await p.evaluate(() => {
      const els = [...document.querySelectorAll('#rankCard > *')].filter((e) => e.getBoundingClientRect().width > 0);
      const out = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${i}×${j}`);
      }
      return out;
    });
    if (c.hit.length || !c.inside || inner.length) bad.push(`${label} card ${JSON.stringify({ c, inner })}`);
  };
  const panel = async (label) => {
    const r = await p.evaluate(() => {
      const m = document.getElementById('rankPanel'), b = m.getBoundingClientRect();
      const scroll = [m, ...m.querySelectorAll('*')].filter((e) => (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).map((e) => e.id || e.className);
      const els = [...m.querySelectorAll('.hr-rankhead, #lbRun, #lbForm, #rankBody, #rankBest, .hr-rankfoot button')].filter((e) => e.getBoundingClientRect().width > 0);
      const over = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        const a = els[i].getBoundingClientRect(), c = els[j].getBoundingClientRect();
        if (!els[i].contains(els[j]) && !els[j].contains(els[i]) && a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) over.push(`${els[i].id || els[i].className}×${els[j].id || els[j].className}`);
      }
      return { scroll, over, inside: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 };
    });
    if (r.scroll.length || r.over.length || !r.inside) bad.push(`${label} ${JSON.stringify(r)}`);
  };
  const look = () => p.evaluate(() => {
    const shown = (id) => { const e = document.getElementById(id); return !!e && e.getBoundingClientRect().width > 0; };
    const on = (id) => !!document.getElementById(id)?.classList.contains('on');
    const b = document.getElementById('lbPostBest');
    return {
      dist: on('rankMetricDist'), throw: on('rankMetricThrow'), metrics: shown('rankMetricDist') || shown('rankMetricThrow'),
      periods: shown('rankTabs'), today: on('rankTabToday'), all: on('rankTabAll'),
      sub: document.getElementById('rankSub')?.textContent, best: document.getElementById('rankBest')?.textContent,
      scores: [...document.querySelectorAll('#rankTable .hr-rankscore')].map((e) => e.textContent.trim()),
      icons: document.querySelectorAll('#rankTable .hr-rankscore .hr-coin').length,
      cta: b ? { text: b.textContent, disabled: b.disabled } : null,
      run: shown('lbRun'), form: shown('lbForm'), ask: document.querySelector('#lbForm .hr-lbask')?.textContent ?? null,
      btns: [...document.querySelectorAll('#lbRun button')].map((e) => e.id).join(),
      distDone: document.getElementById('lbDoneDist')?.textContent ?? null, throwDone: document.getElementById('lbDoneThrow')?.textContent ?? null,
    };
  });
  const settle = async () => { await step(p, 1); await sleep(p, 250); };
  const submit = async () => { await p.fill('#lbNick', 'Pip'); if (mobile) await p.click('#lbPost'); else await p.press('#lbNick', 'Enter'); await sleep(p, 500); await step(p, 1); };

  // the READY card: metres, lookup only (no post button, no posted line)
  const card = await p.evaluate(() => ({ rows: document.querySelectorAll('#rankCard .hr-rcardrow').length, first: document.querySelector('#rankCard .hr-rcardscore')?.textContent, mine: document.querySelector('#rankCard .hr-rcardmine')?.textContent, head: document.getElementById('rankCardOpen').textContent, post: !!document.getElementById('rankCardPost'), done: !!document.getElementById('rankCardDone') }));
  if (card.rows !== 5 || !/^[\d,]+ m$/.test(card.first ?? '') || card.first !== '2,000 m' || !card.mine?.includes(text.mine) || !card.head.includes(text.head) || card.post || card.done) bad.push(`card ${JSON.stringify(card)}`);
  await clash('READY');
  await snap(p, `E68-ready_${tag}.png`);

  // the READY panel is a lookup only: distance first, with the Today / All time tabs
  await p.click('#rankCardOpen'); await settle();
  let v = await look();
  if (!v.dist || v.throw || !v.periods || !v.all || v.scores.length !== 20 || !v.scores.every((s) => s.endsWith(' m')) || v.icons !== 0 || !v.best?.includes('1,728 m') || v.cta || v.run || v.form) bad.push(`distance ${JSON.stringify(v)}`);
  await panel('distance');
  await snap(p, `E68-dist_${tag}.png`);
  await p.click('#rankTabToday'); await settle();
  v = await look();
  if (!v.today || v.all || !v.dist || gets.at(-1) !== 'eq.haulerang_dist_daily') bad.push(`today ${JSON.stringify({ v, gets })}`);
  await panel('today');
  await p.click('#rankTabAll'); await settle();
  if (!gets.includes('eq.haulerang_dist') || !(await look()).all) bad.push(`all time ${JSON.stringify(gets)}`);

  // the coin tab: bare numbers with the coin, no period tabs
  await p.click('#rankMetricThrow'); await settle();
  v = await look();
  if (!v.throw || v.dist || v.periods || !v.sub?.includes(text.sub) || v.scores.length !== 20 || !v.scores.every((s) => /^[\d,]+$/.test(s)) || v.icons !== 20 || !v.best?.includes('1,234') || v.cta || v.run || v.form) bad.push(`coins ${JSON.stringify(v)}`);
  await panel('coins');
  await snap(p, `E68-throw_${tag}.png`);
  await p.click('#rankBack'); await step(p, 1);

  // the Run Summary posts this run's own records: its distance to the all-time distance board, its coin throw to the coin board
  await throwAnd(p, 'catch'); await throwAnd(p, 'catch'); await throwAnd(p, 'far'); await step(p, 2);
  const sum = await p.evaluate(() => { const s = window.__hr.game.summary; return { far: Math.round(s.distanceM), coins: s.bestThrowCoins, post: window.__hr.lb.post }; });
  if (!(sum.far > 0 && sum.coins > 0 && sum.far !== 1728 && sum.coins !== 1234) || sum.post.dist !== 'ask' || sum.post.throw !== 'ask') bad.push(`run ${JSON.stringify(sum)}`);
  await p.click('#lbPostOpen'); await settle();
  v = await look();
  if (!v.run || v.form || v.cta || v.btns !== 'lbPostDist,lbPostThrow') bad.push(`run card ${JSON.stringify(v)}`);
  const runTexts = await p.evaluate(() => ({ dist: document.getElementById('lbRunDist')?.textContent ?? '', coin: document.getElementById('lbRunThrow')?.textContent ?? '' }));
  if (!runTexts.dist.includes(`${sum.far.toLocaleString('en-US')} m`) || runTexts.dist.includes('1,728') || !runTexts.coin.includes(sum.coins.toLocaleString('en-US')) || runTexts.coin.includes('1,234')) bad.push(`run texts ${JSON.stringify({ runTexts, sum })}`);
  await panel('run card');
  await snap(p, `E68-run_${tag}.png`);
  await p.click('#lbPostDist'); await settle();
  v = await look();
  if (!v.form || v.metrics || v.periods || v.run || v.ask !== text.askDist(`${sum.far.toLocaleString('en-US')} m`)) bad.push(`distance form ${JSON.stringify(v)}`);
  await panel('distance form');
  await submit();
  v = await look();
  if (posts.length !== 1 || JSON.stringify(posts[0]) !== JSON.stringify({ game_slug: 'haulerang', mode: 'haulerang_dist', nickname: 'Pip', score: sum.far, wave: 0 }) || v.distDone !== text.posted || v.btns !== 'lbPostThrow' || (!mobile && !v.metrics)) bad.push(`distance post ${JSON.stringify({ posts, v, sum })}`);
  await panel('distance posted');
  await p.click('#lbPostThrow'); await settle();
  v = await look();
  if (!v.form || v.metrics || v.periods || v.run || v.ask !== text.askThrow(sum.coins.toLocaleString('en-US'))) bad.push(`coin form ${JSON.stringify(v)}`);
  await panel('coin form');
  await submit();
  v = await look();
  if (posts.length !== 2 || JSON.stringify(posts[1]) !== JSON.stringify({ game_slug: 'haulerang', mode: 'haulerang_throw', nickname: 'Pip', score: sum.coins, wave: 0 }) || v.throwDone !== text.posted || v.btns !== '' || !v.throw) bad.push(`coin post ${JSON.stringify({ posts, v, sum })}`);
  await panel('coin posted');
  await snap(p, `E68-throw-posted_${tag}.png`);
  await p.click('#rankBack'); await step(p, 1);
  const after = await p.evaluate(() => ({ post: window.__hr.lb.post, btns: [...document.getElementById('lbStrip').querySelectorAll('button')].map((b) => b.id).join(), state: window.__hr.game.state }));
  if (after.post.dist !== 'sent' || after.post.throw !== 'sent' || after.btns !== 'lbView' || after.state !== 'RUN_SUMMARY') bad.push(`strip ${JSON.stringify(after)}`);
  await p.click('#btnAgain'); await step(p, 2);
  await clash('READY again');
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, `${tag} posts=${posts.map((x) => `${x.mode}:${x.score}`).join(',')}${bad.length ? ` BAD ${bad.join('; ')}` : ' no overlap, no scroll'}`];
};
cases['E68_1280x720'] = e68(1280, 720, false, 'en-US');
cases['E68_907x510'] = e68(907, 510, false, 'en-US');
cases['E68_844x390m'] = e68(844, 390, true, 'ko-KR');
cases['E68_390x844m'] = e68(390, 844, true, 'ko-KR');

// Run Summary revamp: success and failure (with the ad rescue) show only the score, the ranking strip and their buttons;
// nothing overlaps (toast included), nothing scrolls, inside the viewport; screenshots summary_{catch,miss}_<size>
const e69 = (vw, vh, mobile, locale) => async () => {
  const bad = [], tag = `${vw}x${vh}`;
  const p = await open({ viewport: { width: vw, height: vh }, locale, query: DEFAULT_QUERY + '&lb=on' + (mobile ? '&device=mobile' : ''), init: adSave({ orders: { day: '2026-12-12', rerolledToday: false, active: [{ id: 'catches10', progress: 9, done: false, claimed: false }, { id: 'acorn1', progress: 0, done: false, claimed: false }, { id: 'runBank800', progress: 0, done: false, claimed: false }] } }) });
  await p.ctx.route('https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await bootReady(p); await step(p, 2); // not hookReady: the streak save stays, so the miss offers the rescue
  const look = () => p.evaluate(() => {
    const panel = document.getElementById('summary'); if (!panel) return null;
    const rect = (e) => e.getBoundingClientRect();
    const parts = [...panel.querySelectorAll('h2, .hr-scorebox, .hr-sumsub span, #lbStrip, .hr-btnrow button, #adNote'), ...document.querySelectorAll('.hr-toast')].filter((e) => rect(e).width > 0 && rect(e).height > 0);
    const name = (e) => e.id || e.className || e.tagName;
    const overlap = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = rect(parts[i]), b = rect(parts[j]);
      if (!parts[i].contains(parts[j]) && !parts[j].contains(parts[i]) && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) overlap.push(`${name(parts[i])}×${name(parts[j])}`);
    }
    const outside = [panel, ...parts].filter((e) => { const r = rect(e); return r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; }).map(name);
    // (the Workshop's red dot hangs over its corner on purpose, so that button's scroll width is not a clipped label)
    const clipped = [...panel.querySelectorAll('h2, button:not(.hr-dot), .hr-scorebox, .hr-sumsub span')].filter((e) => e.scrollWidth > e.clientWidth + 1).map(name);
    const scroll = [panel.scrollHeight - panel.clientHeight, panel.scrollWidth - panel.clientWidth, document.documentElement.scrollWidth - innerWidth];
    return { overlap, outside, clipped, scroll, title: panel.querySelector('h2')?.textContent ?? '', buttons: [...panel.querySelectorAll('.hr-btnrow button')].map((b) => b.id).join(), dist: document.getElementById('sumDist')?.textContent ?? '', coins: !!document.getElementById('sumCoins'), dropped: !!document.getElementById('sumDropped'), strip: !!document.getElementById('lbStrip') };
  });
  const check = async (label, buttons) => {
    await p.waitForTimeout(300);
    const v = await look();
    if (!v || v.overlap.length || v.outside.length || v.clipped.length || v.scroll.some((s) => s > 1) || v.buttons !== buttons || !/ m$/.test(v.dist) || !v.title || !v.strip || (label === 'catch' ? !v.coins : !v.dropped)) bad.push(`${label} ${JSON.stringify(v)}`);
    await snap(p, `summary_${label}_${tag}.png`);
  };
  // a catch that also completes an order: the toast is up while the summary shows
  await holdSpace(p, 14);
  let g = await G(p), n = 0;
  while (g.state === 'FLIGHT' && n++ < 3000) { if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 1.5) await p.keyboard.press('Space'); await step(p, 1); g = await G(p); }
  await step(p, 60);
  await check('catch', 'btnAgain,btnWorkshop');
  await p.click('#btnAgain'); await step(p, 2);
  await holdSpace(p, 36); await step(p, 20); await p.evaluate(() => window.__hr.game.forceEnd('stall')); await step(p, 70);
  await check('miss', 'btnRescue,btnAgain,btnWorkshop');
  if (p.errs.length) bad.push(`errors=${p.errs.join('|')}`);
  await p.ctx.close();
  return [bad.length === 0, bad.length ? bad.join('; ') : `catch + miss Run Summary: no overlap, no scroll, buttons in order (${tag})`];
};
cases['E69_1280x720'] = e69(1280, 720, false, 'en-US');
cases['E69_907x510'] = e69(907, 510, false, 'en-US');
cases['E69_844x390m'] = e69(844, 390, true, 'ko-KR');
cases['E69_390x844m'] = e69(390, 844, true, 'ko-KR');
export { open, hookReady };

/** run one case: an exception is a FAIL; a failed case's pages are captured before its contexts close */
async function runCase(id) {
  const s = Date.now(), own = [];
  let r;
  try { r = await running.run(own, cases[id]); } catch (e) { r = [false, 'EXCEPTION ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' ')]; }
  const res = { pass: !!r[0], detail: r[1], ms: Date.now() - s, at: new Date().toISOString() };
  if (!res.pass && !NO_SHOTS) {
    let n = 0;
    for (const page of own.flatMap((o) => o.ctx.pages())) {
      n++;
      await page.screenshot({ path: `${FAILS}/${id}${n > 1 ? `_${n}` : ''}.png`, timeout: 5000 }).catch(() => undefined);
    }
  }
  for (const o of own) await o.close().catch(() => undefined);
  console.log(`${res.pass ? 'PASS' : 'FAIL'} ${id} (${res.ms} ms) ${String(res.detail).replace(/\s*\n\s*/g, ' ')}`); // one line per case
  return res;
}

const unknown = SMOKE.filter((id) => !cases[id]);
if (unknown.length) throw new Error(`SMOKE names no such case: ${unknown}`);
const ids = Object.keys(cases).filter((id) => (TIER !== 'smoke' || SMOKE.includes(id)) && (!ONLY || ONLY.test(id)));
const t0 = Date.now();
const results = new Map();
const queue = WORKERS > 1 ? ids.filter((id) => !SERIAL.test(id)) : ids.slice();
const alone = WORKERS > 1 ? ids.filter((id) => SERIAL.test(id)) : [];
console.log(`${ids.length} cases (${TIER}), WORKERS=${WORKERS}, ${alone.length} run alone at the end, screenshots ${SAVE ? `-> ${SHOTS}` : NO_SHOTS ? 'off' : `on failure -> ${FAILS}`}`);
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) results.set(id, await runCase(id));
}));
for (const id of alone) results.set(id, await runCase(id));

// one write, after every worker is done, in case order; merged over what earlier chunked runs left
const report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, 'utf8')) : {};
for (const id of ids) report[id] = results.get(id);
writeFileSync(REPORT, JSON.stringify(report, null, 1));
await browser.close(); srv.close();
const failed = ids.filter((id) => !results.get(id).pass);
console.log(`${failed.length ? `FAILED ${failed.length}/${ids.length}: ${failed.join(' ')}` : `ALL PASSED ${ids.length}/${ids.length}`} in ${Date.now() - t0} ms -> ${REPORT}`);
process.exit(failed.length ? 1 : 0);
