import { test, eq, assert } from './lib/t';
import { SLOT } from '../src/game/data/slot';
import { Game, CAUGHT_TICKS, COACH_THROWS, MISSED_TICKS } from '../src/game/Game';
import { defaultSave } from '../src/core/saveSchema';
import { cameraTarget, ZOOM_MIN } from '../src/render/Camera';
import { LOCALES, pickLocale, t } from '../src/game/data/locales';
import { IDLE, HOLD, PRESS, RELEASE, TAP } from './lib/loadout';
import type { SimEvent } from '../src/game/sim/types';

/** glyphs of the bundled fonts, injected by tests/run_sim_tests.mjs */
declare const FONT_GLYPHS: string;

function newGame(over: Partial<ReturnType<typeof defaultSave>> = {}): { g: Game; dirty: { n: number }; ev: SimEvent[] } {
  const dirty = { n: 0 }, ev: SimEvent[] = [];
  const g = new Game({ ...defaultSave(), ...over }, 7, { onSaveDirty: () => { dirty.n++; }, onEvents: (e) => { ev.push(...e); } });
  return { g, dirty, ev };
}
function throwOnce(g: Game, held = 36): void { g.step(PRESS); for (let i = 1; i < held; i++) g.step(HOLD); g.step(RELEASE); }

test('game: READY → WINDUP on the press → the slot spins 0.4 s (a release changes nothing) → FLIGHT → CAUGHT (assist) → READY', () => {
  const { g, ev } = newGame();
  eq([g.state, g.hint], ['READY', 'holdToWind']);
  g.step(PRESS); eq([g.state, g.hint], ['WINDUP', null]); // E13: nothing to release — the reels stop on their own
  g.step(RELEASE); eq(g.state, 'WINDUP', 'a release does not launch');
  for (let i = 2; i < SLOT.stopTicks[2]; i++) g.step(IDLE);
  eq(g.state, 'FLIGHT', 'launched on the last reel, 24 ticks (0.4 s) after the press'); eq(g.save.throwsTotal, 1);
  eq(ev.filter((e) => e.type === 'reelStop').length, 3, 'three reel stops');
  let tapHint = 0, n = 0;
  while (g.state === 'FLIGHT' && n++ < 2000) { g.step(IDLE); if (g.hint === 'tapToCatch') tapHint++; }
  eq(g.state, 'CAUGHT'); assert(tapHint > 0, 'tap hint on the first return');
  assert(ev.some((e) => e.type === 'caught' && e.assisted), 'assisted');
  eq([g.streak, g.save.stats.catches], [1, 1]); assert(g.save.bestM > 0, 'best distance');
  for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  eq([g.state, g.st, g.hint], ['READY', null, null], 'READY again, hints spent');
});

test('game: the TAP TO CATCH hint shows on the first return only; a miss resets the streak, then RUN_SUMMARY → READY', () => {
  const { g } = newGame();
  const hintsPerThrow: number[] = [];
  for (let k = 0; k < 3; k++) {
    throwOnce(g); let h = 0, n = 0;
    while (g.state === 'FLIGHT' && n++ < 2000) { g.step(IDLE); if (g.hint === 'tapToCatch') h++; }
    hintsPerThrow.push(h);
    for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
  }
  assert((hintsPerThrow[0] ?? 0) > 0 && hintsPerThrow[1] === 0 && hintsPerThrow[2] === 0, `hints ${hintsPerThrow}`);
  eq(g.streak, 3);
  g.saveUsed = true;                       // B2: the free save is covered by its own tests
  throwOnce(g); let n = 0;                 // throw 4: no assist, no press → passes the hand
  while (g.state === 'FLIGHT' && n++ < 4000) g.step(IDLE);
  eq([g.state, g.streak, g.lastResult?.endReason], ['MISSED', 0, 'passed']);
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq(g.state, 'RUN_SUMMARY'); g.throwAgain();
  eq(g.state, 'READY');
  eq(g.save.stats.misses, 1); eq(g.save.runsTotal, 1);
  // presses during CAUGHT/MISSED never start a throw
  const { g: g2 } = newGame(); throwOnce(g2); n = 0; while (g2.state === 'FLIGHT' && n++ < 2000) g2.step(IDLE);
  g2.step(TAP); eq(g2.state, 'CAUGHT');
});

