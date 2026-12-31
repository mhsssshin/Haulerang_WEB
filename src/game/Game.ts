// App state machine (ARCHITECTURE §3.1): READY → WINDUP → FLIGHT → CAUGHT | MISSED → RUN_SUMMARY → READY | WORKSHOP:
// every throw ends on the summary. Leaving a catch's summary keeps the run, leaving a miss's ends it (unless rescued);
// the Workshop always ends it. A catch banks (meta/Economy), a miss drops the haul. Pure of the DOM and the clock: the
// shell feeds it one TickInput per tick and reads `view` to draw.
import { discover, type CodexFind } from './meta/Codex';
import { treasureDue } from './meta/Treasure';
import { recordDistance, distanceView } from './meta/DailyDistance';
import { createThrow, stepThrow, isOver, throwResult } from './sim/Flight';
import { predictArrival, type Prediction } from './sim/Predict';
import { ticksToHand } from './sim/Catch';
import { TUNING } from './data/tuning';
import { hash32 } from '../core/rng';
import type { SaveV1 } from '../core/saveSchema';
import type { ThrowState, TickInput, SimEvent } from './sim/types';
import type { Loadout, ThrowResult } from './data/types';
import type { HintId, WindOfDayIdT } from './data/ids';
import { journeyAt } from './meta/Journey';
import { applyThrowProgress, type ProgressEvents } from './meta/Progress';
import { bank, affordable, starterGrant, comboMul, type Bank } from './meta/Economy';
import { addThrowXp, incomeMul, costMul, type XpGain } from './meta/Progression';
import { newRun, runCatch, runMiss, runSave,missCause,nextGoal, nextMilestone, endLine, type RunState, type Summary } from './meta/Run';
import { applyQuestThrow, questView } from './meta/Quest';
import { tomorrowPreview, dayNumber } from './meta/Daily';
import { ensureWindGoalDay, applyWindGoalThrow, windGoalCoins } from './meta/WindGoal';
import { ensureOrdersDay, applyOrderThrow, payOrder, progressOf, type OrderPay } from './meta/Orders';
import { chunkCached, isMistyBiome } from './sim/ChunkSpawner';
import { carryOver } from './sim/Items';
import { newEventState, armEvent, settleEventThrow, eventStreakAdd, type EventState } from './meta/Events';
import type { ItemId } from './data/items';
import { biomeAtM, relicBonus } from './data/biomes';

export type AppState = 'READY' | 'WINDUP' | 'FLIGHT' | 'CAUGHT' | 'MISSED' | 'RUN_SUMMARY' | 'WORKSHOP';
/** ticks the CAUGHT pose holds before the Run Summary (ARCHITECTURE §3.1) */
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
  /** daily orders finished (and paid) by the throw that just ended (T16): toast after the catch/miss */
  onOrders?(paid: OrderPay[], game: Game): void;
  /** today's wind goal was just met by this throw and paid (C3): toast after the catch/miss */
  onWindGoal?(coins: number, game: Game): void;
  /** E11: first finds this throw (their bonus is in the wallet already) */
  onCodex?(find: CodexFind, game: Game): void;
  /** E25: a caught throw saved these items for the next one */
  onCarry?(items: ItemId[], game: Game): void;
  /** E28: the chain event was completed and paid */
  onEventBonus?(coins: number, game: Game): void;
  /** this throw's XP filled at least one level (its gems are banked) */
  onLevelUp?(gain: XpGain, game: Game): void;
  /** UPU 2: this throw reached a distance goal (its coins are in the wallet) */
  onQuest?(coins: number, game: Game): void;
}

/** the throw-long contextual hints (T16, PRD §10): first seen → pinned for that throw while its condition holds */
const THROW_HINTS: readonly HintId[] = ['tapToCatch', 'holdToStretch', 'relic', 'misty'];
/** holdToStretch appears on the first throw that passes 40 m */
export const STRETCH_HINT_PX = 400;
/** the step-by-step coach covers the auto-catch throws (Tuning.assist: 3) and the first real catches after them */
export const COACH_THROWS = 5;
export type CoachStep = 'hold' | 'release' | 'fly' | 'catch';
/** a relic counts as "in view" this far ahead of the boomerang (about one screen) */
export const RELIC_VIEW_PX = 900;
/** the Daily Run (C3) opens once the coach is over */
export const DAILY_RUN_MIN_THROWS = COACH_THROWS;

