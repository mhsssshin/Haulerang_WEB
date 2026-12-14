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