/** a seasoned save throws and never presses: the blade passes the hand (B2 helpers) */
function missThrow(g: Game): void {
  throwOnce(g); let n = 0;
  while (g.state === 'FLIGHT' && n++ < 4000) g.step(IDLE);
}

test('free save (B2): the first miss that would break a streak keeps the run and streak, pays nothing, goes back to READY; the next miss ends the run', () => {
  const states: string[] = [];
  const g = new Game({ ...defaultSave(), throwsTotal: 20 }, 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onStateChange: (s) => states.push(s) });
  g.run.streak = 2; g.run.bank = 50;
  eq(g.saveReady, true);
  missThrow(g);
  eq([g.state, g.rescued, g.streak, g.run.bank, g.save.coins, g.save.stats.misses, g.saveReady], ['MISSED', true, 2, 50, 0, 1, false]);
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq([g.state, g.st, g.summary, g.save.runsTotal], ['READY', null, null, 0], 'no summary, the run goes on');
  missThrow(g);
  eq([g.state, g.rescued, g.streak], ['MISSED', false, 0], 'once a session');
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq([g.state, g.summary?.runBank, g.save.runsTotal], ['RUN_SUMMARY', 50, 1]);
  eq(states.filter((x) => x === 'RUN_SUMMARY').length, 1);
});

test('free save (B2): a miss with no streak ends the run as before and leaves the save unspent', () => {
  const g = newGame({ throwsTotal: 20 }).g;
  eq(g.saveReady, false, 'nothing to protect yet');
  missThrow(g);
  eq([g.rescued, g.saveUsed], [false, false]);
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq(g.state, 'RUN_SUMMARY');
});

test('free save (B2): no stacking on a throw where the Midas shield fired; the save stays for a later miss', () => {
  const g = newGame({ throwsTotal: 20 }).g;
  g.run.streak = 2;
  g.step(PRESS); let n = 0;
  while (g.state === 'WINDUP' && n++ < 100) g.step(IDLE);
  const st = g.st; assert(!!st, 'in flight'); st.world = false; st.queue = ['midas']; st.kept = [false];
  g.step(PRESS); // the queue's front item fires
  eq(st.queue, [], 'Midas fired');
  n = 0; while (g.state === 'FLIGHT' && n++ < 4000) g.step(IDLE);
  eq([g.state, g.rescued, g.saveUsed], ['MISSED', false, false]);
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq(g.state, 'RUN_SUMMARY');
  g.throwAgain(); g.run.streak = 1; missThrow(g);
  eq(g.rescued, true, 'the next plain miss is saved');
});

test('game: seeds come from (runSeed, lifetime throw index); ghost predicted only in RETURN; catch cam near the hand', () => {
  const a = newGame().g, b = newGame().g;
  throwOnce(a); throwOnce(b);
  eq(a.st?.seed, b.st?.seed);
  let sawOutGhost = false, sawReturnGhost = false, cam = false, n = 0;
  while (a.state === 'FLIGHT' && n++ < 2000) {
    a.step(IDLE);
    if (a.st?.phase === 'OUT' && a.ghost) sawOutGhost = true;
    if (a.st?.phase === 'RETURN' && a.ghost) sawReturnGhost = true;
    if (a.catchCamActive()) cam = true;
  }
  assert(!sawOutGhost && sawReturnGhost && cam, `ghost out=${sawOutGhost} return=${sawReturnGhost} cam=${cam}`);
  const off = newGame({ settings: { ...defaultSave().settings, catchCam: false } }).g;
  throwOnce(off); n = 0; let cam2 = false;
  while (off.state === 'FLIGHT' && n++ < 2000) { off.step(IDLE); if (off.catchCamActive()) cam2 = true; }
  assert(!cam2, 'catch cam off in settings');
  eq(off.lastResult?.distanceM, a.lastResult?.distanceM, 'same throw with the camera setting off');
});

