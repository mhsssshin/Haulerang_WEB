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

test('game: READY → WINDUP on the press → the slot spins 0.4 s (a release changes nothing) → FLIGHT → CAUGHT (assist) → RUN_SUMMARY → READY', () => {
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
  eq([g.state, g.st, g.summary?.caught], ['RUN_SUMMARY', null, true], 'a catch ends on the summary too');
  for (let i = 0; i < 200; i++) g.step(PRESS);
  eq([g.state, g.save.throwsTotal], ['RUN_SUMMARY', 1], 'no press throws until the summary is left');
  g.throwAgain();
  eq([g.state, g.st, g.hint, g.streak, g.save.runsTotal], ['READY', null, null, 1, 0], 'the run goes on, hints spent');
});

test('game: the TAP TO CATCH hint shows on the first return only; a miss resets the streak, then RUN_SUMMARY → READY', () => {
  const { g } = newGame();
  const hintsPerThrow: number[] = [];
  for (let k = 0; k < 3; k++) {
    throwOnce(g); let h = 0, n = 0;
    while (g.state === 'FLIGHT' && n++ < 2000) { g.step(IDLE); if (g.hint === 'tapToCatch') h++; }
    hintsPerThrow.push(h);
    for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE);
    g.throwAgain();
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

/** the miss animation, then the summary */
function toSummary(g: Game): void { for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE); }

test('rescue (B2): a miss always ends on the summary; the rescue keeps the streak and the run, once a session, counted once', () => {
  const states: string[] = [];
  const g = new Game({ ...defaultSave(), throwsTotal: 20 }, 7, { onSaveDirty: () => undefined, onEvents: () => undefined, onStateChange: (s) => states.push(s) });
  g.run.streak = 2; g.run.bank = 50; g.run.throws = 2; g.run.combo = 2;
  eq(g.saveReady, true);
  missThrow(g);
  eq([g.state, g.rescue()], ['MISSED', false], 'not before the summary');
  toSummary(g);
  eq([g.state, g.summary?.caught, g.summary?.rescue, g.streak, g.saveUsed, g.save.runsTotal], ['RUN_SUMMARY', false, true, 0, false, 0]);
  eq(g.rescue(), true);
  eq([g.state, g.streak, g.run.bank, g.run.throws, g.run.combo, g.rescued, g.saveUsed, g.save.runsTotal, g.save.stats.misses], ['READY', 2, 50, 3, 0, true, true, 0, 1]);
  eq(g.rescue(), false, 'the summary is gone');
  missThrow(g); toSummary(g);
  eq([g.summary?.rescue, g.rescue(), g.summary?.runBank, g.save.runsTotal], [false, false, 50, 0], 'once a session; the run ends on leaving');
  g.throwAgain();
  eq([g.state, g.run.throws, g.streak, g.save.runsTotal, g.save.stats.bestRunBank], ['READY', 0, 0, 1, 50]);
  eq(states.filter((x) => x === 'RUN_SUMMARY').length, 2);
});

test('rescue (B2): passed up with Throw again it is not spent and the next run starts; the Workshop ends the run once', () => {
  const g = newGame({ throwsTotal: 20 }).g;
  g.run.streak = 2; g.run.bank = 50; g.run.throws = 2;
  missThrow(g); toSummary(g);
  g.throwAgain();
  eq([g.state, g.streak, g.saveUsed, g.save.runsTotal, g.rescue()], ['READY', 0, false, 1, false]);
  g.run.streak = 1; g.run.throws = 1; missThrow(g); toSummary(g);
  eq(g.summary?.rescue, true);
  g.openWorkshop();
  eq([g.state, g.save.runsTotal, g.rescue(), g.saveUsed], ['WORKSHOP', 2, false, false]);
});

test('rescue (B2): a miss with no streak offers none', () => {
  const g = newGame({ throwsTotal: 20 }).g;
  eq(g.saveReady, false, 'nothing to protect yet');
  missThrow(g); toSummary(g);
  eq([g.state, g.summary?.rescue, g.rescue(), g.saveUsed], ['RUN_SUMMARY', false, false, false]);
});

test('rescue (B2): no stacking on a throw where the Midas shield fired; the rescue stays for a later miss', () => {
  const g = newGame({ throwsTotal: 20 }).g;
  g.run.streak = 2;
  g.step(PRESS); let n = 0;
  while (g.state === 'WINDUP' && n++ < 100) g.step(IDLE);
  const st = g.st; assert(!!st, 'in flight'); st.world = false; st.queue = ['midas']; st.kept = [false];
  g.step(PRESS); // the queue's front item fires
  eq(st.queue, [], 'Midas fired');
  n = 0; while (g.state === 'FLIGHT' && n++ < 4000) g.step(IDLE);
  toSummary(g);
  eq([g.state, g.summary?.rescue, g.saveUsed], ['RUN_SUMMARY', false, false]);
  g.throwAgain(); g.run.streak = 1; missThrow(g); toSummary(g);
  eq(g.summary?.rescue, true, 'the next plain miss can be rescued');
});

test('summary: a catch carries this throw\'s own figures and posts its own coins; a miss offers the run\'s best coin throw', () => {
  const g = newGame().g;
  const catchOne = (): void => { throwOnce(g); let n = 0; while (g.state === 'FLIGHT' && n++ < 2000) g.step(IDLE); for (let i = 0; i < CAUGHT_TICKS; i++) g.step(IDLE); };
  catchOne();
  const a = g.summary;
  eq([a?.caught, a?.coins, a?.bestThrowCoins, a?.distanceM, a?.streak, a?.combo, a?.rescue, a?.cause], [true, g.lastBank?.bank, g.lastBank?.bank, g.lastResult?.distanceM, 1, 1, false, undefined]);
  eq(a?.perfect, g.lastResult?.quality === 'perfect');
  g.throwAgain(); catchOne();
  const b = g.summary;
  assert(b !== a, 'a summary of its own');
  eq([b?.coins, b?.bestThrowCoins, b?.streak, b?.combo, b?.runId], [g.lastBank?.bank, g.lastBank?.bank, 2, 2, a?.runId]);
  g.throwAgain(); g.saveUsed = true; g.save.throwsTotal = 20; missThrow(g); toSummary(g); // past the auto-catch throws
  eq([g.summary?.coins, g.summary?.distanceM, g.summary?.bestThrowCoins], [0, g.lastResult?.distanceM, Math.max(a?.coins ?? 0, b?.coins ?? 0)]);
  assert(g.summary?.cause !== undefined, 'why it was missed');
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
  let n = 0; while (g.state !== 'RUN_SUMMARY' && n++ < 4000) { g.step(IDLE); note(); }
  g.throwAgain(); note();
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
