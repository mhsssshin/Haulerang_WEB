// npm run covers / npm run preview_video (step 1): renders store scenes from the real game in dist/ with Playwright.
//   node scripts/record_store.mjs covers            → store_assets/src/scene_{landscape,portrait,square}.png (clean, no HUD)
//   node scripts/record_store.mjs video [seg …]     → store_assets/.frames/<seg>/f0000.jpg … at 30 fps (2 ticks per frame)
// Everything is deterministic (?manual=1, fixed seeds, __hr.stepExact keeps exactly 1 tick per 1/60 s frame no matter
// how long a screenshot takes), so a segment can be re-recorded alone under a 2-minute command limit.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { serve } from '../tests/serve.mjs';

const OUT = 'store_assets';
const FRAMES = `${OUT}/.frames`;
if (!existsSync('dist/index.html')) { console.error('dist/ missing: run npm run build first'); process.exit(1); }

const DAY = '2026-12-12';
const daily = { lastBasketDay: DAY, loginStreak: 1, lastSeenDay: DAY };
// today's orders already done and claimed: no order toasts over the footage
const orders = { day: DAY, active: ['pears5', 'apples8', 'melons2'].map((id) => ({ id, progress: 99, done: true, claimed: true })), rerolledToday: true };
const settings = { locale: 'en' };
const maxed = { arm: 12, twist: 10, aerofoil: 8, grip: 8, snag: 6, counterweight: 8 };
/** saves per scene: a mid-game Orchard player, a Cliffs player, an end-game Cloud Isles player */
const SAVES = {
  orchard: { v: 1, coins: 640, bestM: 92, throwsTotal: 40, runsTotal: 12, daily, orders, settings, upgrades: { arm: 3, twist: 3, aerofoil: 2, grip: 6, snag: 4, counterweight: 6 } },
  cliffs: { v: 1, coins: 4200, bestM: 520, throwsTotal: 160, runsTotal: 50, daily, orders, settings, relics: ['kite', 'weathervane'], upgrades: { arm: 7, twist: 6, aerofoil: 6, grip: 8, snag: 6, counterweight: 8 } },
  isles: { v: 1, coins: 52000, bestM: 1900, throwsTotal: 400, runsTotal: 120, daily, orders, settings, relics: ['kite', 'weathervane', 'bell', 'sunCompass'], upgrades: maxed, trails: { owned: ['none', 'rainbow'], equipped: 'rainbow' } },
};

async function open(browser, srv, save, { width = 1920, height = 1080, seed = 7 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US' });
  await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
  await ctx.addInitScript(`localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify(save))});`);
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`http://127.0.0.1:${srv.port}/index.html?nosdk=1&test=1&manual=1&seed=${seed}&day=${DAY}`);
  await p.waitForFunction(() => window.__hr && window.__hr.ready === true, null, { timeout: 15000 });
  await p.evaluate(() => window.__hr.stepExact(4));
  p.ctx = ctx;
  return p;
}
const G = (p) => p.evaluate(() => { const g = window.__hr.game; return { state: g.state, phase: g.phase, x: g.x, ttH: g.ticksToHand }; });

// ── covers: staged, HUD-free scenes with a fixed camera ──
async function covers(browser, srv) {
  mkdirSync(`${OUT}/src`, { recursive: true });
  const haul = ['apple', 'gem']; // two items: more would hide the boomerang itself
  const shots = [
    // landscape: Pip lower-left reaching for a loaded boomerang swinging home; the title goes top-right
    { name: 'scene_landscape', w: 1920, h: 1080, m: 9, cam: { x: 161, y: 157, z: 1.75 } },
    // portrait/square: rendered landscape at a tighter zoom, then cover-cropped around Pip and the boomerang
    { name: 'scene_portrait', w: 1920, h: 1080, m: 4.5, cam: { x: -18, y: 150, z: 2.1 } },
    { name: 'scene_square', w: 1920, h: 1080, m: 6, cam: { x: 20, y: 150, z: 2.0 } },
  ];
  for (const s of shots) {
    const p = await open(browser, srv, SAVES.isles, { width: s.w, height: s.h });
    await p.evaluate(({ m, haul, cam }) => {
      window.__hr.render.stage({ m, haul, returning: true, trail: 'rainbow' });
      window.__hr.render.cover({ cam, pose: 'catch', noHud: true });
    }, { m: s.m, haul, cam: s.cam });
    await p.addStyleTag({ content: '#ui { display: none !important; }' }); // covers: title only, no buttons
    await p.evaluate(() => window.__hr.render.redraw());
    await p.locator('#stage').screenshot({ path: `${OUT}/src/${s.name}.png` });
    if (p.errs.length) throw new Error(`${s.name}: ${p.errs.join('|')}`);
    await p.ctx.close();
    console.log(`scene ${s.name}`);
  }
}