export class Game {
  state: AppState = 'READY';
  st: ThrowState | null = null;
  /** previous tick's boomerang position, for render interpolation */
  prevX: number = TUNING.hand.x; prevY: number = TUNING.hand.y;
  run: RunState = newRun();
  get streak(): number { return this.run.streak; }
  /** the last throw's bank breakdown (catch or miss) */
  lastBank: Bank | null = null;
  /** the Run Summary of the throw that just ended */
  summary: Summary | null = null;
  stateTicks = 0;
  ghost: Prediction | null = null;
  lastResult: ThrowResult | null = null;
  /** IMPROVEMENTS E17: this run's highest altitude tier, and whether it beat the saved best */
  runTier = 0;
  runNewTier = false;
  /** UPU 2: goal coins paid during this run */
  private runQuestPaid = 0;
  /** hint currently on screen (one-shot hints are marked seen when shown) */
  hint: HintId | null = null;
  /** a contextual hint pinned to one throw (seed) or to the MISSED screen after it */
  private pinned: { id: HintId; seed: number } | null = null;
  /** consecutive PERFECT catches (orders: perfectStreak); not saved, like the streak */
  perfectStreak = 0;
  private sessionThrows = 0;
  /** B2: the session's one free save is spent (in memory only: a new page load has it again) */
  saveUsed = false;
  /** B2: the session's rescue took the throw that just ended */
  rescued = false;
  /** B2: the run as it stood before the miss on screen, while its summary offers the rescue */
  private rescuable: { run: RunState; distanceM: number } | null = null;
  /** which run of this page load (a record posted from one summary is not offered again by a later one) */
  private runId = 0;
  /** B2: the Midas shield fired on this throw — it has its own save, so the free one does not stack on it */
  private midasThrow = false;
  /** C3: the day key while this run is the Daily Run (same seeds for everyone that day); dies with the run, never saved */
  dailyRun: string | null = null;

  lastProgress: ProgressEvents | null = null;
  /** E28: the mid-game run event (in memory only, like the streak) */
  readonly events: EventState = newEventState();

  constructor(readonly save: SaveV1, private readonly runSeed: number, private readonly hooks: GameHooks, readonly windOfDay: WindOfDayIdT = 'calm', readonly day: string = '1970-01-01') {
    this.arm();
    this.refreshHint();
  }

  /** catch combo steps the bank uses for the throw in the air (E28: the chain event adds one) */
  get bankCombo(): number { return this.run.combo + eventStreakAdd(this.st?.event ?? null); }
  private arm(): void {
    armEvent(this.events, { runsTotal: this.save.runsTotal, throwsTotal: this.save.throwsTotal, runThrows: this.run.throws, daily: this.dailyRun !== null });
  }

  /** the seed the next press throws with (the READY forecast reads it). C3: a Daily Run throw's seed depends only on
   *  the day and the throw's place in the run */
  get nextSeed(): number {
    return this.dailyRun !== null ? hash32('dailyRun', this.dailyRun, this.run.throws) : hash32(this.runSeed, this.save.throwsTotal);
  }

  loadout(): Loadout {
    const s = this.save;
    return {
      levels: { ...s.upgrades }, model: s.models.equipped, streak: this.streak,
      tailwind: s.tailwindThrowsLeft > 0, windOfDay: this.windOfDay, relics: [...s.relics], bestM: s.bestM,
      throwIndex: s.throwsTotal, assistSetting: s.settings.assist, treasure: this.dailyRun === null && treasureDue(s),
      startItem: s.items.equipped, swap: s.items.swap, carry: [...s.carryItems],
      event: this.dailyRun !== null ? null : this.events.current?.id ?? null, // E28: the ranked course stays plain
    };
  }

  private seen(h: HintId): boolean { return this.save.hintsSeen.includes(h); }
  private markSeen(h: HintId): void { if (!this.seen(h)) { this.save.hintsSeen.push(h); this.hooks.onSaveDirty(); } }

