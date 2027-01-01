// npm run preview_video (step 1): renders store scenes from the real game in dist/ with Playwright.
//   node scripts/record_store.mjs video [seg …]     → store_assets/.frames/<seg>/f0000.jpg … at 30 fps (2 ticks per frame)
// Everything is deterministic (?manual=1, fixed seeds, __hr.stepExact keeps exactly 1 tick per 1/60 s frame no matter
// how long a screenshot takes; DOM timers and CSS animations run on the same clock, see CLOCK), so segments record at the
// same time, each in its own browser, and any one can be re-recorded alone under a 2-minute command limit.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { serve } from '../tests/serve.mjs';

const OUT = 'store_assets';
const FRAMES = `${OUT}/.frames`;
const PARALLEL = 3; // browsers recording at once
if (!existsSync('dist/index.html')) { console.error('dist/ missing: run npm run build first'); process.exit(1); }

const DAY = '2026-12-12';
const RANKING = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards**';
const common = {
  v: 2,
  daily: { lastBasketDay: DAY, loginStreak: 1, lastSeenDay: DAY, dailyRunDay: DAY },
  // today's orders already done and claimed: no order toasts over the footage
  orders: { day: DAY, active: ['pears5', 'apples8', 'melons2'].map((id) => ({ id, progress: 99, done: true, claimed: true })), rerolledToday: true },
  settings: { locale: 'en' },
  hintsSeen: ['holdToWind', 'releaseToThrow', 'holdToStretch', 'tapToCatch', 'heavyHaul', 'relic', 'misty'], // no tutorial text over the footage
  trails: { owned: ['none', 'rainbow'], equipped: 'rainbow' },
  summarySeen: true,
  tailwindThrowsLeft: 3, // the Workshop then shows "Tailwind on" where its rewarded "Ad" button would be
};
const cliffs = { ...common, throwsTotal: 60, runsTotal: 18, relics: ['kite', 'weathervane'], upgrades: { arm: 6, twist: 5, aerofoil: 5, grip: 6, snag: 6, counterweight: 3 } };
/** saves per scene: a Cliffs player, the same player after the Workshop (a stronger arm, a light counterweight: the throw
 *  comes home too heavy), and an Orchard player about to bring the first relic home. What the Workshop scene could buy is
 *  affordable at boot already, so no card asks for a tap ("TAP TO EVOLVE!"). The seeds below were picked so that no held
 *  item, and so no key label of the item queue, is on screen in the filmed parts */
const SAVES = {
  story: { ...cliffs, coins: 12000, bestM: 230, growth: { level: 9, xp: 900, gems: 30, perks: { income: 1, xp: 0, cost: 0 } } },
  miss: { ...cliffs, coins: 5654, bestM: 500, throwsTotal: 62, runsTotal: 19, growth: { level: 9, xp: 1000, gems: 12, perks: { income: 2, xp: 0, cost: 0 } }, upgrades: { ...cliffs.upgrades, arm: 7 } },
  relic: { ...common, coins: 640, bestM: 92, throwsTotal: 40, runsTotal: 12, relics: [], growth: { level: 5, xp: 300, gems: 6, perks: { income: 0, xp: 0, cost: 0 } }, upgrades: { arm: 4, twist: 4, aerofoil: 3, grip: 7, snag: 6, counterweight: 7 } },
};

