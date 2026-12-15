// Workshop reducer (PRD §8, BALANCE §6): buy upgrades, equip models/trails, buy Tailwind with coins. Pure over the
// save; the caller persists immediately. Effect previews read the sim's own stat resolver (no duplicated numbers).
import { UPGRADES } from '../data/upgrades';
import { MODELS } from '../data/models';
import { TRAILS } from '../data/trails';
import { RELIC_ORDER } from '../data/biomes';
import { ECONOMY } from '../data/economy';
import { TAILWIND_MAX_THROWS, type ModelId, type TrailId, type UpgradeId } from '../data/ids';
import { statAt } from '../sim/stats';
import { upgradeCost, tailwindPrice } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';
import type { StatKey } from '../data/types';

export type BuyFail = 'max' | 'funds' | 'locked' | 'active';
export interface BuyResult { ok: boolean; reason: BuyFail | null; cost: number }

export function buyUpgrade(save: SaveV1, id: UpgradeId): BuyResult {
  const cost = upgradeCost(id, save.upgrades[id]);
  if (cost === null) return { ok: false, reason: 'max', cost: 0 };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.upgrades[id]++;
  return { ok: true, reason: null, cost };
}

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
  const cost = tailwindPrice(save.upgrades);
  if (save.tailwindThrowsLeft > 0) return { ok: false, reason: 'active', cost };
  if (save.coins < cost) return { ok: false, reason: 'funds', cost };
  save.coins -= cost; save.tailwindThrowsLeft = TAILWIND_MAX_THROWS;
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

export interface ModelView { id: ModelId; owned: boolean; equipped: boolean; unlockRelicIndex: number | null }
export function modelUnlockIndex(id: ModelId): number | null {
  const u = MODELS[id].unlock;
  if (!u) return null;
  return RELIC_ORDER.findIndex((r) => r.id === u.relic) + 1;
}
export function trailLocked(save: SaveV1, id: TrailId): boolean { return !save.trails.owned.includes(id) && TRAILS[id].unlock !== null; }
