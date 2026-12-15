// Ad gating (PRD §12, AGENTS §6, BALANCE EconomyDef): pure functions of the session state and the clock the caller
// passes in. Which rewarded offer a summary shows, when Fetch's ad is ready again, and whether a midgame may be
// requested at all. The SDK still paces midgames itself (adCooldown → continue silently).
import { ECONOMY } from '../data/economy';

export interface AdSession {
  /** session start (ms on the caller's clock) */
  startMs: number;
  /** no run ended before this session (save.runsTotal was 0 at boot) */
  firstSession: boolean;
  /** runs ended this session */
  runs: number;
  /** when a Fetch ad last paid out (ms), null = not yet this session */
  lastFetchAdMs: number | null;
  /** run number (this session) of the last Double Run offer, null = never */
  lastDoubleRunOffer: number | null;
}
export function newAdSession(nowMs: number, firstSession: boolean): AdSession {
  return { startMs: nowMs, firstSession, runs: 0, lastFetchAdMs: null, lastDoubleRunOffer: null };
}

export type SummaryOffer = 'fetch' | 'doubleRun' | null;

/** Fetch is offered when the dropped haul ≥ max(60, 0.25 × cheapest next upgrade) */
export function fetchEligible(dropped: number, cheapestNext: number | null): boolean {
  return dropped >= Math.max(ECONOMY.fetch.minDroppedAbs, ECONOMY.fetch.minDroppedFraction * (cheapestNext ?? 0));
}

/** seconds until the Fetch ad can be watched again (0 = now): first per session free, then 300 s cooldown */
export function fetchAdCooldownSec(s: AdSession, nowMs: number): number {
  if (s.lastFetchAdMs === null) return 0;
  return Math.max(0, Math.ceil(ECONOMY.fetch.cooldownSec - (nowMs - s.lastFetchAdMs) / 1000));
}

/** the one rewarded offer of a summary (Fetch has priority; Double Run needs run bank ≥ 100 and no offer in the last 2 runs) */
export function summaryOffer(s: AdSession, run: { dropped: number; runBank: number; cheapestNext: number | null }): SummaryOffer {
  if (fetchEligible(run.dropped, run.cheapestNext)) return 'fetch';
  const n = s.runs;  // this run's number (runs already counts it)
  if (run.runBank >= ECONOMY.doubleRun.minRunBank && (s.lastDoubleRunOffer === null || n - s.lastDoubleRunOffer > ECONOMY.doubleRun.skipRuns)) return 'doubleRun';
  return null;
}

/** midgame on RUN_SUMMARY enter only: ≥ 180 s into the session, ≥ run 3 in a first session, never with Fetch on screen */
export function midgameAllowed(s: AdSession, nowMs: number, offer: SummaryOffer): boolean {
  if (offer === 'fetch') return false;
  if ((nowMs - s.startMs) / 1000 < ECONOMY.midgame.minSessionSec) return false;
  if (s.firstSession && s.runs < ECONOMY.midgame.minRunsFirstSession) return false;
  return true;
}

/** a run ended (call before summaryOffer / midgameAllowed for that summary) */
export function onRunEnd(s: AdSession): void { s.runs++; }
export function onOfferShown(s: AdSession, offer: SummaryOffer): void { if (offer === 'doubleRun') s.lastDoubleRunOffer = s.runs; }
export function onFetchAdPaid(s: AdSession, nowMs: number): void { s.lastFetchAdMs = nowMs; }