/** runs in the page: its long timers and CSS animations advance with the recording, not with the (slow) wall clock */
const CLOCK = () => {
  const realSet = window.setTimeout.bind(window), realClear = window.clearTimeout.bind(window);
  const due = new Map();
  let now = 0, next = -1;
  window.setTimeout = (fn, ms, ...a) => { if (!(ms >= 300)) return realSet(fn, ms, ...a); due.set(next, { at: now + ms, fn: () => fn(...a) }); return next--; };
  window.clearTimeout = (id) => { if (!due.delete(id)) realClear(id); };
  /** one video frame: 2 ticks of the game, 1/30 s of the DOM; the ad session never ages (no midgame ad, no session bonus) */
  window.__frame = () => {
    const h = window.__hr, ms = 1000 / 30;
    h.ads.age((h.ads.session.startMs - performance.now()) / 1000);
    h.stepExact(2);
    now += ms;
    for (const [id, t] of [...due]) if (t.at <= now) { due.delete(id); t.fn(); }
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished') continue;
      a.pause();
      const at = Number(a.currentTime ?? 0) + ms, end = Number(a.effect?.getComputedTiming().endTime ?? Infinity);
      if (at >= end) a.finish(); else a.currentTime = at;
    }
  };
  /** what must never be on a recorded frame: ad buttons, toasts, tutorial text, the item queue's key label */
  window.__offLimits = () => {
    const g = window.__hr.game;
    const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; };
    const bad = [...document.querySelectorAll('#ui button')].filter((e) => seen(e) && /^\s*Ad\b/.test(e.textContent)).map((e) => `ad button ${e.id}`);
    bad.push(...[...document.querySelectorAll('.hr-toast, .hr-quip, .hr-evo, #adSpinner')].filter(seen).map((e) => `${e.className} "${e.textContent}"`));
    if (g.hint) bad.push(`hint "${g.hint}"`);
    if (g.pullTip) bad.push('throw tutorial');
    const v = window.__hr.render.vfx;
    if (v.queueShown && v.queue.length) bad.push(`item key label (${v.queue.join(', ')})`);
    return bad;
  };
};

const G = (p) => p.evaluate(() => { const g = window.__hr.game; return { state: g.state, phase: g.phase, x: g.x, ttH: g.ticksToHand }; });
const frame = (p) => p.evaluate(() => window.__frame());
/** press a DOM button without a pointer: no cursor and no hover look on the footage */
const tap = (p, id) => p.evaluate((i) => { const b = document.getElementById(i); if (!b || b.disabled) throw new Error(`#${i} cannot be pressed`); b.click(); }, id);
const centre = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return b.x + b.width / 2; };
/** step without capturing until `until(g)`; never presses */
async function skipTo(p, until, maxFrames = 4000) {
  for (let i = 0; i < maxFrames; i++) { const g = await G(p); if (until(g)) return g; await frame(p); }
  throw new Error('scene never reached');
}