  /** is a throw-long hint's condition true right now? */
  private hintHolds(h: HintId, st: ThrowState): boolean {
    switch (h) {
      case 'tapToCatch': return st.phase === 'RETURN';
      case 'holdToStretch': return st.phase === 'OUT' && st.x >= STRETCH_HINT_PX;
      case 'relic': return st.phase === 'OUT' && this.relicInView(st);
      case 'misty': return (st.phase === 'OUT' || st.phase === 'RETURN') && isMistyBiome(biomeAtM(st.x / 10).id, st.relics.length);
      default: return false;
    }
  }
  private relicInView(st: ThrowState): boolean {
    if (!st.world) return false;
    const c0 = Math.floor(st.x / 1000);
    for (let c = c0; c <= c0 + 1; c++) {
      for (const o of chunkCached(st.seed, c, { relicsRetrieved: st.relics.length, event: st.event, treasure: st.treasure })) {
        if (o.kind === 'relic' && o.x >= st.x && o.x <= st.x + RELIC_VIEW_PX && !st.snagged.includes(o.id)) return true;
      }
    }
    return false;
  }

  /** one hint at a time; each contextual hint is shown on the first occasion only, then saved in hintsSeen */
  private refreshHint(): void {
    const st = this.st;
    this.hint = null;
    if (this.state === 'READY') { this.hint = this.seen('holdToWind') ? null : 'holdToWind'; return; }
    if (this.state === 'WINDUP') return; // E13: the slot spins itself — nothing to release
    if (this.state === 'MISSED') { if (this.pinned?.id === 'heavyHaul') this.hint = 'heavyHaul'; return; }
    if (this.state !== 'FLIGHT' || !st) return;
    const p = this.pinned;
    if (p && p.seed === st.seed && this.hintHolds(p.id, st)) { this.hint = p.id; return; }
    for (const h of THROW_HINTS) {
      if (this.seen(h) || !this.hintHolds(h, st)) continue;
      this.pinned = { id: h, seed: st.seed }; this.markSeen(h); this.hint = h;
      return;
    }
  }

  /** which step the first-throws coach points at; null for seasoned players and between throws */
  get coach(): CoachStep | null {
    const n = this.save.throwsTotal - (this.state === 'FLIGHT' ? 1 : 0); // the throw in the air is counted already
    if (n >= COACH_THROWS) return null;
    switch (this.state) {
      case 'READY': return 'hold';
      case 'WINDUP': return 'release';
      case 'FLIGHT': return this.st?.phase === 'RETURN' ? 'catch' : 'fly';
      default: return null;
    }
  }

  /** the "pull back and let go" tooltip: while the coach runs, and for everyone until the first throw of a session */
  get pullTip(): boolean {
    return (this.state === 'READY' || this.state === 'WINDUP') && (this.coach !== null || this.sessionThrows === 0);
  }

  /** B2: a miss now could be rescued (by a rewarded ad on its summary): unspent, a streak to protect, not the Daily Run */
  get saveReady(): boolean { return !this.saveUsed && this.run.streak > 0 && this.dailyRun === null; }

