// App state machine (ARCHITECTURE §3.1): READY → WINDUP → FLIGHT → CAUGHT → READY (streak kept), or MISSED →
// RUN_SUMMARY → READY | WORKSHOP; READY → WORKSHOP ends the run. A catch banks (meta/Economy), a miss drops the haul. Pure of the DOM and the clock: the shell feeds it
// one TickInput per tick and reads `view` to draw.
import { createThrow, stepThrow, isOver, throwResult } from './sim/Flight';
import { predictArrival, type Prediction } from './sim/Predict';
import { ticksToHand } from './sim/Catch';
import { TUNING } from './data/tuning';
import { hash32 } from '../core/rng';
import type { SaveV1 } from '../core/saveSchema';
import type { ThrowState, TickInput, SimEvent } from './sim/types';
import type { Loadout, ThrowResult } from './data/types';
import type { HintId, WindOfDayIdT } from './data/ids';
import { applyThrowProgress, type ProgressEvents } from './meta/Progress';
import { bank, affordable, type Bank } from './meta/Economy';
import { newRun, runCatch, runMiss, missCause, nextGoal, type RunState, type Summary } from './meta/Run';

export type AppState = 'READY' | 'WINDUP' | 'FLIGHT' | 'CAUGHT' | 'MISSED' | 'RUN_SUMMARY' | 'WORKSHOP';
/** ticks the CAUGHT pose holds before READY (ARCHITECTURE §3.1) */
export const CAUGHT_TICKS = 36;
/** a miss shows the dropped haul scattering this long, then the Run Summary */
export const MISSED_TICKS = 60;
/** Predict cadence for the arrival ghost (ARCHITECTURE §5) */
export const GHOST_EVERY_TICKS = 6;

export interface GameHooks {
  /** persistable progress changed (throw count, hints, stats) */
  onSaveDirty(): void;
  onEvents(ev: SimEvent[], game: Game): void;
  /** a throw finished: relic retrieval, model unlocks, completion, PB (side effects: SDK, FX) */
  onProgress?(p: ProgressEvents, game: Game): void;
  /** app state changed (SDK gameplay events, DOM panels) */
  onStateChange?(state: AppState, game: Game): void;
}

export class Game {
  state: AppState = 'READY';
  st: ThrowState | null = null;
  /** previous tick's boomerang position, for render interpolation */
  prevX: number = TUNING.hand.x; prevY: number = TUNING.hand.y;
  run: RunState = newRun();
  get streak(): number { return this.run.streak; }
  /** the last throw's bank breakdown (catch or miss) */
  lastBank: Bank | null = null;
  /** the Run Summary of the run that just ended */
  summary: Summary | null = null;
  stateTicks = 0;
  ghost: Prediction | null = null;
  lastResult: ThrowResult | null = null;
  /** hint currently on screen (one-shot hints are marked seen when shown) */
  hint: HintId | null = null;
  private tapHintThrow = -1;

  lastProgress: ProgressEvents | null = null;

  constructor(readonly save: SaveV1, private readonly runSeed: number, private readonly hooks: GameHooks, readonly windOfDay: WindOfDayIdT = 'calm') {
    this.refreshHint();
  }

  loadout(): Loadout {
    const s = this.save;
    return {
      levels: { ...s.upgrades }, model: s.models.equipped, streak: this.streak,
      tailwind: s.tailwindThrowsLeft > 0, windOfDay: this.windOfDay, relics: [...s.relics], bestM: s.bestM,
      throwIndex: s.throwsTotal, assistSetting: s.settings.assist,
    };
  }

  private seen(h: HintId): boolean { return this.save.hintsSeen.includes(h); }
  private markSeen(h: HintId): void { if (!this.seen(h)) { this.save.hintsSeen.push(h); this.hooks.onSaveDirty(); } }

  private refreshHint(): void {
    const st = this.st;
    if (this.state === 'READY') this.hint = this.seen('holdToWind') ? null : 'holdToWind';
    else if (this.state === 'WINDUP') this.hint = this.seen('releaseToThrow') ? null : 'releaseToThrow';
    else if (this.state === 'FLIGHT' && st && st.phase === 'RETURN' && (this.tapHintThrow === st.seed || !this.seen('tapToCatch'))) {
      // "TAP TO CATCH!" on the first return ever, then never again
      if (!this.seen('tapToCatch')) { this.tapHintThrow = st.seed; this.markSeen('tapToCatch'); }
      this.hint = 'tapToCatch';
    } else this.hint = null;
  }

  /** render-only: catch cam slows the tick rate near the hand (PRD §6.1), result unchanged */
  catchCamActive(): boolean {
    const st = this.st;
    if (!this.save.settings.catchCam || this.state !== 'FLIGHT' || !st || st.phase !== 'RETURN') return false;
    const t = ticksToHand(st);
    return t <= TUNING.catchCamTicks && t >= -TUNING.passTicks;
  }