async function open(browser, srv, save, { width = 1920, height = 1080, seed = 7 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US' });
  await ctx.route('https://**', (r) => r.abort()); // nothing leaves this machine …
  await ctx.route(RANKING, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' })); // … the online ranking (?lb=on) is an empty mock
  await ctx.addInitScript(`localStorage.setItem('haulerang_save_v1', ${JSON.stringify(JSON.stringify(save))});`);
  const p = await ctx.newPage();
  p.ctx = ctx; p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`http://127.0.0.1:${srv.port}/index.html?nosdk=1&test=1&manual=1&lb=on&seed=${seed}&day=${DAY}`);
  await p.waitForFunction(() => window.__hr && window.__hr.ready === true && window.__hr.lb.loaded, null, { timeout: 30000 });
  await p.addStyleTag({ content: '.hr-toast, .hr-quip { display: none !important; }' }); // pop-up one-liners: no toast text in the previews
  await p.evaluate(CLOCK);
  // a session's first throw carries the "TAP TO SPIN & THROW!" tip: spend it off camera
  await frame(p); await frame(p);
  await p.keyboard.press('Space');
  await skipTo(p, (g) => g.state === 'FLIGHT');
  await p.evaluate(() => window.__hr.game.forceEnd('ground'));
  await skipTo(p, (g) => g.state === 'RUN_SUMMARY');
  await tap(p, 'btnAgain');
  for (let i = 0; i < 75; i++) await frame(p); // its callout and dust are gone
  return p;
}

// ── video segments (30 fps: 2 ticks per frame) ──
// Each frame is two shots of the same tick: the full 16:9 game (f####.jpg) and a follow-cam crop around the boomerang
// (p####.jpg, CROP_W × 1080) that the portrait video stacks under it, so no still backdrop or black bar is ever shown.
const CROP_W = 1152;
/** `on` false: the same steps without a picture (a later segment replays the session up to its own start) */
function recorder(p, seg, on = true) {
  const dir = `${FRAMES}/${seg}`;
  if (on) { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); }
  let n = 0, cx = CROP_W / 2;
  return {
    get n() { return n; },
    /** focus: a crop centre in screen px (menus); null = follow the boomerang, resting on Pip */
    async shot(focus = null) {
      await frame(p);
      if (!on) return;
      const { bx, bad } = await p.evaluate(() => { const h = window.__hr, l = h.render.layout, bladeX = h.render.cam.bx; return { bx: bladeX === null ? null : l.x + bladeX * l.w / 1280, bad: window.__offLimits() }; });
      if (bad.length) throw new Error(`${seg} frame ${n}: ${bad.join(', ')}`);
      const want = Math.max(CROP_W / 2, Math.min(1920 - CROP_W / 2, focus ?? bx ?? CROP_W / 2));
      cx = n === 0 ? want : cx + (want - cx) * (focus === null ? 0.18 : 0.35);
      const name = String(n++).padStart(4, '0');
      await p.screenshot({ path: `${dir}/f${name}.jpg`, type: 'jpeg', quality: 93 });
      await p.screenshot({ path: `${dir}/p${name}.jpg`, type: 'jpeg', quality: 93, clip: { x: Math.round(cx - CROP_W / 2), y: 0, width: CROP_W, height: 1080 } });
    },
  };
}
const shots = async (r, n, focus = null) => { for (let i = 0; i < n; i++) await r.shot(focus); };
/** capture until `until(g, i)`, pressing as the blade reaches the glove */
async function roll(p, r, until, maxFrames = 400) {
  for (let i = 0; i < maxFrames; i++) {
    const g = await G(p);
    if (until(g, i)) return g;
    if (g.state === 'FLIGHT' && g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 2) await p.keyboard.press('Space');
    await r.shot();
  }
  throw new Error('scene did not end');
}
const nearHand = (ticks) => (g) => g.state !== 'WINDUP' && (g.state !== 'FLIGHT' || (g.phase === 'RETURN' && g.ttH !== null && g.ttH < ticks));
const onSummary = (g) => g.state === 'RUN_SUMMARY';
const check = (cond, what) => { if (!cond) throw new Error(`scene check failed: ${what}`); };
/** the summary as the player reads it */
const summary = (p) => p.evaluate(() => { const t = (id) => document.getElementById(id)?.textContent ?? null; return { title: t('sumTitle'), cause: t('sumCause'), dist: t('sumDist'), coins: t('sumCoins'), dropped: t('sumDropped'), rank: t('lbMsg'), again: t('btnAgain'), shop: t('btnWorkshop') }; });
const wallet = (p) => p.evaluate(() => { const d = window.__hr.save.data; return { coins: d.coins, gems: d.growth.gems, arm: d.upgrades.arm, income: d.growth.perks.income }; });
const MENU = 960; // crop centre of the summary

/** one session: throw → PERFECT! summary → Workshop (an upgrade, then a gem perk). `want` is the part to record: the
 *  parts before it are replayed without pictures, the ones after it are left out */
