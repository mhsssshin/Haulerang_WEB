// Throw state machine (ARCHITECTURE §3.2). createThrow at the press tick (phase WINDUP); stepThrow once per tick.
// T04: wind-up, launch, OUT with stretch/spin/stall, turn. T05: glide line, ground, catch judge, assist, result.
import { TUNING } from '../data/tuning';
import { BIOMES } from '../data/biomes';
import { WALLS, WALL_BOOST, WALL_REBOUND } from '../data/walls';
import { BOUNCER } from '../data/bouncers';
import { bouncerAt } from './Bouncers';
import { useItem, swapItems, stepItemBuffs } from './Items';
import { reelsFor, payOf, matchOf, type Reels } from './Slot';
import { SLOT } from '../data/slot';
import { ITEMS, migrateItemId } from '../data/items';
import type { Loadout } from '../data/types';
import type { BiomeId } from '../data/ids';
import { resolveStats } from './stats';
import { drawnAlt } from './Lift';
import { tierAt } from '../data/altitude';
import { power, isPerfect, spinAtLaunch, launchSpeed, slotLaunchSpeed } from './WindUp';
import { stepHorizontal, stepStall } from './Horizontal';
import { stepVertical, gustKick } from './GlideLine';
import { turnAcc } from './Horizontal';
import { judgeCatch, autoCatchDue, ticksToHand, catchWindow } from './Catch';
import { stepPickup } from './Pickup';
import { traceReturn } from './ReturnCurve';
import { stepBiomeWind } from './Wind';
import { stepObstacles } from './Obstacles';
import type { ThrowState, TickInput, SimEvent, EndReason, CatchQuality } from './types';
import type { ThrowResult } from '../data/types';

/** world: false = an empty world (physics tests); slot: the E13 power slot launch (the game and the bots); reels: a fixed line (tests) */
export interface ThrowOpts { world?: boolean; slot?: boolean; reels?: Reels }

export function createThrow(seed: number, loadout: Loadout, opts: ThrowOpts = {}): ThrowState {
  const start = migrateItemId(loadout.startItem); // E24: a retired id becomes its replacement
  // E25: the equipped item rides at the front, then what the last throw brought home; never more than the queue holds
  const carried = (loadout.carry ?? []).map(migrateItemId).filter((i) => i !== null);
  const queue = [...(start ? [start] : []), ...carried].slice(0, ITEMS.queueMax);
  return {
    seed: seed >>> 0, stats: resolveStats(loadout), event: loadout.event ?? null,
    throwIndex: loadout.throwIndex, treasure: loadout.treasure === true, assistSetting: loadout.assistSetting, relics: [...loadout.relics], windOfDay: loadout.windOfDay,
    world: opts.world ?? true, snagged: [], haul: [], relic: null, activeObjects: 0, maxActiveObjects: 0,
    phase: 'WINDUP', tick: 0, flightTicks: 0, windTicks: 0, p: 0, perfect: false, v0: 0,
    reels: opts.reels ? [...opts.reels] : opts.slot ? reelsFor(seed >>> 0) : null,
    x: TUNING.hand.x, y: TUNING.hand.y, vx: 0, vy: 0, s: 1, m: 1, maxX: 0,
    stretching: false, stretchTicks: 0, windAx: 0, turnX: 0, home: null,
    endReason: null, quality: null, turned: false, kinked: false, bounced: 0, rocketed: false, looped: false, windRides: 0, hopped: 0, snowed: 0, wallsBroken: opts.world === false ? WALLS.length : 0, padsUsed: opts.world === false ? BOUNCER.perThrow : 0, // E8/E10: an empty world has no walls or pads
    maxAltPx: TUNING.hand.y, tier: 0,
    queue, kept: queue.map(() => false), canSwap: loadout.swap === true, magnetTicks: 0, rocketTicks: 0, featherTicks: 0, trisplitTicks: 0, midasTicks: 0, midasSave: false, autoReel: false,
    whiffLock: 0, sagPx: 0, gustVy: 0, updraftTicks: 0, lastTicksToHand: null, whiffTicksToHand: null,
  };
}

export function isOver(st: ThrowState): boolean { return st.phase === 'CAUGHT' || st.phase === 'MISSED'; }

function endStretch(st: ThrowState, ev: SimEvent[]): void {
  if (st.stretching) { st.stretching = false; ev.push({ type: 'stretchEnd' }); }
}

export function endMiss(st: ThrowState, reason: Exclude<EndReason, 'caught'>, ev: SimEvent[]): void {
  st.phase = 'MISSED'; st.endReason = reason;
  endStretch(st, ev);
  ev.push({ type: 'missed', reason });
}

