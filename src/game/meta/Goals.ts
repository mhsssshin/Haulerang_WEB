// READY goals (IMPROVEMENTS A2, PRD §11): the two reasons to throw again, always on screen while READY —
// the next relic (metres to go past the best) and the next Arm Power level (coins to go). Pure over the save.
import { nextGoal, nextMilestone, type MilestoneGoal, type Summary } from './Run';
import { upgradePrice, lockedBy } from './Economy';
import { costMul, type Growth } from './Progression';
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

/** E27: the summary's one "why one more run" line. Items carried over beat an upgrade that can be bought now, which beats
 *  the closest upgrade (coins to go); with everything maxed there is only the distance (null = the goal box has it) */
export type SummaryHook =
  | { kind: 'carry'; items: NonNullable<Summary['saved']> }
  | { kind: 'upgrade'; id: UpgradeId; toLevel: number; left: number };

export function summaryHook(s: Pick<Summary, 'saved'>, save: Pick<SaveV1, 'coins' | 'upgrades'> & { growth?: Growth }): SummaryHook | null {
  const mul = save.growth ? costMul({ growth: save.growth }) : 1;
  if (s.saved?.length) return { kind: 'carry', items: s.saved };
  let pick: { id: UpgradeId; cost: number } | null = null;
  for (const id of UPGRADE_IDS) { const c = lockedBy(save.upgrades, id) ? null : upgradePrice(save.upgrades, id, mul); if (c !== null && (pick === null || c < pick.cost)) pick = { id, cost: c }; }
  // the distance track first once it is affordable; otherwise the cheapest one (the closest goal)
  const arm = upgradePrice(save.upgrades, 'arm', mul);
  if (arm !== null && arm <= save.coins) pick = { id: 'arm', cost: arm };
  return pick ? { kind: 'upgrade', id: pick.id, toLevel: save.upgrades[pick.id] + 1, left: Math.max(0, pick.cost - save.coins) } : null;
}

export function readyGoals(save: Pick<SaveV1, 'relics' | 'bestM' | 'coins' | 'upgrades'> & { growth?: Growth }): ReadyGoals {
  const mul = save.growth ? costMul({ growth: save.growth }) : 1;
  const g = nextGoal(save.relics.length, save.bestM);
  const relic = g ? { id: g.relic, nameKey: g.nameKey, atM: g.atM, leftM: g.toGoM, frac: clamp01(save.bestM / g.atM) } : null;
  let pick: { id: UpgradeId; cost: number } | null = null;
  const armCost = upgradePrice(save.upgrades, 'arm', mul);
  if (armCost !== null) pick = { id: 'arm', cost: armCost };
  else for (const id of UPGRADE_IDS) { const c = lockedBy(save.upgrades, id) ? null : upgradePrice(save.upgrades, id, mul);if (c !== null && (pick === null || c < pick.cost)) pick = { id, cost: c }; }
  const upgrade = pick ? { id: pick.id, toLevel: save.upgrades[pick.id] + 1, cost: pick.cost, left: Math.max(0, pick.cost - save.coins), frac: clamp01(save.coins / pick.cost) } : null;
  const ms = nextMilestone(save.relics.length, save.bestM);
  const milestone = ms ? { ...ms, frac: clamp01((save.bestM - ms.fromM) / Math.max(1, ms.atM - ms.fromM)) } : null;
  return { relic, bestM: save.bestM, milestone, upgrade };
}
