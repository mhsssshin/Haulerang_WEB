// offlineProgress (D1): the orchard keeps a small basket while the player is away. Free, one tap, no login and no ad.
// The reward waits in the save until it is claimed, so a reload neither loses nor repeats it. Pure: the shell passes
// the clock in.
import { OFFLINE } from '../data/economy';
import { basketCoins } from './Economy';
import { incomeMul } from './Progression';
import type { SaveV1 } from '../../core/saveSchema';

/** a full basket is a day-one Daily Basket (no streak bonus) */
const fullBasket = (s: Pick<SaveV1, 'upgrades'>): number => basketCoins(s.upgrades, 0);

/** coins for `elapsedMs` away: nothing under minMs (or a clock that moved back), then linear up to capMs = one basket */
export function offlineCoins(levels: SaveV1['upgrades'], elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < OFFLINE.minMs) return 0;
  const full = basketCoins(levels, 0);
  if (full <= 0) return 0;                                                  // everything maxed: no price to scale from
  return Math.max(1, Math.round((full * Math.min(elapsedMs, OFFLINE.capMs)) / OFFLINE.capMs));
}

/** a visit at `nowMs` (boot, or the tab is back): adds what grew since the last one; returns what waits to be claimed.
 *  Unclaimed coins never stack past one full basket (and never shrink). */
export function offlineVisit(s: SaveV1, nowMs: number): number {
  const last = s.lastVisitMs;
  s.lastVisitMs = nowMs;
  if (last === null || s.throwsTotal === 0) return s.offlinePending;         // never on the first visit
  const mul = incomeMul(s); // the coin perk raises what grows and the basket it can fill
  const grown = Math.round(offlineCoins(s.upgrades, nowMs - last) * mul);
  if (grown > 0) s.offlinePending = Math.max(s.offlinePending, Math.min(Math.round(fullBasket(s) * mul), s.offlinePending + grown));
  return s.offlinePending;
}

/** one tap: pays what waits, once */
export function claimOffline(s: SaveV1): number {
  const n = s.offlinePending;
  s.offlinePending = 0;
  s.coins += n;
  return n;
}