test('camera: rests with the hand at 22 %; zooms out to 0.35 with distance; keeps the hand in frame near the end of RETURN', () => {
  const rest = cameraTarget({ flying: false, returning: false, bx: 0, by: 120, maxX: 0, ticksToHand: null });
  eq(rest.z, 1); eq(Math.round(640 - rest.x), 282, 'hand at 0.22 × 1280');
  const far = cameraTarget({ flying: true, returning: false, bx: 5000, by: 400, maxX: 5000, ticksToHand: null });
  eq(far.z, ZOOM_MIN);
  const home = cameraTarget({ flying: true, returning: true, bx: 1500, by: 120, maxX: 4000, ticksToHand: 60 });
  const handScreen = (0 - home.x) * home.z + 640, boomScreen = (1500 - home.x) * home.z + 640;
  assert(handScreen >= 0 && handScreen <= 1280 && boomScreen >= 0 && boomScreen <= 1280, `hand ${handScreen.toFixed(0)} boom ${boomScreen.toFixed(0)}`);
});

test('locales: ko has exactly the en key set; Auto is English for every system locale; {n} substitution', () => {
  eq(Object.keys(LOCALES.ko).sort(), Object.keys(LOCALES.en).sort());
  eq([pickLocale('ko-KR'), pickLocale('fr-FR'), pickLocale('en-US', 'ko')], ['en', 'en', 'ko']); // owner 2026-12-31: English by default
  eq(Object.entries(LOCALES.en).filter(([, v]) => /[가-힣]/.test(v)).map(([k]) => k), [], 'no Korean in the English table');
  eq(t('en', 'hud.metres', { n: 12 }), '12 m');
});

test('coach: hold → release → fly → catch over the first five throws, then never again; seasoned saves see none', () => {
  const { g } = newGame();
  const seen: Array<string | null> = [g.coach];
  const note = (): void => { if (seen[seen.length - 1] !== g.coach) seen.push(g.coach); };
  g.step(PRESS); note();
  for (let i = 0; i < 30; i++) g.step(HOLD);
  g.step(RELEASE); note();
  let n = 0; while (g.state !== 'READY' && n++ < 4000) { g.step(IDLE); note(); }
  eq(seen, ['hold', 'release', 'fly', 'catch', null, 'hold']);
  g.save.throwsTotal = COACH_THROWS;
  eq(g.coach, null);
});

test('fonts: every character of every locale string is in the bundled subset (re-run npm run fonts)', () => {
  const have = new Set(FONT_GLYPHS);
  const missing = [...new Set(Object.values(LOCALES.en).join('') + Object.values(LOCALES.ko).join(''))].filter((c) => !have.has(c) && c !== '→');
  eq(missing, []);
});

test('locales: every key non-empty in en and ko with the same {placeholders}; auto is English, an override wins', () => {
  const ph = (v: string): string => (v.match(/\{\w+\}/g) ?? []).sort().join(',');
  const bad: string[] = [];
  for (const k of Object.keys(LOCALES.en) as Array<keyof typeof LOCALES.en>) {
    const en = LOCALES.en[k], ko = LOCALES.ko[k];
    if (!en.trim() || !ko.trim() || ph(en) !== ph(ko)) bad.push(k);
  }
  eq(bad, [], 'keys with empty text or mismatched placeholders');
  eq([pickLocale('ko', 'auto'), pickLocale('en-US', 'ko'), pickLocale('de-DE', 'auto'), pickLocale('', 'auto')], ['en', 'ko', 'en', 'en']);
});

test('pull tooltip: up for every player until the first throw of a session, longer while the coach runs', () => {
  const tipAt = (throwsTotal: number): boolean[] => {
    const { g } = newGame(); g.save.throwsTotal = throwsTotal;
    const seen = [g.pullTip];
    g.step({ pressed: true, released: false, down: true }); seen.push(g.pullTip);
    for (let i = 0; i < 20; i++) g.step({ pressed: false, released: false, down: true });
    g.step({ pressed: false, released: true, down: false });
    while (g.state === 'WINDUP') g.step({ pressed: false, released: false, down: false }); // E13: the slot launches itself
    seen.push(g.pullTip);
    g.st = null; g.state = 'READY'; seen.push(g.pullTip);
    return seen;
  };
  eq(tipAt(0), [true, true, false, true]); eq(tipAt(200), [true, true, false, false]);
});
