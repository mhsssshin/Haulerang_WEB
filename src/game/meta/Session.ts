// Session milestones (IMPROVEMENTS B3, E27): a small coin reward at 2, 5, 8, 10 and 12 minutes of a visit, each once. The session
// is AdRules' (it starts at boot, a reload starts a new one); time in a hidden tab does not count. What was paid lives
// in memory only — just the coins reach the save. Pure: the shell passes the clock in.
import { SESSION } from '../data/economy';
import { basketCoins, cheapestNext } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';

export interface SessionRewards {
  /** milestones paid so far (SESSION.atMin is paid in order) */
  paid: number;
  hiddenMs: number;
  /** when the tab was hidden (ms on the caller's clock); null = visible */
  hiddenAtMs: number | null;
}
export function newSessionRewards(): SessionRewards { return { paid: 0, hiddenMs: 0, hiddenAtMs: null }; }

export function setSessionHidden(r: SessionRewards, hidden: boolean, nowMs: number): void {
  if (hidden) r.hiddenAtMs ??= nowMs;
  else if (r.hiddenAtMs !== null) { r.hiddenMs += Math.max(0, nowMs - r.hiddenAtMs); r.hiddenAtMs = null; }
}

/** visible time since the session began */
export function sessionElapsedMs(r: SessionRewards, startMs: number, nowMs: number): number {
  const until = r.hiddenAtMs ?? nowMs;
  return Math.max(0, until - startMs - r.hiddenMs);
}

/** a share of the cheapest next upgrade, never over half of today's Daily Basket, never under the floor */
export function sessionCoins(s: Pick<SaveV1, 'upgrades' | 'daily'>): number {
  const next = cheapestNext(s.upgrades);
  if (next === null) return SESSION.maxedCoins;                             // everything maxed: no price to scale from
  const cap = Math.floor(basketCoins(s.upgrades, s.daily.loginStreak) / 2);
  return Math.max(SESSION.minCoins, Math.min(cap, Math.round(SESSION.fraction * next)));
}

/** pays every milestone reached and not yet paid; returns what was paid (empty = nothing due) */
export function claimSessionRewards(r: SessionRewards, s: SaveV1, elapsedMs: number): Array<{ min: number; coins: number }> {
  const out: Array<{ min: number; coins: number }> = [];
  for (let min = SESSION.atMin[r.paid]; min !== undefined && elapsedMs >= min * 60_000; min = SESSION.atMin[r.paid]) {
    const coins = sessionCoins(s);
    s.coins += coins; r.paid++;
    out.push({ min, coins });
  }
  return out;
}

/** the milestone ahead and the whole seconds left to it (null = all paid) */
export function nextSessionReward(r: SessionRewards, elapsedMs: number): { min: number; leftSec: number } | null {
  const min = SESSION.atMin[r.paid];
  return min === undefined ? null : { min, leftSec: Math.max(0, Math.ceil((min * 60_000 - elapsedMs) / 1000)) };
}
