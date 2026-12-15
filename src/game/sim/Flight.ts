// Throw state machine (ARCHITECTURE §3.2). createThrow at the press tick (phase WINDUP); stepThrow once per tick.
// T04: wind-up, launch, OUT with stretch/spin/stall, turn, RETURN horizontally, `passed`, `cap`.
// T05 adds the glide line (vertical), ground, the catch judge and assist.
import { TUNING } from '../data/tuning';
import type { Loadout } from '../data/types';
import { resolveStats } from './stats';
import { power, isPerfect, spinAtLaunch, launchSpeed } from './WindUp';
import { stepHorizontal, stepStall } from './Horizontal';
import type { ThrowState, TickInput, SimEvent, EndReason } from './types';

export function createThrow(seed: number, loadout: Loadout): ThrowState {
  return {
    seed: seed >>> 0, stats: resolveStats(loadout),
    throwIndex: loadout.throwIndex, assistSetting: loadout.assistSetting, relics: [...loadout.relics],
    phase: 'WINDUP', tick: 0, flightTicks: 0, windTicks: 0, p: 0, perfect: false, v0: 0,
    x: TUNING.hand.x, y: TUNING.hand.y, vx: 0, vy: 0, s: 1, m: 1, maxX: 0,
    stretching: false, stretchTicks: 0, windAx: 0,
    endReason: null, quality: null, turned: false,
    whiffLock: 0, sagPx: 0, gustVy: 0, updraftTicks: 0, lastTicksToHand: null,
  };
}

export function isOver(st: ThrowState): boolean { return st.phase === 'CAUGHT' || st.phase === 'MISSED'; }

export function endMiss(st: ThrowState, reason: Exclude<EndReason, 'caught'>, ev: SimEvent[]): void {
  st.phase = 'MISSED'; st.endReason = reason;
  if (st.stretching) { st.stretching = false; ev.push({ type: 'stretchEnd' }); }
  ev.push({ type: 'missed', reason });
}

function launch(st: ThrowState, ev: SimEvent[]): void {
  const p = power(st.windTicks);
  st.p = p; st.perfect = isPerfect(p);
  st.v0 = launchSpeed(st.stats, p);
  st.s = spinAtLaunch(p);
  st.vx = Math.min(TUNING.maxVx, st.v0); st.vy = 0;
  st.x = TUNING.hand.x; st.y = TUNING.hand.y; st.maxX = st.x;
  st.phase = 'OUT';
  ev.push({ type: 'throw', p, perfect: st.perfect, v0: st.v0, s0: st.s });
}

/** Advance one tick. Returns the events of this tick (never mutates anything but `st`). */
export function stepThrow(st: ThrowState, input: TickInput): SimEvent[] {
  const ev: SimEvent[] = [];
  if (isOver(st)) return ev;
  st.tick++;
  if (st.phase === 'WINDUP') {
    // held ticks so far decide the power; a release (or a press-and-release in one tick) launches
    if (input.released || !input.down) { launch(st, ev); return ev; }
    st.windTicks++;
    ev.push({ type: 'windTick', p: power(st.windTicks) });
    return ev;
  }
  st.flightTicks++;
  if (st.phase === 'OUT' || st.phase === 'RETURN') {
    const stretch = st.phase === 'OUT' && input.down;
    if (stretch !== st.stretching) { st.stretching = stretch; ev.push({ type: stretch ? 'stretchStart' : 'stretchEnd' }); }
    if (stretch) st.stretchTicks++;
    stepHorizontal(st, stretch);
    if (st.phase === 'OUT' && st.s <= TUNING.stallSpin) {
      st.phase = 'STALL';
      if (st.stretching) { st.stretching = false; ev.push({ type: 'stretchEnd' }); }
      ev.push({ type: 'stall' });
    } else if (st.phase === 'OUT' && st.vx <= 0) {
      st.phase = 'RETURN'; st.turned = true;
      if (st.stretching) { st.stretching = false; ev.push({ type: 'stretchEnd' }); }
      ev.push({ type: 'turn', distanceM: st.maxX / 10 });
    }
    if (st.phase === 'RETURN' && st.x < TUNING.hand.x - TUNING.passMarginPx) { endMiss(st, 'passed', ev); return ev; }
  } else if (st.phase === 'STALL') {
    stepStall(st);
    if (st.y <= 0) { st.y = 0; endMiss(st, 'stall', ev); return ev; }
  }
  if (st.flightTicks >= TUNING.throwCapTicks) endMiss(st, 'cap', ev);
  return ev;
}
