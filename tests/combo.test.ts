// 2026-12-30 feedback: the way home at double speed, the GOOD / PERFECT zone on the glove, the catch combo ×2 / ×3.
import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';
import { judgeCatch, ticksToHand, catchWindow } from '../src/game/sim/Catch';
import { TUNING } from '../src/game/data/tuning';
import { catchZoneAt, catchRadius, type CatchZone } from '../src/render/Coach';
import { Game, CAUGHT_TICKS, MISSED_TICKS } from '../src/game/Game';
import { defaultSave } from '../src/core/saveSchema';

/** one untouched throw in empty air: ticks of the way home to the hand, and the height it arrives at */
function home(rate: number): { ticks: number; y: number; maxX: number } {
  const was = TUNING.returnRate;
  TUNING.returnRate = rate;
  try {
    const st = createThrow(1, loadout({ levels: { arm: 6, twist: 6 } }), { world: false });
    stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
    let ticks = 0;
    for (let n = 0; n < TUNING.throwCapTicks && !isOver(st); n++) {
      stepThrow(st, IDLE);
      if (st.phase === 'RETURN') ticks++;
      if (st.phase === 'RETURN' && ticksToHand(st) <= 0) break;
    }
    return { ticks, y: st.y, maxX: st.maxX };
  } finally { TUNING.returnRate = was; }
}

test('return speed: the way home takes half the ticks on the same path; ticksToHand stays in played ticks', () => {
  eq(TUNING.returnRate, 2);
  const slow = home(1), fast = home(2);
  near(fast.ticks, slow.ticks / 2, 2, `${slow.ticks} → ${fast.ticks} ticks`);
  near(fast.maxX, slow.maxX, 1e-9, 'the way out, so the distance, is unchanged');
  near(fast.y, slow.y, 12, 'arrives at the same height');
  const st = createThrow(1, loadout());
  st.phase = 'RETURN'; st.x = 600; st.vx = -900;
  near(ticksToHand(st), 600 / (900 * 2 / 60), 1e-9);
});

test('catch zone: the ring bands on screen judge every offset exactly as a press does (grip, first-15 ×2, assist setting)', () => {
  for (const o of [{ throwIndex: 50 }, { throwIndex: 5 }, { throwIndex: 50, assistSetting: true }, { throwIndex: 50, levels: { grip: 12 } }]) {
    const st = createThrow(1, loadout(o));
    st.phase = 'RETURN'; st.vx = -900; st.y = TUNING.hand.y;
    const w = catchWindow(st), z: CatchZone = { goodTicks: w.goodTicks, perfectTicks: w.perfectTicks, perfectAllowed: w.perfectAllowed, passTicks: TUNING.passTicks, reach: true };
    for (let t = -5; t <= 40; t += 0.5) {
      st.x = TUNING.hand.x + t * (900 * TUNING.returnRate / 60);
      const j = judgeCatch(st).result;
      eq(catchZoneAt(ticksToHand(st), z), j === 'whiff' ? 'none' : j, `ticks ${t} ${JSON.stringify(o)}`);
    }
    assert(catchRadius(w.perfectTicks, w.goodTicks) < catchRadius(w.goodTicks, w.goodTicks), 'the PERFECT core is inside the GOOD ring');
    eq(catchZoneAt(0, { ...z, reach: false }), 'none');
  }
});

/** a game whose throws are all caught (or all missed), optionally with one far-too-early press first */
function play(g: Game, mode: 'catch' | 'miss' | 'whiffCatch'): void {
  g.step(PRESS); for (let i = 1; i < 36; i++) g.step(HOLD); g.step(RELEASE);
  let whiffed = mode !== 'whiffCatch';
  for (let n = 0; g.state === 'FLIGHT' && n < 4000; n++) {
    const st = g.st, t = st && st.phase === 'RETURN' ? ticksToHand(st) : null;
    if (!whiffed && t !== null && st && t > catchWindow(st).goodTicks + 4) { g.step(PRESS); whiffed = true; }
    else if (mode !== 'miss' && t !== null && t <= 1.5 && t > -1) g.step(PRESS);
    else g.step(IDLE);
  }
  for (let i = 0; i < CAUGHT_TICKS && g.state === 'CAUGHT'; i++) g.step(IDLE);
  if (g.lastResult?.caught) g.throwAgain(); // on from the catch's summary
}
const quiet = { onSaveDirty: () => undefined, onEvents: () => undefined };
/** past the auto-catch and wide-window throws, so a press is what catches */
const veteran = (): Game => { const s = defaultSave(); s.throwsTotal = 40; return new Game(s, 7, quiet); };

test('catch combo: ×1, ×2, ×3, ×3 in a row; a miss resets it and the summary keeps the best', () => {
  const g = veteran(), paid: number[] = [];
  for (let i = 0; i < 4; i++) { play(g, 'catch'); eq(g.state, 'READY', `catch ${i}`); paid.push(g.lastBank?.comboMul ?? 0); }
  eq(paid, [1, 2, 3, 3]);
  g.saveUsed = true;
  play(g, 'miss');
  eq([g.lastBank?.comboMul, g.run.combo], [3, 0], 'the dropped haul was worth ×3, then the combo is gone');
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq([g.summary?.bestCombo, g.summary?.bestStreak], [3, 4]);
  g.throwAgain(); play(g, 'catch');
  eq(g.lastBank?.comboMul, 1, 'a new run starts at ×1');
});

test('catch combo: a whiffed press resets it even when the throw is caught afterwards; the free save keeps the streak, not the combo', () => {
  const g = veteran();
  play(g, 'catch'); play(g, 'catch');
  play(g, 'whiffCatch');
  eq([g.state, g.lastBank?.comboMul, g.run.combo, g.streak], ['READY', 1, 1, 3]);
  play(g, 'catch'); eq(g.lastBank?.comboMul, 2);
  play(g, 'miss');
  for (let i = 0; i < MISSED_TICKS; i++) g.step(IDLE);
  eq(g.rescue(), true);
  eq([g.rescued, g.streak, g.run.combo], [true, 4, 0]);
});