function endCatch(st: ThrowState, quality: CatchQuality, assisted: boolean, ev: SimEvent[]): void {
  st.phase = 'CAUGHT'; st.endReason = 'caught'; st.quality = quality;
  if (st.autoReel) for (const h of st.haul) h.coins *= ITEMS.autoreelCoinMul; // E24: the glove's payday
  ev.push({ type: 'caught', quality, clutch: st.s < 0.25, assisted });
}

function launch(st: ThrowState, ev: SimEvent[]): void {
  if (st.reels) { launchSlot(st, st.reels, ev); return; }
  const p = power(st.windTicks);
  st.p = p; st.perfect = isPerfect(p);
  st.v0 = launchSpeed(st.stats, p);
  st.s = spinAtLaunch(p);
  st.vx = Math.min(TUNING.maxVx, st.v0); st.vy = 0;
  st.x = TUNING.hand.x; st.y = TUNING.hand.y; st.maxX = st.x;
  st.phase = 'OUT';
  ev.push({ type: 'throw', p, perfect: st.perfect, v0: st.v0, s0: st.s });
}

/** E13: the slot's line sets the multiplier and loads its starting items; full pull, full spin */
function launchSlot(st: ThrowState, reels: Reels, ev: SimEvent[]): void {
  const pay = payOf(reels), m = matchOf(reels);
  st.p = 1; st.perfect = m.match !== 'none';
  st.v0 = slotLaunchSpeed(st.stats, pay.mul);
  st.s = spinAtLaunch(1);
  st.vx = Math.min(TUNING.maxVx, st.v0); st.vy = 0;
  st.x = TUNING.hand.x; st.y = TUNING.hand.y; st.maxX = st.x;
  st.phase = 'OUT';
  for (const it of pay.items) if (st.queue.length < ITEMS.queueMax) { st.queue.push(it); st.kept.push(false); }
  ev.push({ type: 'throw', p: 1, perfect: st.perfect, v0: st.v0, s0: st.s, match: m.match, mul: pay.mul });
}

/** E8: the out leg meets the next break wall. Momentum to spare (it would still fly minRemM past) smashes it and adds
 *  WALL_BOOST of speed; otherwise it rebounds and turns home here (`needPct` = more speed it would have needed). */
function stepWall(st: ThrowState, stretch: boolean, ev: SimEvent[]): void {
  const w = WALLS[st.wallsBroken];
  if (!w || st.x < w.atM * TUNING.pxPerM) return;
  const a = turnAcc(st, stretch), need = Math.sqrt(2 * a * w.minRemM * TUNING.pxPerM), vx = Math.max(0, st.vx);
  const forced = st.rocketTicks > 0 || st.midasTicks > 0; // E24: the rocket and the Midas shield go through anyway
  if (vx >= need || forced) {
    st.wallsBroken++;
    if (vx >= need) st.vx = Math.min(TUNING.maxVx, vx * (1 + WALL_BOOST));
    ev.push({ type: 'wall', index: st.wallsBroken - 1, broke: true, needPct: 0 });
  } else {
    st.x = w.atM * TUNING.pxPerM - 1; st.maxX = Math.min(st.maxX, st.x);
    st.vx = -vx * WALL_REBOUND;
    ev.push({ type: 'wall', index: st.wallsBroken, broke: false, needPct: Math.max(1, Math.ceil((need / Math.max(1, vx) - 1) * 100)) });
  }
}

