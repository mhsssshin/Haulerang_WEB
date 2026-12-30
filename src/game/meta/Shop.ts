// Workshop reducer (PRD §8, BALANCE §6): buy upgrades, equip models/trails, buy Tailwind with coins. Pure over the
// save; the caller persists immediately. Effect previews read the sim's own stat resolver (no duplicated numbers).
import { UPGRADES } from '../data/upgrades';
import { MODELS } from '../data/models';
import { TRAILS } from '../data/trails';
import { ECONOMY } from '../data/economy';
import { MODEL_IDS, TAILWIND_MAX_THROWS, type ModelId, type TrailId, type UpgradeId } from '../data/ids';
import { ITEM_PRICE, SWAP_PRICE, type ItemId } from '../data/items';
import { statAt } from '../sim/stats';
import { upgradePrice, lockedBy, tailwindPrice, discounted } from './Economy';
import { costMul } from './Progression';
import type { SaveV1 } from '../../core/saveSchema';
import type { StatKey } from '../data/types';

export type BuyFail = 'max' | 'funds' | 'locked' | 'active';
export interface BuyResult { ok: boolean; reason: BuyFail | null; cost: number }

/** shop prices as this player pays them (the cost perk) */
export const modelPrice = (save: SaveV1, id: ModelId): number => discounted(MODELS[id].price, costMul(save));
export const itemPrice = (save: SaveV1, id: ItemId): number => discounted(ITEM_PRICE[id], costMul(save));
export const swapPrice = (save: SaveV1): number => discounted(SWAP_PRICE, costMul(save));

export function buyUpgrade(save: SaveV1, id: UpgradeId): BuyResult {
  const cost = upgradePrice(save.upgrades, id, costMul(save));
  if (cost === null) return { ok: false, reason: 'max', cost: 0 };
  if (lockedBy(save.upgrades, id) !== null) return { ok: false, reason: 'locked', cost };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.upgrades[id]++;
  return { ok: true, reason: null, cost };
}

/** buy a boomerang; it is equipped at once */
export function buyModel(save: SaveV1, id: ModelId): BuyResult {
  const cost = modelPrice(save, id);
  if (save.models.owned.includes(id)) return { ok: false, reason: 'active', cost };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.models.owned.push(id); save.models.equipped = id;
  return { ok: true, reason: null, cost };
}
/** a boomerang the player does not own yet is within reach of the wallet */
export function canBuyModel(save: SaveV1): boolean { return MODEL_IDS.some((id) => !save.models.owned.includes(id) && save.coins >= modelPrice(save, id)); }
export function equipModel(save: SaveV1, id: ModelId): boolean {
  if (!save.models.owned.includes(id)) return false;
  save.models.equipped = id; return true;
}
export function equipTrail(save: SaveV1, id: TrailId): boolean {
  if (!save.trails.owned.includes(id)) return false;
  save.trails.equipped = id; return true;
}

/** Tailwind (×1.25 launch speed for the next 3 throws) with coins; one at a time */
export function buyTailwind(save: SaveV1): BuyResult {
  const cost = tailwindPrice(save.upgrades, costMul(save));
  if (save.tailwindThrowsLeft > 0) return { ok: false, reason: 'active', cost };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.tailwindThrowsLeft = TAILWIND_MAX_THROWS;
  return { ok: true, reason: null, cost };
}
/** E7 ①: unlock a Launch Pad item; it is equipped at once (one rides out per throw) */
export function buyItem(save: SaveV1, id: ItemId): BuyResult {
  const cost = itemPrice(save, id);
  if (save.items.owned.includes(id)) return { ok: false, reason: 'active', cost };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.items.owned.push(id); save.items.equipped = id;
  return { ok: true, reason: null, cost };
}
/** E7 ①: equip an unlocked item on the Launch Pad, or take the equipped one off (null) */
export function equipItem(save: SaveV1, id: ItemId | null): boolean {
  if (id !== null && !save.items.owned.includes(id)) return false;
  save.items.equipped = id; return true;
}
/** E7 ⑤: unlock Swap (front ↔ next in flight), once */
export function buySwap(save: SaveV1): BuyResult {
  const cost = swapPrice(save);
  if (save.items.swap) return { ok: false, reason: 'active', cost };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.items.swap = true;
  return { ok: true, reason: null, cost };
}
export const TAILWIND_V0_MUL = ECONOMY.tailwind.v0Mul;

/** the stat each card previews (PRD §8 "바뀌는 값") */
export const PREVIEW_STAT: Readonly<Record<UpgradeId, StatKey>> = {
  arm: 'armSpeed', twist: 'spinDecay', aerofoil: 'hover', grip: 'reachPx', snag: 'pickupRadiusPx', counterweight: 'massMul',
};
export interface Preview { stat: StatKey; now: number; next: number | null }
export function upgradePreview(id: UpgradeId, level: number): Preview {
  const stat = PREVIEW_STAT[id];
  return { stat, now: statAt(id, stat, level), next: level >= UPGRADES[id].maxLevel ? null : statAt(id, stat, level + 1) };
}

export function trailLocked(save: SaveV1, id: TrailId): boolean { return !save.trails.owned.includes(id) && TRAILS[id].unlock !== null; }