// ── video segments (30 fps: 2 ticks per frame) ──
async function recorder(p, seg) {
  const dir = `${FRAMES}/${seg}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  let n = 0;
  return {
    get n() { return n; },
    async shot() { await p.evaluate(() => window.__hr.stepExact(2)); await p.screenshot({ path: `${dir}/f${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); },
    async skip(frames) { await p.evaluate((k) => window.__hr.stepExact(k), frames * 2); },
  };
}
/** fly until `until(g)`; capture frames only when `capture(g)`; press to catch at ticks-to-hand ≤ 1 */
const landed = (g) => g.state !== 'FLIGHT' && g.state !== 'WINDUP';
async function fly(p, r, { capture = () => true, until = landed, maxFrames = 4000 } = {}) {
  for (let i = 0; i < maxFrames; i++) {
    const g = await G(p);
    if (until(g)) return g;
    if (g.state === 'FLIGHT' && g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 2) await p.keyboard.press('Space');
    if (capture(g)) await r.shot(); else await r.skip(1);
  }
  return G(p);
}
async function windUp(p, r, frames, capture = true) { // hold Space `frames` video frames (2 ticks each), then release
  await p.keyboard.down('Space');
  for (let i = 0; i < frames; i++) { if (capture) await r.shot(); else await r.skip(1); }
  await p.keyboard.up('Space');
}

const SEGMENTS = {
  async orchard(browser, srv) { // 0.5 → ~7 s: wind-up, PERFECT release, snags, the sagging return, the catch + coins
    const p = await open(browser, srv, SAVES.orchard, { seed: 11 });
    const r = await recorder(p, 'orchard');
    for (let i = 0; i < 6; i++) await r.shot();
    await windUp(p, r, 18);
    let outF = 0;
    const end = await fly(p, r, { capture: (g) => g.state === 'WINDUP' || (g.phase === 'OUT' && outF++ < 80) || (g.phase === 'RETURN' && g.ttH !== null && g.ttH < 75) });
    for (let i = 0; i < 36; i++) await r.shot();
    await p.ctx.close();
    return [r.n, end.state];
  },
  async cliffs(browser, srv) { // a far Cliffs throw: outbound glimpse, then the return and a clutch catch
    const p = await open(browser, srv, SAVES.cliffs, { seed: 23 });
    const r = await recorder(p, 'cliffs');
    await windUp(p, r, 18, false);
    let shotOut = 0;
    const end = await fly(p, r, { capture: (g) => (g.phase === 'OUT' && g.x > 2600 && shotOut++ < 55) || (g.phase === 'RETURN' && g.ttH !== null && g.ttH < 80) });
    for (let i = 0; i < 36; i++) await r.shot();
    await p.ctx.close();
    return [r.n, end.state];
  },
  async isles(browser, srv) { // end game: zoomed far out over the Cloud Isles with a rainbow trail
    const p = await open(browser, srv, SAVES.isles, { seed: 5 });
    const r = await recorder(p, 'isles');
    await windUp(p, r, 18, false);
    let k = 0;
    const end = await fly(p, r, { capture: (g) => g.phase === 'OUT' && g.x > 14500, until: (g) => landed(g) || (g.x > 14500 && k++ >= 110) });
    await p.ctx.close();
    return [r.n, end.state];
  },
  async workshop(browser, srv) { // the Workshop: an upgrade bought (level bar fills, stat line updates)
    const p = await open(browser, srv, { ...SAVES.cliffs, coins: 18400 }, { seed: 23 }); // Arm Lv7→8 costs 14,549 (BALANCE §6)
    const r = await recorder(p, 'workshop');
    // store video: no ad button on screen (STORE_ASSETS_PLAN §2: no promo or ad UI in previews); the Tailwind row is hidden
    await p.addStyleTag({ content: '.hr-tw { visibility: hidden !important; }' });
    await p.click('#workshopBtn');
    for (let i = 0; i < 24; i++) await r.shot();
    await p.click('#buy_arm');
    for (let i = 0; i < 52; i++) await r.shot();
    await p.ctx.close();
    return [r.n, 'workshop'];
  },
};

const mode = process.argv[2];
const srv = await serve('dist', 0);
const browser = await chromium.launch();
try {
  if (mode === 'covers') await covers(browser, srv);
  else if (mode === 'video') {
    const segs = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(SEGMENTS);
    const log = {};
    for (const s of segs) {
      const t0 = Date.now();
      const [frames, state] = await SEGMENTS[s](browser, srv);
      log[s] = { frames, state };
      console.log(`segment ${s}: ${frames} frames (${(frames / 30).toFixed(1)} s) end=${state} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    mkdirSync(FRAMES, { recursive: true });
    writeFileSync(`${FRAMES}/segments-${segs.join('_')}.json`, JSON.stringify(log, null, 1));
  } else { console.error('usage: node scripts/record_store.mjs covers | video [orchard cliffs isles workshop]'); process.exitCode = 2; }
} finally {
  await browser.close(); srv.close();
}
