// Daily orders (PRD §10): three per UTC day from a shuffle seeded by the day key only (pure: same day and stage → same
// orders on every device), filtered to what the player can do yet (C1: relics/best distance, a starter order before
// relic 2); one free reroll swaps the unfinished ones for the next picks of the same shuffle. Progress reducers
// read the ThrowResult; a finished order pays once (coins = 0.4 × cheapest next, or its trail; an owned trail pays coins).
import { ORDERS, ORDER_BY_ID, ORDERS_PER_DAY, STARTER_ORDERS, STARTER_UNTIL_RELICS, type OrderDef } from '../data/orders';
import { mulberry32, hash32 } from '../../core/rng';
import { cheapestNext } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';
import type { ThrowResult } from '../data/types';
import type { TrailId } from '../data/ids';

type Orders = SaveV1['orders'];

/** the day's shuffle of the pool (deterministic) */
export function orderShuffle(day: string): OrderDef[] {
  const pool = ORDERS.slice();
  const rnd = mulberry32(hash32('orders', day));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = pool[i] as OrderDef; pool[i] = pool[j] as OrderDef; pool[j] = t; }
  return pool;
}
/** C1: where the player is — decides which orders can be offered (late-game ones wait, e.g. gems before biome 3) */
export interface OrderProgress { relics: number; bestM: number }
export const progressOf = (s: Pick<SaveV1, 'relics' | 'bestM'>): OrderProgress => ({ relics: s.relics.length, bestM: s.bestM });
export function orderOffered(d: OrderDef, p: OrderProgress): boolean { return p.relics >= (d.minRelics ?? 0) && p.bestM >= (d.minBestM ?? 0); }

/** the day's three: the shuffle filtered to what this player can do; before relic 2 one starter order is guaranteed */
export function ordersForDay(day: string, p: OrderProgress): string[] {
  const pool = orderShuffle(day).filter((d) => orderOffered(d, p));
  const picks = pool.slice(0, ORDERS_PER_DAY);
  if (p.relics < STARTER_UNTIL_RELICS && !picks.some((d) => STARTER_ORDERS.includes(d.id))) {
    const starter = pool.find((d) => STARTER_ORDERS.includes(d.id));
    if (starter) picks[picks.length - 1] = starter;
  }
  return picks.map((o) => o.id);
}

/** a new UTC day → that day's three orders for the player's stage, progress 0, reroll available. True when it changed. */
export function ensureOrdersDay(o: Orders, day: string, p: OrderProgress): boolean {
  const known = o.active.every((a) => ORDER_BY_ID[a.id]) && o.active.length === ORDERS_PER_DAY;
  if (o.day === day && known) return false;
  o.day = day; o.rerolledToday = false;
  o.active = ordersForDay(day, p).map((id) => ({ id, progress: 0, done: false, claimed: false }));
  return true;
}

/** the free daily reroll: unfinished orders become the next unused picks of the day's shuffle */
export function rerollOrders(o: Orders, day: string, p: OrderProgress): boolean {
  if (o.day !== day || o.rerolledToday) return false;
  const used = new Set(o.active.map((a) => a.id));
  const next = orderShuffle(day).filter((d) => !used.has(d.id) && orderOffered(d, p));
  o.active = o.active.map((a) => { const n = a.done ? undefined : next.shift(); return n ? { id: n.id, progress: 0, done: false, claimed: false } : a; });
  o.rerolledToday = true;
  return true;
}

export interface OrderThrowCtx {
  r: ThrowResult;
  /** consecutive PERFECT catches up to and including this throw */
  perfectStreak: number;
  /** coins banked this run so far (after this throw) */
  runBank: number;
}
/** progress from one finished throw; returns the ids that became done now */
export function applyOrderThrow(o: Orders, c: OrderThrowCtx): string[] {
  const done: string[] = [];
  const { r } = c;
  const count = (k: string): number => r.haul.filter((h) => h.kind === k).length;
  for (const a of o.active) {
    const d = ORDER_BY_ID[a.id];
    if (!d || a.done) continue;
    let p = a.progress;
    switch (d.metric) {
      case 'haulKindOneThrow': if (r.caught && d.kind) p = Math.max(p, count(d.kind)); break;
      case 'gemsOneThrow': if (r.caught) p = Math.max(p, count('gem')); break;
      case 'perfectStreak': p = Math.max(p, c.perfectStreak); break;
      case 'stretchDistanceCaught': if (r.caught && r.stretchTicks > 0) p = Math.max(p, Math.floor(r.distanceM)); break;
      case 'clutchCatches': if (r.caught && r.clutch) p += 1; break;
      case 'catches': if (r.caught) p += 1; break;
      case 'distanceCaught': if (r.caught) p = Math.max(p, Math.floor(r.distanceM)); break;
      case 'relicRetrieved': if (r.caught && r.relic) p += 1; break;
      case 'runBank': p = Math.max(p, c.runBank); break;
    }
    a.progress = Math.min(p, d.target);
    if (a.progress >= d.target) { a.done = true; done.push(a.id); }
  }
  return done;
}

export interface OrderPay { id: string; coins: number; trail: TrailId | null }
/** pay a done order once (claimed); null if unknown, not done or already paid */
export function payOrder(s: SaveV1, id: string): OrderPay | null {
  const a = s.orders.active.find((x) => x.id === id), d = ORDER_BY_ID[id];
  if (!a || !d || !a.done || a.claimed) return null;
  a.claimed = true;
  if ('trail' in d.reward && !s.trails.owned.includes(d.reward.trail)) { s.trails.owned.push(d.reward.trail); return { id, coins: 0, trail: d.reward.trail }; }
  const coins = orderCoins(s);
  s.coins += coins;
  return { id, coins, trail: null };
}
export function orderCoins(s: SaveV1): number { return Math.max(1, Math.round(0.4 * (cheapestNext(s.upgrades) ?? 250))); }