/** Advance one tick. Returns the events of this tick (mutates only `st`). */
export function stepThrow(st: ThrowState, input: TickInput): SimEvent[] {
  const ev: SimEvent[] = [];
  if (isOver(st)) return ev;
  st.tick++;
  if (st.phase === 'WINDUP') {
    if (st.reels) { // E13: one tap spins; the reels stop on their ticks and the last stop launches (release ignored)
      st.windTicks++;
      const i = (SLOT.stopTicks as readonly number[]).indexOf(st.windTicks), sym = st.reels[i];
      if (i >= 0 && sym) ev.push({ type: 'reelStop', i, sym });
      if (st.windTicks >= SLOT.stopTicks[2]) launch(st, ev);
      return ev;
    }
    // held ticks so far decide the power; a release (or a press-and-release in one tick) launches
    if (input.released || !input.down) { launch(st, ev); return ev; }
    st.windTicks++;
    ev.push({ type: 'windTick', p: power(st.windTicks) });
    return ev;
  }
  st.flightTicks++;
  if (st.whiffLock > 0) st.whiffLock--;
  stepItemBuffs(st);
  // E7: the item button fires the front item on either leg; on the way out a press does too while the queue holds one
  // (then that press is the item's, not Comet's rocket or Froggy's hop). On the way home a press stays the catch.
  let itemPress = false;
  if ((st.phase === 'OUT' || st.phase === 'RETURN') && input.swap) swapItems(st, ev); // E7 ⑤: before a same-tick use
  if ((st.phase === 'OUT' || st.phase === 'RETURN') && (input.use || (st.phase === 'OUT' && input.pressed && st.queue.length > 0))) itemPress = useItem(st, ev) && !input.use;
  if (st.phase === 'OUT' || st.phase === 'RETURN') {
    const stretch = st.phase === 'OUT' && input.down;
    if (stretch !== st.stretching) { st.stretching = stretch; ev.push({ type: stretch ? 'stretchStart' : 'stretchEnd' }); }
    if (stretch) st.stretchTicks++;
    if (st.phase === 'OUT' && st.stats.rocketV0 > 0 && !st.rocketed && input.pressed && !itemPress) {
      st.rocketed = true;
      st.vx = Math.min(TUNING.maxVx, st.vx + st.stats.rocketV0 * Math.min(TUNING.maxVx, st.v0));
      ev.push({ type: 'rocket' });
    }
    if (st.phase === 'OUT' && st.hopped < st.stats.hops && input.pressed && !itemPress) {
      st.hopped++;
      st.gustVy = Math.max(0, st.gustVy) + TUNING.hopVy;
      st.vx = Math.min(TUNING.maxVx, st.vx + TUNING.hopV0 * Math.min(TUNING.maxVx, st.v0));
      ev.push({ type: 'hop' });
    }
    // the way home takes returnRate steps a tick: same path and pickup, played faster. Input is read once a tick.
    const steps = st.phase === 'RETURN' ? TUNING.returnRate : 1;
    for (let step = 0; step < steps; step++) {
    if (step > 0) { if (st.phase !== 'RETURN') break; stepItemBuffs(st); }
    const ax = st.x, ay = st.y;
    stepBiomeWind(st, ev);
    stepHorizontal(st, stretch);
    if (st.phase === 'OUT') stepWall(st, stretch, ev);
    // out of spin on either leg → STALL (a RETURN with no spin left has no pull and would hang until the cap)
    if (st.s <= TUNING.stallSpin) {
      st.phase = 'STALL';
      endStretch(st, ev);
      ev.push({ type: 'stall' });
    } else {
      if (st.phase === 'OUT' && st.vx <= 0 && st.stats.kinkV0 > 0 && !st.kinked && st.s >= TUNING.kinkMinSpin) {
        // double bend: instead of coming home it hooks upward and dashes out once more
        st.kinked = true;
        st.vx = st.stats.kinkV0 * Math.min(TUNING.maxVx, st.v0);
        st.gustVy = Math.max(st.gustVy, gustKick(TUNING.kinkLiftVy, st.x));
        ev.push({ type: 'kink' });
      }
      const turning = st.phase === 'OUT' && st.vx <= 0;
      if (turning) {
        st.phase = 'RETURN'; st.turned = true; st.turnX = st.x; st.home = null;
        endStretch(st, ev);
        ev.push({ type: 'turn', distanceM: st.maxX / 10 });
      }
      stepVertical(st);
      stepPickup(st, ax, ay, ev);
      stepObstacles(st, ax, ay, stretch, ev);
      if (turning) st.home = traceReturn(st); // E21: after this tick's snags, so the curve starts with the haul it has
      if (st.y <= 0) {
        st.y = 0;
        const pad = st.padsUsed < BOUNCER.perThrow ? bouncerAt(st.seed, st.x) : null;
        if (st.midasTicks > 0 && st.midasSave) { // E24: the Midas ground save; on the way home a hop back to glove height, no lift
          st.midasSave = false;
          if (st.phase === 'OUT') { st.y = 1; st.gustVy = TUNING.bounceVy; }
          else { st.y = TUNING.hand.y; st.gustVy = 0; st.featherTicks = Math.max(st.featherTicks, st.midasTicks); }
          ev.push({ type: 'bounce' });
          step = steps; // the saved blade sits at glove height this tick: no further step pulls it off
        } else if (pad) { // E10: a cushion or a cart under it — BOING, once per throw
          st.padsUsed++; st.y = 1; st.gustVy = BOUNCER.vy;
          ev.push({ type: 'pad', x: pad.x, kind: pad.kind });
        } else if (st.bounced >= st.stats.bounces) { endMiss(st, 'ground', ev); return ev; }
        else {
        st.bounced++;
        st.y = 1; st.gustVy = TUNING.bounceVy;
        ev.push({ type: 'bounce' });
        }
      }
    }
    }
    if (st.phase === 'RETURN') {
      st.lastTicksToHand = ticksToHand(st);
      // E24: an armed Auto-Reel catches as the blade enters the catch window (or has gone past it): never a whiff
      if (st.autoReel && st.lastTicksToHand <= catchWindow(st).goodTicks) { st.y = TUNING.hand.y; endCatch(st, 'perfect', true, ev); return ev; }
      if (input.pressed && st.whiffLock === 0 && !st.autoReel) {
        const j = judgeCatch(st);
        if (j.result !== 'whiff') { endCatch(st, j.result, false, ev); return ev; }
        st.whiffTicksToHand = j.ticksToHand;   // the whiffed tap → "too early / too late" (PRD §11 cause line)
        st.whiffLock = TUNING.whiffLockTicks;
        ev.push({ type: 'whiff', ticksToHand: j.ticksToHand, inReach: j.inReach });
      }
      if (autoCatchDue(st)) { endCatch(st, 'good', true, ev); return ev; }
      if (st.x < TUNING.hand.x - TUNING.passMarginPx && st.stats.loopBack && !st.looped) {
        // second chance: swings round behind Pip's back and out again, just far enough for a fresh return
        st.looped = true; st.phase = 'OUT';
        st.s = Math.max(st.s, TUNING.loopSpin);
        st.vx = Math.sqrt(2 * turnAcc(st, false) * TUNING.loopPx);
        st.whiffLock = 0; st.whiffTicksToHand = null; st.kinked = true;
        ev.push({ type: 'loop' });
        return ev;
      }
      if (st.x < TUNING.hand.x - TUNING.passMarginPx) { endMiss(st, 'passed', ev); return ev; }
    }
  } else if (st.phase === 'STALL') {
    const ax = st.x, ay = st.y;
    stepBiomeWind(st);
    stepStall(st);
    stepPickup(st, ax, ay, ev);
    if (st.y <= 0) { st.y = 0; endMiss(st, 'stall', ev); return ev; }
  }
  if (!isOver(st)) trackAltitude(st, ev);
  if (st.flightTicks >= TUNING.throwCapTicks) endMiss(st, 'cap', ev);
  return ev;
}

