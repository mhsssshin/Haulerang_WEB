// E7: the active items (data/items.ts). A capsule's item is a pure function of the throw seed and the capsule id, so
// replays and Predict agree; using one changes the state only through these functions.
import { ITEMS, ITEM_IDS, type ItemId } from '../data/items';
import { TUNING } from '../data/tuning';
import { hash32 } from '../../core/rng';
import { takeGust, gustKick } from './GlideLine';
import type { ThrowState, SimEvent } from './types';

/** the item inside capsule `id` of this throw */
export function itemFor(seed: number, id: number): ItemId {
  return ITEM_IDS[hash32(seed, id, 'item') % ITEM_IDS.length] ?? 'rocket';
}

/** a capsule snagged: the item joins the back of the queue (lost if the queue is full) */
export function loadItem(st: ThrowState, item: ItemId, ev: SimEvent[]): void {
  const lost = st.queue.length >= ITEMS.queueMax;
  if (!lost) st.queue.push(item);
  ev.push({ type: 'itemGet', item, lost });
}

/** fire the front item (FIFO): returns false when the queue is empty */
export function useItem(st: ThrowState, ev: SimEvent[]): boolean {
  const item = st.queue.shift();
  if (!item) return false;
  switch (item) {
    case 'rocket':
      if (st.phase === 'OUT') st.vx = Math.min(TUNING.maxVx, st.vx + ITEMS.rocketV0 * Math.min(TUNING.maxVx, st.v0));
      takeGust(st, Math.max(st.gustVy, 0) + gustKick(ITEMS.rocketVy, st.x));
      break;
    case 'magnet': st.magnetTicks = ITEMS.magnetTicks; break;
    case 'mega': st.megaTicks = ITEMS.megaTicks; break;
    case 'slowmo': break; // render only: main slows the frame clock (never the sim)
    case 'rescue':
      st.gustVy = Math.max(st.gustVy, 0) + ITEMS.rescueVy;
      st.updraftTicks = Math.max(st.updraftTicks, ITEMS.rescueTicks);
      break;
  }
  ev.push({ type: 'itemUse', item });
  return true;
}

/** E7 ⑤: the front and the next item trade places (Swap unlocked, two or more queued); false otherwise */
export function swapItems(st: ThrowState, ev: SimEvent[]): boolean {
  const a = st.queue[0], b = st.queue[1];
  if (!st.canSwap || !a || !b) return false;
  st.queue[0] = b; st.queue[1] = a;
  ev.push({ type: 'itemSwap', front: b });
  return true;
}

/** pickup radius with the magnet / mega running */
export function pickupRadius(st: ThrowState): number {
  return st.stats.pickupRadiusPx * (st.magnetTicks > 0 ? ITEMS.magnetMul : 1) * (st.megaTicks > 0 ? ITEMS.megaMul : 1);
}