  step(input: TickInput): SimEvent[] {
    let ev: SimEvent[] = [];
    this.stateTicks++;
    if (this.st) { this.prevX = this.st.x; this.prevY = this.st.y; }
    switch (this.state) {
      case 'READY':
        if (input.pressed) {
          const s = this.save;
          this.st = createThrow(hash32(this.runSeed, s.throwsTotal), this.loadout());
          this.prevX = this.st.x; this.prevY = this.st.y;
          this.ghost = null; this.lastResult = null;
          this.setState('WINDUP');
          this.markSeen('holdToWind');
          ev = this.stepThrow(input);
        }
        break;
      case 'WINDUP':
      case 'FLIGHT':
        ev = this.stepThrow(input);
        break;
      case 'CAUGHT':
        if (this.stateTicks >= CAUGHT_TICKS) this.toReady();
        break;
      case 'MISSED':
        if (this.stateTicks >= MISSED_TICKS) { this.st = null; this.setState('RUN_SUMMARY'); }
        break;
      case 'RUN_SUMMARY':
      case 'WORKSHOP':
        break;  // frozen: the DOM panels drive these (throwAgain / openWorkshop / closeWorkshop)
    }
    this.refreshHint();
    if (ev.length) this.hooks.onEvents(ev, this);
    return ev;
  }

  private stepThrow(input: TickInput): SimEvent[] {
    const st = this.st;
    if (!st) return [];
    const ev = stepThrow(st, input);
    for (const e of ev) {
      if (e.type === 'throw') {
        this.setState('FLIGHT');
        this.markSeen('releaseToThrow');
        const s = this.save;
        s.throwsTotal++;
        if (s.tailwindThrowsLeft > 0) s.tailwindThrowsLeft--;
        this.hooks.onSaveDirty();
      }
    }
    if (st.phase === 'RETURN' && (st.flightTicks % GHOST_EVERY_TICKS === 0 || !this.ghost)) this.ghost = predictArrival(st, 120);
    if (st.phase !== 'RETURN') this.ghost = null;
    if (isOver(st)) this.finish(st);
    return ev;
  }

  private finish(st: ThrowState): void {
    const r = throwResult(st);
    this.lastResult = r;
    const s = this.save;
    s.stats.stretchTicks += r.stretchTicks;
    // bank before progress: the PB bonus and misty zones use the state the throw was flown in (BALANCE §5)
    const b = bank({ r, bestM: s.bestM, relicsRetrieved: s.relics.length, streak: this.run.streak, windOfDay: this.windOfDay, firstCatchEver: s.stats.catches === 0 });
    this.lastBank = b;
    if (r.caught) {
      s.coins += b.bank;
      runCatch(this.run, b.bank, r.distanceM);
      s.stats.catches++;
      if (r.quality === 'perfect') s.stats.perfects++;
      s.stats.bestStreak = Math.max(s.stats.bestStreak, this.run.streak);
      this.setState('CAUGHT');
    } else {
      runMiss(this.run, r.distanceM);
      s.stats.misses++;
      this.setState('MISSED');
    }
    const prog = applyThrowProgress(s, r);
    if (!r.caught) {
      this.summary = {
        runBank: this.run.bank, dropped: b.dropped, bestStreak: this.run.bestStreak, distanceM: r.distanceM, runBestM: this.run.bestM,
        cause: missCause(r), nextGoal: nextGoal(s.relics.length, s.bestM), affordable: affordable(s.upgrades, s.coins),
      };
      this.endRun();
    }
    this.lastProgress = prog;
    this.ghost = null;
    this.hooks.onSaveDirty();
    this.hooks.onProgress?.(prog, this);
  }

  /** RUN_SUMMARY → READY: a new run */
  throwAgain(): void { if (this.state === 'RUN_SUMMARY') this.toReady(); }
  /** READY or RUN_SUMMARY → WORKSHOP; from READY it ends the run (streak 0), banked coins stay (PRD §3.2) */
  openWorkshop(): boolean {
    if (this.state === 'READY') { if (this.run.throws > 0) this.endRun(); }
    else if (this.state !== 'RUN_SUMMARY') return false;
    this.st = null; this.setState('WORKSHOP');
    return true;
  }
  closeWorkshop(): void { if (this.state === 'WORKSHOP') this.toReady(); }

  /** run over: lifetime run count and best run bank; the next throw starts a fresh run */
  private endRun(): void {
    const s = this.save;
    s.runsTotal++;
    s.stats.bestRunBank = Math.max(s.stats.bestRunBank, this.run.bank);
    this.run = newRun();
    this.hooks.onSaveDirty();
  }

  private toReady(): void { this.st = null; this.setState('READY'); }
  private setState(s: AppState): void {
    const changed = s !== this.state;
    this.state = s; this.stateTicks = 0;
    if (changed) this.hooks.onStateChange?.(s, this);
  }
}
