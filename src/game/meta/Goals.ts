// READY goals (IMPROVEMENTS A2, PRD §11): the two reasons to throw again, always on screen while READY —
// the next relic (metres to go past the best) and the next Arm Power level (coins to go). Pure over the save.
import { nextGoal, nextMilestone, type MilestoneGoal } from './Run';
import { upgradeCost } from './Economy';
import { UPGRADE_IDS, type RelicId, type UpgradeId } from '../data/ids';
import type { SaveV1 } from '../../core/saveSchema';

export interface ReadyGoals {
  /** next relic; null when all are home (then `bestM` is the target) */
  relic: { id: RelicId; nameKey: string; atM: number; leftM: number; frac: number } | null;
  bestM: number;
  /** B1: the next distance marker before the next relic (the card shows it in place of the relic line) */
  milestone: (MilestoneGoal & { frac: number }) | null;
  /** next level of the distance track (Arm Power), or the cheapest other track once Arm is maxed; null = all maxed */
  upgrade: { id: UpgradeId; toLevel: number; cost: number; left: number; frac: number } | null;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export function readyGoals(save: Pick<SaveV1, 'relics' | 'bestM' | 'coins' | 'upgrades'>): ReadyGoals {
  const g = nextGoal(save.relics.length, save.bestM);
  const relic = g ? { id: g.relic, nameKey: g.nameKey, atM: g.atM, leftM: g.toGoM, frac: clamp01(save.bestM / g.atM) } : null;
  let pick: { id: UpgradeId; cost: number } | null = null;
  const armCost = upgradeCost('arm', save.upgrades.arm);
  if (armCost !== null) pick = { id: 'arm', cost: armCost };
  else for (const id of UPGRADE_IDS) { const c = upgradeCost(id, save.upgrades[id]); if (c !== null && (pick === null || c < pick.cost)) pick = { id, cost: c }; }
  const upgrade = pick ? { id: pick.id, toLevel: save.upgrades[pick.id] + 1, cost: pick.cost, left: Math.max(0, pick.cost - save.coins), frac: clamp01(save.coins / pick.cost) } : null;
  const ms = nextMilestone(save.relics.length, save.bestM);
  const milestone = ms ? { ...ms, frac: clamp01((save.bestM - ms.fromM) / Math.max(1, ms.atM - ms.fromM)) } : null;
  return { relic, bestM: save.bestM, milestone, upgrade };
}