  /** C3: the Daily Run can start now (READY, coach over, not played today) */
  get dailyRunOffered(): boolean {
    const s = this.save;
    return this.state === 'READY' && this.dailyRun === null && s.throwsTotal >= DAILY_RUN_MIN_THROWS && s.daily.dailyRunDay !== this.day;
  }
  /** C3: READY → the Daily Run: the run so far ends (banked coins stay, like opening the Workshop), today's try is used */
  startDailyRun(): boolean {
    if (!this.dailyRunOffered) return false;
    if (this.run.throws > 0) this.endRun();
    this.dailyRun = this.day;
    this.events.current = null; // E28
    this.save.daily.dailyRunDay = this.day;
    this.hooks.onSaveDirty();
    return true;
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
    this.stateTicks++; this.events.ticks++;
    if (this.st) { this.prevX = this.st.x; this.prevY = this.st.y; }
    switch (this.state) {
      case 'READY':
        if (input.pressed) {
          this.st = createThrow(this.nextSeed, this.loadout(), { slot: true }); // E13: the power slot launch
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
        if (this.stateTicks >= CAUGHT_TICKS) this.toSummary();
        break;
      case 'MISSED':
        if (this.stateTicks >= MISSED_TICKS) this.toSummary();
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
      if (e.type === 'whiff') this.run.combo = 0; // a mistimed press breaks the catch combo, caught later or not
      if (e.type === 'itemUse' && e.item === 'midas') this.midasThrow = true;
      if (e.type === 'throw') {
        this.midasThrow = false; this.rescued = false;
        this.setState('FLIGHT');
        this.markSeen('releaseToThrow');
        const s = this.save;
        s.throwsTotal++; this.sessionThrows++;
        s.carryItems = []; // E25: this throw has them now (a reload before the launch keeps them saved)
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
    recordDistance(s.daily.distance, this.day, r.distanceM);
    s.carryItems = carryOver(st, s.items.equipped); // E25: caught or not
    // bank before progress: the PB bonus and misty zones use the state the throw was flown in (BALANCE §5)
    const b = bank({ r, bestM: s.bestM, relicsRetrieved: s.relics.length, combo: this.run.combo + eventStreakAdd(st.event), windOfDay: this.windOfDay, firstCatchEver: s.stats.catches === 0, bonusMul: relicBonus(s.relics, 'coins') * incomeMul(s) });
    this.lastBank = b;
    // B2: decided before the miss resets the streak
    this.rescuable = !r.caught && this.saveReady && !this.midasThrow ? { run: { ...this.run }, distanceM: r.distanceM } : null;
    if (r.caught) {
      s.coins += b.bank;
      s.stats.bestThrowCoins = Math.max(s.stats.bestThrowCoins, b.bank);
      runCatch(this.run, b.bank, r.distanceM);
      if (r.haul.some((h) => h.treasure)) this.run.treasure = true;
      s.stats.catches++;
      if (r.quality === 'perfect') s.stats.perfects++;
      s.stats.bestStreak = Math.max(s.stats.bestStreak, this.run.streak);
      this.setState('CAUGHT');
    } else {
      s.stats.bestRunBank = Math.max(s.stats.bestRunBank, this.run.bank); // kept even if the page closes on the summary
      runMiss(this.run, r.distanceM);
      s.stats.misses++;
      this.setState('MISSED');
    }
    // T16: perfect streak + daily orders (paid once, toast after the catch/miss); heavyHaul hint on the first sag miss
    this.perfectStreak = r.caught && r.quality === 'perfect' ? this.perfectStreak + 1 : 0;
    ensureOrdersDay(s.orders, this.day, progressOf(s));
    const paid: OrderPay[] = [];
    for (const id of applyOrderThrow(s.orders, { r, perfectStreak: this.perfectStreak, runBank: this.run.bank })) { const pay = payOrder(s, id); if (pay) paid.push(pay); }
    ensureWindGoalDay(s.daily.windGoal, this.day);
    const windPaid = applyWindGoalThrow(s.daily.windGoal, this.windOfDay, r, this.run.streak) ? windGoalCoins(s) : 0;
    if (windPaid) s.coins += windPaid;
    const eventPaid = settleEventThrow(this.events, st.event, r.caught, s); // E28
    s.coins += eventPaid;
    if (!r.caught && missCause(r).key === 'cause.heavy' && !this.seen('heavyHaul')) { this.pinned = { id: 'heavyHaul', seed: st.seed }; this.markSeen('heavyHaul'); }
    // IMPROVEMENTS E17: the run's highest tier and the record (shown on the summary and READY)
    const tier = r.tier ?? 0;
    if (tier > this.runTier) this.runTier = tier;
    if (tier > s.bestTier) { s.bestTier = tier; this.runNewTier = true; }
    const prog = applyThrowProgress(s, r);
    const codex = discover(s, r); // E11: first finds pay their bonus
    const questPaid = applyQuestThrow(s, r.distanceM); // UPU 2: caught or not
    const gain = addThrowXp(s, r); // XP for every throw, caught or not
    this.runQuestPaid += questPaid;
    const starter = r.caught ? 0 : starterGrant(s); // the first upgrade is always within reach after a first miss
    s.coins += starter;
    this.summary = {
      caught: r.caught, perfect: r.caught && r.quality === 'perfect', coins: b.bank,
      streak: this.run.streak, combo: b.comboMul, rescue: this.rescuable !== null, runId: this.runId,
      starter,
      // ranking (ADR 0004): a catch offers its own throw's coins, a miss the run's best coin throw
      runBank: this.run.bank, dropped: b.dropped, bestStreak: this.run.bestStreak, bestCombo: comboMul(this.run.bestCombo - 1), distanceM: r.distanceM, runBestM: this.run.bestM, bestThrowCoins: r.caught ? b.bank : this.run.bestThrowCoins,
      cause: r.caught ? undefined : missCause(r), nextGoal: nextGoal(s.relics.length, s.bestM), nextMilestone: nextMilestone(s.relics.length, s.bestM), affordable: affordable(s.upgrades, s.coins, costMul(s)), tomorrow: tomorrowPreview(s),
      daily: this.dailyRun !== null ? { day: dayNumber(this.dailyRun) } : null,
      tier: { run: this.runTier, best: s.bestTier, isNew: this.runNewTier },
      saved: [...s.carryItems],
      end: r.caught ? undefined : endLine(r.endReason, r.distanceM, b.dropped),
      quest: questView(s),
      questPaid: this.runQuestPaid,
      first: !s.summarySeen,
      treasure: this.run.treasure,
      today: distanceView(s.daily.distance, this.day),
      wayPct: journeyAt(Math.max(s.bestM, s.quest.bestM)).pct,
    };
    s.summarySeen = true;
    this.lastProgress = prog;
    this.ghost = null;
    this.hooks.onSaveDirty();
    this.hooks.onProgress?.(prog, this);
    if (gain.levels) this.hooks.onLevelUp?.(gain, this); // first: the toasts below carry its note on
    if (codex.found.length) this.hooks.onCodex?.(codex, this); // first: a later toast this throw carries it on
    if (questPaid) this.hooks.onQuest?.(questPaid, this); // before the toasts below, which carry its note on
    if (paid.length) this.hooks.onOrders?.(paid, this);
    if (windPaid) this.hooks.onWindGoal?.(windPaid, this);
    if (eventPaid) this.hooks.onEventBonus?.(eventPaid, this);
    // E25: a miss says it on the summary; a catch gets a toast (last, with the codex note on it)
    if (r.caught && s.carryItems.length) this.hooks.onCarry?.([...s.carryItems], this);
  }

  /** RUN_SUMMARY → READY: after a catch the run goes on, after a miss a new one starts */
  throwAgain(): void {
    if (this.state !== 'RUN_SUMMARY') return;
    if (this.summary && !this.summary.caught) this.endRun();
    this.toReady();
  }
  /** B2: the rewarded ad of a miss summary was watched — the haul stays lost, the streak and the run go on */
  rescue(): boolean {
    const r = this.rescuable;
    if (this.state !== 'RUN_SUMMARY' || !r || this.saveUsed) return false;
    this.run = r.run; runSave(this.run, r.distanceM);
    this.saveUsed = true; this.rescued = true;
    this.hooks.onSaveDirty();
    this.toReady();
    return true;
  }
  /** READY or RUN_SUMMARY → WORKSHOP; it ends the run (streak 0), banked coins stay (PRD §3.2) */
  openWorkshop(): boolean {
    if (this.state !== 'READY' && this.state !== 'RUN_SUMMARY') return false;
    if (this.run.throws > 0) this.endRun();
    this.st = null; this.rescuable = null; this.setState('WORKSHOP');
    return true;
  }
  closeWorkshop(): void { if (this.state === 'WORKSHOP') this.toReady(); }

  /** run over: lifetime run count and best run bank; the next throw starts a fresh run */
  private endRun(): void {
    const s = this.save;
    s.runsTotal++;
    s.stats.bestRunBank = Math.max(s.stats.bestRunBank, this.run.bank);
    this.run = newRun(); this.runId++;
    this.runTier = 0; this.runNewTier = false; this.runQuestPaid = 0;
    this.dailyRun = null;
    this.events.current = null; // E28: the event belongs to its run
    this.hooks.onSaveDirty();
  }

  private toSummary(): void { this.st = null; this.setState('RUN_SUMMARY'); }
  private toReady(): void { this.st = null; this.rescuable = null; this.arm(); this.setState('READY'); }
  private setState(s: AppState): void {
    const changed = s !== this.state;
    this.state = s; this.stateTicks = 0;
    if (changed) this.hooks.onStateChange?.(s, this);
  }
}
