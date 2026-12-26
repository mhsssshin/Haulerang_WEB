// Progress (PRD §9): a relic counts only when the throw that carries it is caught — then the next biome opens,
// its permanent bonus starts (RelicDef.bonus) and completion is 20/40/60/80/100. Pure over the save.
import { RELIC_ORDER } from '../data/biomes';
import { MILESTONES } from '../data/milestones';
import type { SaveV1 } from '../../core/saveSchema';
import type { MilestoneDef, ThrowResult } from '../data/types';
import type { RelicId } from '../data/ids';

export interface ProgressEvents {
  relic: RelicId | null;
  /** 1-based relic number, for happytime('relicN') */
  relicIndex: number | null;
  completionPct: number | null;
  pb: boolean;
  /** B1: distance markers passed for the first time by this caught throw (their coins are already in the wallet) */
  milestones: MilestoneDef[];
}

export function completionOf(save: SaveV1): number { return Math.min(5, save.relics.length) * 20; }

/** Apply one finished throw to the save. Returns what happened (side effects are the caller's: SDK, FX). */
export function applyThrowProgress(save: SaveV1, r: ThrowResult): ProgressEvents {
  const out: ProgressEvents = { relic: null, relicIndex: null, completionPct: null, pb: false, milestones: [] };
  if (!r.caught) return out;            // a carried relic is lost with the miss
  const before = save.bestM;
  if (r.distanceM > save.bestM) { save.bestM = Math.floor(r.distanceM * 10) / 10; out.pb = true; }
  for (const m of MILESTONES) if (before < m.atM && save.bestM >= m.atM) { out.milestones.push(m); save.coins += m.coins; }
  const next = RELIC_ORDER[save.relics.length];
  if (r.relic && next && r.relic === next.id && !save.relics.includes(r.relic)) {
    save.relics.push(r.relic);
    out.relic = r.relic; out.relicIndex = save.relics.length;
    out.completionPct = next.completionPct;
  }
  return out;
}