async function story(browser, srv, want) {
  const p = await open(browser, srv, SAVES.story, { seed: 28 });
  const part = (seg) => recorder(p, seg, seg === want);
  const done = async (r, note) => { check(p.errs.length === 0, p.errs.join()); await p.ctx.close(); return [r.n, note]; };
  const hook = part('hook');
  await p.keyboard.press('Space'); // one tap: the reels spin for 24 ticks and launch — no still opening
  await shots(hook, 118);
  if (want === 'hook') return done(hook, 'in flight');

  const katch = part('catch');
  await skipTo(p, nearHand(56));
  await roll(p, katch, onSummary);
  await shots(katch, 54, MENU);
  const win = await summary(p);
  check(/^(CATCH!|PERFECT!)$/.test(win.title) && /^\+[1-9]/.test(win.coins) && win.dist && win.rank && win.again && win.shop, `a catch summary (${JSON.stringify(win)})`);
  if (want === 'catch') return done(katch, `${win.title} ${win.dist} ${win.coins}`);

  const shop = part('workshop');
  await tap(p, 'btnWorkshop');
  await frame(p);
  const arm = await centre(p, '#card_arm'), w0 = await wallet(p);
  await shots(shop, 14, arm);
  await tap(p, 'buy_arm');
  await shots(shop, 32, arm);
  const w1 = await wallet(p);
  check(w1.arm === w0.arm + 1 && w1.coins < w0.coins, 'an upgrade was bought');
  await tap(p, 'tab_perks');
  await frame(p);
  const perk = await centre(p, '#perk_income');
  await shots(shop, 10, perk);
  await tap(p, 'buy_perk_income');
  await shots(shop, 22, perk);
  const w2 = await wallet(p);
  check(w2.income === w1.income + 1 && w2.gems < w1.gems, 'a gem perk was bought');
  return done(shop, `arm Lv${w1.arm}, coins ${w0.coins} → ${w1.coins}, gems ${w1.gems} → ${w2.gems}`);
}
const SEGMENTS = {
  hook: (b, srv) => story(b, srv, 'hook'),
  catch: (b, srv) => story(b, srv, 'catch'),
  workshop: (b, srv) => story(b, srv, 'workshop'),
  async miss(browser, srv) { // a greedy haul sags under the glove → failure summary (first throw of a run: no streak, so no rescue ad on it)
    const p = await open(browser, srv, SAVES.miss, { seed: 10239 });
    const r = recorder(p, 'miss');
    await p.keyboard.press('Space');
    await frame(p);
    check((await skipTo(p, nearHand(70))).state === 'FLIGHT', 'the miss happens at the glove, on camera');
    await roll(p, r, onSummary);
    await shots(r, 54, MENU);
    const lose = await summary(p);
    check(lose.cause && Number(lose.dropped) > 0 && lose.rank && lose.again && lose.shop, `a failure summary (${JSON.stringify(lose)})`);
    check(p.errs.length === 0, p.errs.join());
    await p.ctx.close();
    return [r.n, `${lose.cause} / ${lose.dist} / lost ${lose.dropped}`];
  },
  async relic(browser, srv) { // the first relic (Grandma's Kite) snagged and brought home: slow-mo and banner
    const p = await open(browser, srv, SAVES.relic, { seed: 907 });
    const r = recorder(p, 'relic');
    await p.keyboard.press('Space');
    await frame(p);
    await skipTo(p, (g) => g.state === 'FLIGHT' && g.x > 1130); // the relic is on the blade, its callout gone
    await shots(r, 40);
    await skipTo(p, nearHand(56));
    await roll(p, r, (g, i) => i >= 70);
    check(await p.evaluate(() => window.__hr.save.data.relics.includes('kite')), 'kite brought home');
    check(p.errs.length === 0, p.errs.join());
    await p.ctx.close();
    return [r.n, 'kite'];
  },
};

const mode = process.argv[2];
const segs = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(SEGMENTS);
if (mode !== 'video' || segs.some((s) => !SEGMENTS[s])) { console.error(`usage: node scripts/record_store.mjs video [${Object.keys(SEGMENTS).join(' ')}]`); process.exit(2); }
const srv = await serve('dist', 0);
const log = {}, todo = [...segs];
async function worker() {
  for (let s = todo.shift(); s; s = todo.shift()) {
    const t0 = Date.now(), browser = await chromium.launch();
    try {
      const [frames, state] = await SEGMENTS[s](browser, srv);
      log[s] = { frames, state };
      console.log(`segment ${s}: ${frames} frames (${(frames / 30).toFixed(1)} s) end=${state} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    } catch (e) { process.exitCode = 1; console.error(`segment ${s} FAILED:`, e); } finally { await browser.close(); }
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(PARALLEL, segs.length) }, worker));
  mkdirSync(FRAMES, { recursive: true });
  writeFileSync(`${FRAMES}/segments-${segs.join('_')}.json`, JSON.stringify(log, null, 1));
} finally { srv.close(); }