/** IMPROVEMENTS E17: the highest drawn height so far; crossing into a new altitude tier is an event (banner, record) */
function trackAltitude(st: ThrowState, ev: SimEvent[]): void {
  const a = drawnAlt(st.x, st.y, TUNING.hand.y);
  if (a <= st.maxAltPx) return;
  st.maxAltPx = a;
  const k = tierAt(a);
  if (k > st.tier) { st.tier = k; ev.push({ type: 'tier', tier: k }); }
}

/** metres of this throw inside each biome (by maxX) */
export function perBiomeMetres(maxX: number): Record<BiomeId, number> {
  const m = Math.max(0, maxX) / TUNING.pxPerM;
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } as Record<BiomeId, number>;
  for (const b of BIOMES) out[b.id] = Math.max(0, Math.min(m, b.endM ?? Infinity) - b.startM);
  return out;
}

/** ThrowResult of an ended throw (haul arrives with T07, relics with T08). */
export function throwResult(st: ThrowState): ThrowResult {
  const reason = st.endReason ?? 'cap';
  const r: ThrowResult = {
    seed: st.seed, endReason: reason, caught: reason === 'caught',
    clutch: reason === 'caught' && st.s < 0.25,
    distanceM: st.maxX / TUNING.pxPerM, perBiomeM: perBiomeMetres(st.maxX), haul: st.haul.map((h) => ({ ...h })),
    perfectThrow: st.perfect, stretchTicks: st.stretchTicks, spinAtEnd: st.s, ticks: st.flightTicks, tier: st.tier,
  };
  if (st.quality) r.quality = st.quality;
  if (st.relic) r.relic = st.relic;
  if (reason !== 'caught') {
    r.missDetail = { sagPx: st.sagPx, reachPx: st.stats.reachPx };
    if (st.lastTicksToHand !== null) r.missDetail.ticksToHand = st.lastTicksToHand;
    if (st.whiffTicksToHand !== null) r.missDetail.whiffTicksToHand = st.whiffTicksToHand;
  }
  return r;
}
