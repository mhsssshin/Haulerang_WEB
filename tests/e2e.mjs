// npm run test:e2e — Playwright Chromium against the built dist/ (run `npm run build` first).
// ONLY=<regex> picks cases by id (e.g. ONLY='^E0'); REPORT=<path> overrides tests/e2e-report.json (chunked runs merge
// into the same file). CHROME=<path> uses an installed Chrome instead of Playwright's Chromium.
import { chromium } from 'playwright';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const REPORT = process.env.REPORT || 'tests/e2e-report.json';
const SHOTS = 'docs/screens';
mkdirSync(SHOTS, { recursive: true });
if (!existsSync('dist/index.html')) { console.error('dist/ missing: run `npm run build` first'); process.exit(1); }

const srv = await serve('dist', 0);
const BASE = `http://127.0.0.1:${srv.port}/index.html`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, 'utf8')) : {};

/** TEST_PLAN §3 default flags; `sdk: 'real'` loads the real SDK script (network), anything else blocks it */
export const DEFAULT_QUERY = 'nosdk=1&test=1&manual=1&adfast=1&seed=7&day=2026-12-12';
async function open({ query = DEFAULT_QUERY, viewport = { width: 1280, height: 720 }, sdk = 'blocked', locale = 'en-US', init } = {}) {
  const ctx = await browser.newContext({ viewport, locale, deviceScaleFactor: 1 });
  if (sdk !== 'real') await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
  if (init) await ctx.addInitScript(init);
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
const hookReady = (p) => p.waitForFunction(() => window.__hr && window.__hr.ready === true, null, { timeout: 15000 });

export const cases = {
  async E00() { // smoke: loads, canvas present, zero console errors/warnings from our code (QA row 1)
    const p = await open();
    await p.waitForLoadState('load');
    await p.waitForTimeout(300);
    const canvas = await p.evaluate(() => { const c = document.getElementById('stage'); return c ? { w: c.width, h: c.height, tag: c.tagName } : null; });
    const px = await p.evaluate(() => { const c = document.getElementById('stage'); const d = c.getContext('2d').getImageData(640, 60, 1, 1).data; return [d[0], d[1], d[2]]; });
    await p.screenshot({ path: `${SHOTS}/boot_1280x720.png` });
    await p.ctx.close();
    const ok = canvas?.tag === 'CANVAS' && px.some((v) => v > 0) && p.errs.length === 0 && p.warns.length === 0;
    return [ok, `canvas=${JSON.stringify(canvas)} pixel=${px} errors=${p.errs.length} warnings=${p.warns.length} ${p.errs.concat(p.warns).join(' | ')}`];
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
    // the one button: mouse down on the play area for 20 ticks, then up → tick log shows press, held, release
    await p.mouse.down(); await p.evaluate(() => window.__hr.step(20)); await p.mouse.up(); await p.evaluate(() => window.__hr.step(3));
    const log = await p.evaluate(() => window.__hr.input.log.map((x) => `${+x.pressed}${+x.released}${+x.down}`).join(''));
    const t0 = await p.evaluate(() => window.__hr.ticks);
    await p.keyboard.press('KeyP');
    const pausedTicks = await p.evaluate(() => { window.__hr.step(10); return window.__hr.ticks; });
    const calls = await p.evaluate(() => window.__hr.sdk.calls);
    await p.screenshot({ path: `${SHOTS}/input_e03_1280x720.png` });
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
    const loaded = await p.waitForFunction(() => window.__hr && window.__hr.ready, null, { timeout: 25000 }).then(() => true, () => false);
    if (!loaded) { const env = await p.evaluate(() => typeof window.CrazyGames); await p.ctx.close(); return [false, `boot did not finish (CrazyGames=${env}) errors=${p.errs.join('|')}`]; }
    const r = await p.evaluate(async () => {
      const h = window.__hr;
      const boot = h.sdk.calls;
      const ad = await Promise.race([h.sdk.requestAd('rewarded'), new Promise((ok) => setTimeout(() => ok(['pending']), 40000))]);
      h.sdk.happytime('pb');
      return { env: h.env, boot, ad, kind: h.save.kind, all: h.sdk.calls };
    });
    await p.ctx.close();
    if (r.env !== 'local') return [r.env === 'stub' && /init:stub/.test(r.boot.join()), `SKIPPED: real SDK unreachable or not local (env=${r.env}), boot fell back cleanly: ${r.boot.join(',')}`];
    const order = ['loadingStart', 'init:local', 'data.getItem', 'loadingStop', 'gameplayStart'];
    const adLog = r.all.slice(r.all.indexOf('requestAd:rewarded'));
    const ok = JSON.stringify(r.boot) === JSON.stringify(order) && r.kind === 'sdk' && adLog[0] === 'requestAd:rewarded' && r.all.includes('happytime:refused:pb') && !r.all.includes('happytime') && p.errs.length === 0;
    return [ok, `env=${r.env} boot=${r.boot.join(',')} backend=${r.kind} ad=${JSON.stringify(r.ad)} adLog=${adLog.join(',')} errors=${p.errs.join('|')}`];
  },
};
export { open, hookReady };

const t0 = Date.now();
let failed = 0;
for (const [id, fn] of Object.entries(cases)) {
  if (ONLY && !ONLY.test(id)) continue;
  const s = Date.now();
  let r;
  try { r = await fn(); } catch (e) { r = [false, 'EXCEPTION ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' ')]; }
  report[id] = { pass: !!r[0], detail: r[1], ms: Date.now() - s, at: new Date().toISOString() };
  if (!r[0]) failed++;
  console.log(`${r[0] ? 'PASS' : 'FAIL'} ${id} (${Date.now() - s} ms) ${r[1]}`);
}
writeFileSync(REPORT, JSON.stringify(report, null, 1));
await browser.close(); srv.close();
console.log(`${failed ? 'FAILED' : 'ALL PASSED'} in ${Date.now() - t0} ms -> ${REPORT}`);
process.exit(failed ? 1 : 0);
