// Progress (PRD §9): a relic counts only when the throw that carries it is caught — then the next biome opens,
// models unlock (relic 2 → Tri-Wing, relic 4 → Featherlight) and completion is 20/40/60/80/100. Pure over the save.
import { RELIC_ORDER } from '../data/biomes';
import type { SaveV1 } from '../../core/saveSchema';
import type { ThrowResult } from '../data/types';
import type { RelicId, ModelId } from '../data/ids';

export interface ProgressEvents {
  relic: RelicId | null;
  /** 1-based relic number, for happytime('relicN') */
  relicIndex: number | null;
  models: ModelId[];
  completionPct: number | null;
  pb: boolean;
}

export function completionOf(save: SaveV1): number { return Math.min(5, save.relics.length) * 20; }

/** Apply one finished throw to the save. Returns what happened (side effects are the caller's: SDK, FX). */
export function applyThrowProgress(save: SaveV1, r: ThrowResult): ProgressEvents {
  const out: ProgressEvents = { relic: null, relicIndex: null, models: [], completionPct: null, pb: false };
  if (!r.caught) return out;            // a carried relic is lost with the miss
  if (r.distanceM > save.bestM) { save.bestM = Math.floor(r.distanceM * 10) / 10; out.pb = true; }
  const next = RELIC_ORDER[save.relics.length];
  if (r.relic && next && r.relic === next.id && !save.relics.includes(r.relic)) {
    save.relics.push(r.relic);
    out.relic = r.relic; out.relicIndex = save.relics.length;
    out.completionPct = next.completionPct;
    if (next.unlocksModel && !save.models.owned.includes(next.unlocksModel)) { save.models.owned.push(next.unlocksModel); out.models.push(next.unlocksModel); }
  }
  return out;
}
