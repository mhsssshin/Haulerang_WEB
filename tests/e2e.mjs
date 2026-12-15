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

// ── M1 helpers: drive the one button in ?manual=1 (each step = one frame of one tick) ──
const step = (p, n) => p.evaluate((k) => window.__hr.step(k), n);
const G = (p) => p.evaluate(() => { const g = window.__hr.game; return { state: g.state, phase: g.phase, x: g.x, y: g.y, ttH: g.ticksToHand, ghost: g.ghost, ghostDrawn: g.ghostDrawn, hint: g.hint, result: g.lastResult, streak: g.streak }; });
async function holdSpace(p, ticks) { await p.keyboard.down('Space'); await step(p, ticks); await p.keyboard.up('Space'); await step(p, 1); }
/** a save that skips the tutorial assist (lifetime throws ≥ 10) */
const seasonedSave = () => { localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); };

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
  async E01() { // cold load: title is the live READY screen, gameplayStart at READY, one press-and-release throws (QA 4)
    const p = await open();
    await hookReady(p); await step(p, 2);
    const ready = await G(p);
    const calls = await p.evaluate(() => window.__hr.sdk.calls);
    await p.screenshot({ path: `${SHOTS}/m1_ready_1280x720.png` });
    await p.keyboard.down('Space'); await step(p, 30);
    const wind = await G(p);
    await p.screenshot({ path: `${SHOTS}/m1_windup_1280x720.png` });
    await p.keyboard.up('Space'); await step(p, 50);
    const out = await G(p);
    await p.screenshot({ path: `${SHOTS}/m1_out_1280x720.png` });
    await p.ctx.close();
    const ok = ready.state === 'READY' && ready.hint === 'HOLD TO THROW' && calls.at(-1) === 'gameplayStart' && wind.state === 'WINDUP'
      && out.state === 'FLIGHT' && out.phase === 'OUT' && out.x > 50 && !out.ghostDrawn && p.errs.length === 0;
    return [ok, `ready=${ready.state} hint="${ready.hint}" lastCall=${calls.at(-1)} windup=${wind.state} hint2="${wind.hint}" after release=${out.state}/${out.phase} x=${out.x?.toFixed(0)} ghostInOut=${out.ghostDrawn} errors=${p.errs.join('|')}`];
  },
  async E02() { // first 3 throws are caught by assist; "TAP TO CATCH!" on the first return only; first catch banks ≥ 20 (QA 4)
    const p = await open();
    await hookReady(p); await step(p, 2);
    const per = [];
    for (let i = 0; i < 3; i++) {
      await holdSpace(p, 36);
      const hints = new Set(); let g = await G(p), n = 0;
      while (g.state === 'FLIGHT' && n++ < 400) { await step(p, 3); g = await G(p); if (g.phase === 'RETURN' && g.hint) hints.add(g.hint); if (i === 0 && g.phase === 'RETURN' && g.ttH !== null && g.ttH < 60 && !per.shot) { per.shot = true; await p.screenshot({ path: `${SHOTS}/m1_return_ghost_1280x720.png` }); } }
      if (i === 0) await p.screenshot({ path: `${SHOTS}/m1_caught_1280x720.png` });
      const coins = await p.evaluate(() => window.__hr.game.coins);
      per.push({ state: g.state, reason: g.result?.endReason, hints: [...hints], streak: g.streak, coins });
      await step(p, 40);
    }
    const save = await p.evaluate(() => { window.__hr.save.flush(); return window.__hr.save.data; });
    await p.ctx.close();
    const ok = per.every((r) => r.state === 'CAUGHT' && r.reason === 'caught') && per[0].coins >= 20 && per[1].coins > per[0].coins && per[0].hints.join() === 'TAP TO CATCH!' && per[1].hints.length === 0 && per[2].hints.length === 0
      && save.throwsTotal === 3 && save.hintsSeen.includes('tapToCatch') && save.stats.catches === 3 && p.errs.length === 0;
    return [ok, `throws=${JSON.stringify(per)} saved throws=${save.throwsTotal} catches=${save.stats.catches} hints=${save.hintsSeen} errors=${p.errs.join('|')}`];
  },
  async E02b() { // (T11 part) closing the page mid-throw: the haul is never saved, the wallet is the value before the throw
    const p = await open({ init: () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 120, throwsTotal: 20, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); } } });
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
    const seasoned = () => { localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 50, throwsTotal: 20, relics: [], hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); };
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
    const out = []; const causes = {}; const errs = []; let wsCheck = null;
    for (const vp of [{ width: 1280, height: 720 }, { width: 821, height: 462 }, { width: 1920, height: 1080 }, { width: 800, height: 450 }]) {
      const p = await open({ viewport: vp, init: seasoned });
      await hookReady(p); await step(p, 2);
      const modes = vp.width === 1280 ? ['passed', 'early', 'stall', 'heavy'] : ['passed'];
      for (const m of modes) {
        const s = await toSummary(p, m);
        causes[m] = s.cause;
        if (m === 'passed') {
          const L = await layout(p);
          const inside = (b) => b && b.x >= 0 && b.y >= 0 && b.x + b.w <= L.vw + 0.5 && b.y + b.h <= L.vh + 0.5;
          const ok = s.state === 'RUN_SUMMARY' && inside(L.panel) && inside(L.again) && inside(L.ws) && Math.abs(L.again.w - L.ws.w) < 0.5 && Math.abs(L.again.h - L.ws.h) < 0.5
            && L.again.x + L.again.w <= L.ws.x && L.cause.fs >= 12 && L.again.fs >= 12 && L.scroll <= 1;
          out.push(`${vp.width}x${vp.height}:${ok ? 'ok' : 'BAD ' + JSON.stringify(L)}`);
          await p.screenshot({ path: `${SHOTS}/summary_${vp.width}x${vp.height}.png` });
        }
        await p.click('#btnAgain'); await step(p, 2);
      }
      if (vp.width === 1280) {
        // a catch (tap on time), then the READY Workshop button ends the run; banked coins stay
        await holdSpace(p, 36);
        let g = await G(p), n = 0; while (g.state === 'FLIGHT' && n++ < 2000) { if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 1.5) await p.keyboard.press('Space'); await step(p, 1); g = await G(p); }
        const caught = g.state; await step(p, 40);
        const c0 = await p.evaluate(() => ({ coins: window.__hr.game.coins, streak: window.__hr.game.streak }));
        await p.click('#workshopBtn'); await step(p, 2);
        const inWs = await p.evaluate(() => ({ state: window.__hr.game.state, coins: window.__hr.game.coins, streak: window.__hr.game.streak, calls: window.__hr.sdk.calls.slice(-3) }));
        await p.screenshot({ path: `${SHOTS}/workshop_from_ready_1280x720.png` });
        await p.click('#btnBack'); await step(p, 2);
        const back = await p.evaluate(() => ({ state: window.__hr.game.state, calls: window.__hr.sdk.calls.slice(-2) }));
        wsCheck = { caught, c0, inWs, back };
      }
      errs.push(...p.errs); await p.ctx.close();
    }
    const causeOk = /^No catch/.test(causes.passed) && /^Too early/.test(causes.early) && /^Out of spin/.test(causes.stall) && /^Too heavy: sag 140 px > reach/.test(causes.heavy);
    const w = wsCheck;
    const wsOk = w && w.caught === 'CAUGHT' && w.c0.streak === 1 && w.inWs.state === 'WORKSHOP' && w.inWs.streak === 0 && w.inWs.coins === w.c0.coins
      && w.inWs.calls.includes('gameplayStop') && w.inWs.calls.includes('context:set') && w.back.state === 'READY' && w.back.calls.includes('gameplayStart');
    const ok = out.every((x) => x.endsWith(':ok')) && causeOk && wsOk && errs.length === 0;
    return [ok, `layout ${out.join(' ')} causes=${JSON.stringify(causes)} workshop=${JSON.stringify(w)} errors=${errs.join('|')}`];
  },
  async E17() { // (T12) Workshop: costs per BALANCE §6, buying deducts and persists immediately, models/tailwind, fits 800×450
    const seed = () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 1000, throwsTotal: 20, relics: ['kite', 'weathervane'], models: { owned: ['woodie', 'triWing'], equipped: 'woodie' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); } };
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
      sizes.push(`${vp.width}x${vp.height}:${f && f.scroll <= 1 && f.over.length === 0 && f.tiny === 0 && f.inside ? 'ok' : 'BAD ' + JSON.stringify(f)}`);
      await p.screenshot({ path: `${SHOTS}/workshop_${vp.width}x${vp.height}.png` });
      errs.push(...p.errs); await p.ctx.close();
    }
    // buy, equip, tailwind; saved immediately (no debounce wait); reload keeps it
    const p = await open({ init: seed });
    await hookReady(p); await step(p, 2);
    await p.click('#workshopBtn'); await step(p, 1);
    const shown = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[id^=buy_]')].map((b) => [b.id.slice(4), Number(b.dataset.cost)])));
    const expected = { arm: cost(30, 1.4, 1.17, 0), twist: cost(35, 1.42, 1.17, 0), aerofoil: cost(45, 1.45, 1.17, 0), grip: cost(40, 1.4, 1.17, 0), snag: cost(50, 1.45, 1.17, 0), counterweight: cost(55, 1.48, 1.17, 0) };
    const buys = [];
    for (let i = 0; i < 3; i++) {
      const c = await p.evaluate(() => Number(document.getElementById('buy_arm').dataset.cost));
      await p.click('#buy_arm');
      const after = await p.evaluate(() => ({ coins: window.__hr.game.coins, stored: JSON.parse(localStorage.getItem('haulerang_save_v1')), text: document.getElementById('wsCoins').textContent, prev: document.getElementById('prev_arm').textContent }));
      buys.push({ c, expect: cost(30, 1.4, 1.17, i), coins: after.coins, storedArm: after.stored.upgrades.arm, storedCoins: after.stored.coins, text: after.text, prev: after.prev });
    }
    await p.click('#model_triWing');
    await p.click('#buyTailwind');
    const st = await p.evaluate(() => ({ stored: JSON.parse(localStorage.getItem('haulerang_save_v1')), tw: document.getElementById('buyTailwind').textContent, lockedDisabled: document.getElementById('trail_rainbow').disabled }));
    await p.screenshot({ path: `${SHOTS}/workshop_bought_1280x720.png` });
    await p.reload(); await hookReady(p);
    await p.click('#workshopBtn'); await step(p, 1);
    const re = await p.evaluate(() => ({ lv: document.querySelector('#card_arm .hr-lv').textContent, coins: window.__hr.game.coins, eq: window.__hr.save.data.models.equipped, tw: window.__hr.save.data.tailwindThrowsLeft }));
    errs.push(...p.errs); await p.ctx.close();
    let coins = 1000; const buyOk = buys.every((b, i) => { coins -= b.expect; return b.c === b.expect && b.coins === coins && b.storedArm === i + 1 && b.storedCoins === coins && b.text === String(coins); });
    const ok = sizes.every((x) => x.endsWith(':ok')) && JSON.stringify(shown) === JSON.stringify(expected) && buyOk && /Speed 540 → 640 px\/s/.test(buys[2].prev)
      && st.stored.models.equipped === 'triWing' && st.stored.tailwindThrowsLeft === 3 && /3 throws left/.test(st.tw) && st.lockedDisabled
      && re.lv === 'Lv 3/12' && re.eq === 'triWing' && re.tw === 3 && re.coins === st.stored.coins && errs.length === 0;
    return [ok, `fit ${sizes.join(' ')} costs=${JSON.stringify(shown)} buys=${JSON.stringify(buys.map((b) => [b.c, b.coins, b.storedArm, b.prev]))} equipped=${st.stored.models.equipped} tailwind="${st.tw}" reload=${JSON.stringify(re)} errors=${errs.join('|')}`];
  },
  async E02c() { // (T13) play → buy → settings → reload restores coins, levels, relics, models, settings, language
    const seed = () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 200, throwsTotal: 20, relics: ['kite', 'weathervane'], models: { owned: ['woodie', 'triWing'], equipped: 'woodie' }, hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'], stats: { catches: 20 } })); } };
    const p = await open({ init: seed });
    await hookReady(p); await step(p, 2);
    await holdSpace(p, 36);
    let g = await G(p), n = 0; while (g.state === 'FLIGHT' && n++ < 2000) { if (g.phase === 'RETURN' && g.ttH !== null && g.ttH <= 1.5) await p.keyboard.press('Space'); await step(p, 1); g = await G(p); }
    await step(p, 40);
    await p.click('#workshopBtn'); await step(p, 1);
    await p.click('#buy_arm'); await p.click('#model_triWing'); await p.click('#btnBack'); await step(p, 1);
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
  async E11() { // (T13) locale from the SDK/browser: fr-FR → EN, ko-KR → KO; the settings override wins and persists
    const hintOf = async (locale, query = DEFAULT_QUERY) => { const p = await open({ locale, query }); await hookReady(p); await step(p, 2); const r = await p.evaluate(() => ({ hint: window.__hr.game.hint, pause: document.getElementById('pauseBtn').getAttribute('aria-label') })); const e = p.errs; await p.ctx.close(); return { ...r, e }; };
    const fr = await hintOf('fr-FR'), ko = await hintOf('ko-KR'), en = await hintOf('en-GB');
    const p = await open({ locale: 'fr-FR', init: () => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, settings: { locale: 'ko' } })); } } });
    await hookReady(p); await step(p, 2);
    const over = await p.evaluate(() => window.__hr.game.hint);
    await p.click('#pauseBtn'); await p.click('#btnSettings'); await p.click('#lang_auto');
    const back = await p.evaluate(() => document.getElementById('btnSettingsBack').textContent);
    await p.ctx.close();
    const ok2 = fr.hint === 'HOLD TO THROW' && en.hint === 'HOLD TO THROW' && ko.hint !== 'HOLD TO THROW' && ko.pause === '일시정지' && over === ko.hint && back === 'Back' && [fr, ko, en].every((x) => x.e.length === 0) && p.errs.length === 0;
    return [ok2, `fr=${fr.hint}/${fr.pause} ko=${ko.hint}/${ko.pause} en=${en.hint} override(ko on fr-FR)=${over} → auto: ${back} errors=${p.errs.join('|')}`];
  },
  async E13() { // (T13) mobile layout from the device type only: desktop with touch → desktop layout; ?device=mobile → ≥ 48 px buttons, no overlap with the hand or HUD
    const seed = () => localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 80, throwsTotal: 5 }));
    const rects = (p) => p.evaluate(() => {
      const r = (id) => { const b = document.getElementById(id)?.getBoundingClientRect(); return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; };
      const st = document.getElementById('stage').getBoundingClientRect();
      return { mobile: document.getElementById('ui').classList.contains('hr-mobile'), mute: r('muteBtn'), pause: r('pauseBtn'), ws: r('workshopBtn'), stage: { x: st.x, y: st.y, w: st.width, h: st.height } };
    });
    const ctxD = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: true });
    await ctxD.route('https://sdk.crazygames.com/**', (r) => r.abort()); await ctxD.addInitScript(seed);
    const d = await ctxD.newPage(); await d.goto(`${BASE}?${DEFAULT_QUERY}`); await hookReady(d); await step(d, 2);
    const desk = await rects(d); await ctxD.close();
    const ctxM = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    await ctxM.route('https://sdk.crazygames.com/**', (r) => r.abort()); await ctxM.addInitScript(seed);
    const m = await ctxM.newPage(); const errs = []; m.on('pageerror', (e) => errs.push(e.message));
    await m.goto(`${BASE}?${DEFAULT_QUERY}&device=mobile`); await hookReady(m); await step(m, 2);
    const mob = await rects(m);
    await m.screenshot({ path: `${SHOTS}/mobile_ready_844x390.png` });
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
    await p.screenshot({ path: `${SHOTS}/m1_ready_821x462.png` });
    await holdSpace(p, 36); await step(p, 120);
    await p.screenshot({ path: `${SHOTS}/m1_flight_821x462.png` });
    const big = await open({ viewport: { width: 1920, height: 1080 } });
    await hookReady(big); await step(big, 2); await holdSpace(big, 36); await step(big, 160);
    await big.screenshot({ path: `${SHOTS}/m1_flight_1920x1080.png` });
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
    await p.screenshot({ path: `${SHOTS}/e21_after_restore_1280x720.png` });
    await p.ctx.close();
    const orchardTop = [0x6e, 0xc3, 0xf0];
    const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 6);
    const ok = close(after, before) && close(after, orchardTop) && r1 > r0 && r2 > r1 && p.errs.length === 0;
    return [ok, `sky before=${before} after=${after} palette=${orchardTop} rebuilds ${r0}→${r1}→${r2} errors=${p.errs.join('|')}`];
  },
  async E21b() { // (T09) biome screenshots at 1920×1080 and 821×462 with a full haul stack; render ≤ 8 ms avg with it
    const all = () => { localStorage.setItem('haulerang_save_v1', JSON.stringify({ v: 1, coins: 500, throwsTotal: 40, bestM: 2700, relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'], hintsSeen: ['holdToWind', 'releaseToThrow', 'tapToCatch'] })); };
    const haul = ['apple', 'pear', 'apple', 'melon', 'gem', 'apple', 'relic', 'pear', 'goldenAcorn', 'apple', 'gem', 'melon', 'apple', 'pear'];
    const scenes = [['biome1', 60], ['biome2', 200], ['biome3', 500], ['biome4', 1000], ['biome5', 1800], ['biome6', 2700]];
    const out = []; let perf = null; const errs = [];
    for (const vp of [{ width: 1920, height: 1080 }, { width: 821, height: 462 }]) {
      const p = await open({ viewport: vp, init: all });
      await hookReady(p); await step(p, 2);
      for (const [name, m] of scenes) {
        await p.evaluate(([mm, h]) => window.__hr.render.stage({ m: mm, haul: h, trail: 'rainbow' }), [m, haul]);
        await p.screenshot({ path: `${SHOTS}/${name}_${vp.width}x${vp.height}.png` });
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
    await q.screenshot({ path: `${SHOTS}/e12_muted_1280x720.png` });
    await q.ctx.close();
    const ok = sdk1.muted && sdk1.src.sdk && !sdk1.src.user && sdk1.gain !== null && sdk1.gain < 0.01 && sdk1.btn === '1'
      && sdk2.muted && sdk2.gain < 0.01 && sdk2.btn === '1' && st === 'READY'
      && off.muted && off.src.user && off.gain < 0.01 && !on.muted && on.gain > 0.7 && on.btn === '0'
      && JSON.stringify(adLog) === '[["requested",false],["started",true],["finished",false]]' && mid.includes(true) && !after.muted && after.gain > 0.7
      && reloaded.src.user && reloaded.muted && reloaded.btn === '1' && p.errs.length === 0 && q.errs.length === 0;
    return [ok, `sdk-muted: ${JSON.stringify(sdk1)} → after button ${JSON.stringify(sdk2)} state=${st} · toggle: off gain=${off.gain?.toFixed(3)} on gain=${on.gain?.toFixed(3)} · ad=${JSON.stringify(adLog)} mid=${mid.map(Number).join('')} after gain=${after.gain?.toFixed(3)} · reload user=${reloaded.src.user} errors=${p.errs.concat(q.errs).join('|')}`];
  },
  async E12b() { // (T10) iOS-like user agent: a suspended AudioContext resumes on touchend
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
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
