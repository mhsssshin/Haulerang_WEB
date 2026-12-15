// Daily orders (PRD §10): three per UTC day from a shuffle seeded by the day key only (pure: same day → same orders on
// every device); one free reroll swaps the unfinished ones for the next picks of the same shuffle. Progress reducers
// read the ThrowResult; a finished order pays once (coins = 0.4 × cheapest next, or its trail; an owned trail pays coins).
import { ORDERS, ORDER_BY_ID, ORDERS_PER_DAY, type OrderDef } from '../data/orders';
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
export function ordersForDay(day: string): string[] { return orderShuffle(day).slice(0, ORDERS_PER_DAY).map((o) => o.id); }

/** a new UTC day → that day's three orders, progress 0, reroll available. True when it changed. */
export function ensureOrdersDay(o: Orders, day: string): boolean {
  const known = o.active.every((a) => ORDER_BY_ID[a.id]) && o.active.length === ORDERS_PER_DAY;
  if (o.day === day && known) return false;
  o.day = day; o.rerolledToday = false;
  o.active = ordersForDay(day).map((id) => ({ id, progress: 0, done: false, claimed: false }));
  return true;
}

/** the free daily reroll: unfinished orders become the next unused picks of the day's shuffle */
export function rerollOrders(o: Orders, day: string): boolean {
  if (o.day !== day || o.rerolledToday) return false;
  const used = new Set(o.active.map((a) => a.id));
  const next = orderShuffle(day).filter((d) => !used.has(d.id));
  o.active = o.active.map((a) => (a.done ? a : { id: (next.shift() as OrderDef).id, progress: 0, done: false, claimed: false }));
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
