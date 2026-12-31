// Runs (PRD §3.2, §7.1): a run is a chain of catches. A catch banks and grows the streak; a miss banks 0, resets
// the streak and ends the run; going to the Workshop ends it too, banked coins safe. Every throw ends on the summary.
// B2: once a session, a miss that would break a streak can be rescued by a rewarded ad — the run goes on, streak kept
// (the haul is still lost).
// Never persisted (the streak dies with the tab — AGENTS §3).
import { RELIC_ORDER } from '../data/biomes';
import { MILESTONES } from '../data/milestones';
import type { ThrowResult } from '../data/types';
import type { RelicId, TrailId, UpgradeId } from '../data/ids';
import type { LocaleKey } from '../data/locales';

export interface RunState {
  streak: number;
  bestStreak: number;
  /** catch combo: catches in a row, reset by a miss (the B2 save too) and by a whiffed press */
  combo: number;
  bestCombo: number;
  bank: number;
  /** the most coins one caught throw of this run banked (the single-throw ranking, ADR 0004) */
  bestThrowCoins: number;
  throws: number;
  catches: number;
  bestM: number;
  /** the first treasure was banked in this run */
  treasure?: boolean;
}
export function newRun(): RunState { return { streak: 0, bestStreak: 0, combo: 0, bestCombo: 0, bank: 0, bestThrowCoins: 0, throws: 0, catches: 0, bestM: 0 }; }

export function runCatch(run: RunState, banked: number, distanceM: number): void {
  run.throws++; run.catches++; run.bank += banked; run.streak++; run.combo++;
  run.bestThrowCoins = Math.max(run.bestThrowCoins, banked);
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  run.bestStreak = Math.max(run.bestStreak, run.streak); run.bestM = Math.max(run.bestM, distanceM);
}
export function runMiss(run: RunState, distanceM: number): void {
  run.throws++; run.streak = 0; run.combo = 0; run.bestM = Math.max(run.bestM, distanceM);
}

/** B2: a saved miss — the throw counts, the streak stands. No coins: paying any pulled relic 1 under its 6-minute floor */
export function runSave(run: RunState, distanceM: number): void {
  run.throws++; run.combo = 0; run.bestM = Math.max(run.bestM, distanceM);
}

export interface Cause { key: LocaleKey; params: Record<string, string | number> }

/** One-line reason for a miss (PRD §11), from endReason + missDetail. */
export function missCause(r: ThrowResult): Cause {
  const d = r.missDetail;
  switch (r.endReason) {
    case 'stall': return { key: 'cause.stall', params: { m: Math.round(r.distanceM) } };
    case 'cap': return { key: 'cause.cap', params: {} };
    case 'ground':
      if (d && d.sagPx > d.reachPx) return { key: 'cause.heavy', params: { sag: Math.round(d.sagPx), reach: Math.round(d.reachPx) } };
      return { key: 'cause.short', params: {} };
    case 'passed':
    default:
      if (d?.whiffTicksToHand !== undefined) {
        if (d.whiffTicksToHand > 0) return { key: 'cause.early', params: { n: Math.round(d.whiffTicksToHand) } };
        return { key: 'cause.late', params: { n: Math.max(1, Math.round(-d.whiffTicksToHand)) } };
      }
      return { key: 'cause.noTap', params: {} };
  }
}

/** UPU 2: the summary's headline — how the run ended, how far the throw got and what was lost with it */
export function endLine(reason: ThrowResult['endReason'], distanceM: number, dropped: number): Cause {
  const how = reason === 'ground' || reason === 'stall' || reason === 'cap' ? reason : 'passed';
  return { key: (dropped > 0 ? `end.${how}` : `end.${how}.none`) as LocaleKey, params: dropped > 0 ? { m: Math.round(distanceM), n: dropped } : { m: Math.round(distanceM) } };
}

export interface Summary {
  /** UPU 2: the headline of how it ended */
  end?: Cause;
  /** UPU 2: the distance goal in progress (null = all paid) and the goal coins this run earned */
  quest?: import('./Quest').QuestView | null;
  questPaid?: number;
  /** the first treasure was banked in this run */
  treasure?: boolean;
  /** today's distance record (meta/DailyDistance) */
  today?: import('./DailyDistance').DistanceView;
  /** this player's first ever summary (FIRST FLIGHT!) */
  first?: boolean;
  /** how far along the nine-stage journey the best throw is, in % (the journey bar's number) */
  wayPct?: number;
  runBank: number;
  dropped: number;
  bestStreak: number;
  /** the best catch combo multiplier this run reached (1-3) */
  bestCombo?: number;
  distanceM: number;
  runBestM: number;
  /** the coin record this summary may post: a catch's own coins, a miss's best coin throw of the run (0: none) */
  bestThrowCoins: number;
  /** why it was missed; absent on a catch */
  cause?: Cause;
  /** the throw this summary is about: caught, PERFECT, the coins it banked, the streak and catch combo it left */
  caught?: boolean;
  perfect?: boolean;
  coins?: number;
  streak?: number;
  combo?: number;
  /** B2: this miss can be rescued by a rewarded ad */
  rescue?: boolean;
  /** which run of this page load */
  runId?: number;
  /** next relic and metres still to go past the best distance; null when all are home */
  nextGoal: { relic: RelicId; nameKey: string; atM: number; toGoM: number } | null;
  /** B1: the next distance marker when it comes before the next relic (shown instead of the relic line) */
  nextMilestone?: MilestoneGoal | null;
  /** C2: tomorrow's basket (+ strip gift) on the first day and the day before a gift */
  tomorrow?: { coins: number; day: number; gift: TrailId | null } | null;
  /** C3: the run was the Daily Run of this UTC day number (its post goes to that day's board) */
  daily?: { day: number } | null;
  affordable: UpgradeId[];
  /** coins the miss added so the first upgrade is affordable (BALANCE §6b); 0/absent otherwise */
  starter?: number;
  /** IMPROVEMENTS E17: the run's highest altitude tier, the best ever, and whether this run set it */
  tier?: { run: number; best: number; isNew: boolean };
  /** E25: items saved for the next throw */
  saved?: import('../data/items').ItemId[];
}

export function nextGoal(relicsRetrieved: number, bestM: number): Summary['nextGoal'] {
  const next = RELIC_ORDER[relicsRetrieved];
  return next ? { relic: next.id, nameKey: next.nameKey, atM: next.atM, toGoM: Math.max(0, Math.ceil(next.atM - bestM)) } : null;
}

export interface MilestoneGoal { atM: number; coins: number; toGoM: number; fromM: number }
/** B1: the first marker past the best distance that still comes before the next relic; fromM = the previous step (bar start) */
export function nextMilestone(relicsRetrieved: number, bestM: number): MilestoneGoal | null {
  const relic = RELIC_ORDER[relicsRetrieved];
  const m = MILESTONES.find((x) => x.atM > bestM);
  // markers sit between the last relic home and the next one (B1: relic 1 → relic 2)
  if (!m || !relic || relic.atM <= m.atM || m.atM <= (RELIC_ORDER[relicsRetrieved - 1]?.atM ?? 0)) return null;
  const prev = [...MILESTONES].reverse().find((x) => x.atM <= bestM)?.atM ?? RELIC_ORDER[relicsRetrieved - 1]?.atM ?? 0;
  return { atM: m.atM, coins: m.coins, toGoM: Math.max(0, Math.ceil(m.atM - bestM)), fromM: prev };
}
