// npm run preview_video (step 1): renders store scenes from the real game in dist/ with Playwright.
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
const hintsSeen = ['holdToWind', 'releaseToThrow', 'holdToStretch', 'tapToCatch', 'heavyHaul', 'relic', 'misty']; // no tutorial text over the footage
const rainbow = { owned: ['none', 'rainbow'], equipped: 'rainbow' };
/** saves per scene: a Meadows player (hook, catch, rescue), an Orchard player about to bring the first relic home, a buyer */
const SAVES = {
  meadows: { v: 1, coins: 900, bestM: 230, throwsTotal: 60, runsTotal: 18, daily, orders, settings, hintsSeen, relics: ['kite', 'weathervane'], trails: rainbow, upgrades: { arm: 6, twist: 5, aerofoil: 5, grip: 7, snag: 7, counterweight: 7 } },
  relic: { v: 1, coins: 640, bestM: 92, throwsTotal: 40, runsTotal: 12, daily, orders, settings, hintsSeen, trails: rainbow, upgrades: { arm: 4, twist: 4, aerofoil: 3, grip: 7, snag: 6, counterweight: 7 } },
  buyer: { v: 1, coins: 18400, bestM: 520, throwsTotal: 160, runsTotal: 50, daily, orders, settings, hintsSeen, relics: ['kite', 'weathervane'], upgrades: { arm: 7, twist: 6, aerofoil: 6, grip: 8, snag: 6, counterweight: 8 } },
};

async function open(browser, srv, save, { width = 1920, height = 1080, seed = 7 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US' });
  await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
  await ctx.addInitScript(`localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify(save))});`);
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`http://127.0.0.1:${srv.port}/index.html?nosdk=1&test=1&manual=1&seed=${seed}&day=${DAY}`);
  await p.waitForFunction(() => window.__hr && window.__hr.ready === true, null, { timeout: 15000 });
  await p.addStyleTag({ content: '.hr-toast { display: none !important; }' }); // long one-line toasts run off the frame
  await p.evaluate(() => window.__hr.stepExact(4));
  p.ctx = ctx;
  return p;
}
const G = (p) => p.evaluate(() => { const g = window.__hr.game; return { state: g.state, phase: g.phase, x: g.x, ttH: g.ticksToHand }; });

