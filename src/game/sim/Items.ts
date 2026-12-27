// E7: the active items (data/items.ts). A capsule's item is a pure function of the throw seed and the capsule id, so
// replays and Predict agree; using one changes the state only through these functions. E24: no item pushes the blade
// up on the way home.
import { ITEMS, ITEM_IDS, type ItemId } from '../data/items';
import { TUNING } from '../data/tuning';
import { FIXED_DT } from '../../config';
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
  if (!lost) {
    st.queue.push(item);
    st.kept.push(st.phase === 'RETURN' || (st.phase === 'STALL' && st.turned)); // E25
  }
  ev.push({ type: 'itemGet', item, lost });
}

/** E25: what the next throw starts with: the unused items snagged on the way home, oldest first, leaving room for the
 *  equipped Launch Pad item */
export function carryOver(st: ThrowState, equipped: ItemId | null = null): ItemId[] {
  return st.queue.filter((_, i) => st.kept[i]).slice(0, ITEMS.queueMax - (equipped ? 1 : 0));
}

const addSpin = (st: ThrowState, amount: number): void => { st.s = Math.min(1, st.s + amount); };

/** fire the front item (FIFO): returns false when the queue is empty */
export function useItem(st: ThrowState, ev: SimEvent[]): boolean {
  const item = st.queue.shift();
  if (!item) return false;
  st.kept.shift();
  switch (item) {
    case 'rocket':
      addSpin(st, ITEMS.rocketSpin);
      if (st.phase !== 'OUT') break; // on the way home: the spin only, never a lift
      st.vx = Math.min(TUNING.maxVx, st.vx + ITEMS.rocketV0 * Math.min(TUNING.maxVx, st.v0));
      takeGust(st, Math.max(st.gustVy, 0) + gustKick(ITEMS.rocketVy, st.x));
      st.rocketTicks = ITEMS.rocketTicks;
      break;
    case 'magnet': st.magnetTicks = ITEMS.magnetTicks; break;
    case 'feather':
      st.m = Math.max(1, st.m * ITEMS.featherMassMul);
      addSpin(st, ITEMS.featherSpin);
      st.featherTicks = ITEMS.featherTicks;
      break;
    case 'trisplit': st.trisplitTicks = ITEMS.trisplitTicks; break;
    case 'midas':
      st.midasTicks = ITEMS.midasTicks;
      st.midasSave = true;
      st.gustVy = Math.max(0, st.gustVy); // a downdraft already blowing lets go
      break;
    case 'autoreel': st.autoReel = true; break;
  }
  ev.push({ type: 'itemUse', item });
  return true;
}

/** E7 ⑤: the front and the next item trade places (Swap unlocked, two or more queued); false otherwise */
export function swapItems(st: ThrowState, ev: SimEvent[]): boolean {
  const a = st.queue[0], b = st.queue[1];
  if (!st.canSwap || !a || !b) return false;
  st.queue[0] = b; st.queue[1] = a;
  st.kept = [st.kept[1] ?? false, st.kept[0] ?? false, ...st.kept.slice(2)];
  ev.push({ type: 'itemSwap', front: b });
  return true;
}

/** one tick of the timed effects. The rocket burns on the way out only and ends at the turn. */
export function stepItemBuffs(st: ThrowState): void {
  if (st.magnetTicks > 0) st.magnetTicks--;
  if (st.featherTicks > 0) st.featherTicks--;
  if (st.trisplitTicks > 0) st.trisplitTicks--;
  if (st.midasTicks > 0 && --st.midasTicks === 0) st.midasSave = false;
  if (st.phase !== 'OUT') { st.rocketTicks = 0; return; }
  if (st.rocketTicks > 0) {
    st.rocketTicks--;
    st.vx = Math.min(TUNING.maxVx, st.vx + ITEMS.rocketThrust * FIXED_DT);
    st.gustVy = Math.max(st.gustVy, ITEMS.rocketHoldVy);
  }
}

/** loot pickup radius with the magnet running (hazards are judged with the blade's own radius) */
export function pickupRadius(st: ThrowState): number {
  return st.stats.pickupRadiusPx * (st.magnetTicks > 0 ? ITEMS.magnetMul : 1);
}

/** trisplit: height of clone blade `side` (+1 above, −1 below), weaving */
export function cloneY(st: ThrowState, side: 1 | -1, flightTicks: number = st.flightTicks, y: number = st.y): number {
  return Math.max(12, y + side * (ITEMS.trisplitSpreadPx + ITEMS.trisplitWeavePx * Math.sin(flightTicks * ITEMS.trisplitRate)));
}