// ── video segments (30 fps: 2 ticks per frame) ──
// Each frame is two shots of the same tick: the full 16:9 game (f####.jpg) and a follow-cam crop around the boomerang
// (p####.jpg, CROP_W × 1080) that the portrait video stacks under it, so no still backdrop or black bar is ever shown.
const CROP_W = 1152;
async function recorder(p, seg) {
  const dir = `${FRAMES}/${seg}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  let n = 0, cx = CROP_W / 2;
  return {
    get n() { return n; },
    /** focus: a fixed crop centre in screen px (menus); null = follow the boomerang, resting on Pip */
    async shot(focus = null) {
      await p.evaluate(() => window.__hr.stepExact(2));
      const bx = await p.evaluate(() => { const h = window.__hr, l = h.render.layout, bladeX = h.render.cam.bx; return bladeX === null ? null : l.x + bladeX * l.w / 1280; });
      const want = Math.max(CROP_W / 2, Math.min(1920 - CROP_W / 2, focus ?? bx ?? CROP_W / 2));
      cx = n === 0 || focus !== null ? want : cx + (want - cx) * 0.18;
      const name = String(n++).padStart(4, '0');
      await p.screenshot({ path: `${dir}/f${name}.jpg`, type: 'jpeg', quality: 93 });
      await p.screenshot({ path: `${dir}/p${name}.jpg`, type: 'jpeg', quality: 93, clip: { x: Math.round(cx - CROP_W / 2), y: 0, width: CROP_W, height: 1080 } });
    },
    async skip(frames) { await p.evaluate((k) => window.__hr.stepExact(k), frames * 2); },
  };
}
const shots = async (r, n, focus = null) => { for (let i = 0; i < n; i++) await r.shot(focus); };
/** step without capturing until `until(g)`; never presses */
async function skipTo(p, r, until, maxFrames = 4000) {
  for (let i = 0; i < maxFrames; i++) { const g = await G(p); if (until(g)) return g; await r.skip(1); }
  throw new Error('scene never reached');
}
/** capture `frames` frames; with catchIt, press as the blade reaches the glove */
async function roll(p, r, frames, { catchIt = true } = {}) {
  for (let i = 0; i < frames; i++) {
    const g = await G(p);
    if (catchIt && g.state === 'FLIGHT' && g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 2) await p.keyboard.press('Space');
    await r.shot();
  }
  return G(p);
}
const nearHand = (g) => g.state !== 'WINDUP' && (g.state !== 'FLIGHT' || (g.phase === 'RETURN' && g.ttH !== null && g.ttH < 56));
const check = (cond, what) => { if (!cond) throw new Error(`scene check failed: ${what}`); };

const SEGMENTS = {
  async story(browser, srv) { // one session: hook throw → catch → the first miss, rescued by the free save
    const p = await open(browser, srv, SAVES.meadows, { seed: 11 });
    const hook = await recorder(p, 'hook');
    await p.keyboard.press('Space'); // one tap: the reels spin for 24 ticks and launch — no still opening
    await roll(p, hook, 165);
    const katch = await recorder(p, 'catch');
    await skipTo(p, katch, nearHand);
    const caught = await roll(p, katch, 70);
    check(await p.evaluate(() => window.__hr.game.streak) === 1, `first throw caught (state ${caught.state})`);
    const rescue = await recorder(p, 'rescue');
    await skipTo(p, rescue, (g) => g.state === 'READY');
    await p.keyboard.press('Space');
    await rescue.skip(1);
    await skipTo(p, rescue, nearHand);
    await roll(p, rescue, 72, { catchIt: false });
    check(await p.evaluate(() => window.__hr.game.save.rescued), 'the free save took the miss');
    await p.ctx.close();
    return [hook.n + katch.n + rescue.n, 'rescued'];
  },
  async relic(browser, srv) { // the first relic (Golden Kite) snagged and brought home: slow-mo and banner
    const p = await open(browser, srv, SAVES.relic, { seed: 5 });
    const r = await recorder(p, 'relic');
    await p.keyboard.press('Space');
    await r.skip(1);
    await skipTo(p, r, (g) => g.state === 'FLIGHT' && g.x > 700);
    await roll(p, r, 45);
    await skipTo(p, r, nearHand);
    const end = await roll(p, r, 70);
    check(await p.evaluate(() => window.__hr.save.data.relics.includes('kite')), `kite brought home (state ${end.state})`);
    await p.ctx.close();
    return [r.n, end.state];
  },
  async workshop(browser, srv) { // the Workshop: an upgrade bought (level bar fills, stat line updates)
    const p = await open(browser, srv, SAVES.buyer, { seed: 23 }); // Arm Lv7→8 costs 14,549 (BALANCE §6)
    const r = await recorder(p, 'workshop');
    // store video: no ad button on screen (STORE_ASSETS_PLAN §2: no promo or ad UI in previews); the Tailwind row is hidden
    await p.addStyleTag({ content: '.hr-tw { visibility: hidden !important; }' });
    await p.click('#workshopBtn');
    const box = await p.locator('#buy_arm').boundingBox();
    const focus = box.x + box.width / 2;
    await shots(r, 16, focus);
    await p.click('#buy_arm');
    await shots(r, 40, focus);
    await p.ctx.close();
    return [r.n, 'workshop'];
  },
};

const mode = process.argv[2];
const srv = await serve('dist', 0);
const browser = await chromium.launch();
try {
  if (mode === 'video') {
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
  } else { console.error('usage: node scripts/record_store.mjs video [story relic workshop]'); process.exitCode = 2; }
} finally {
  await browser.close(); srv.close();
}
