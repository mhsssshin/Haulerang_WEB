// UPU benchmark 1 (2026-12-30): every upgrade bolts a part onto the boomerang, and the total level evolves its look.
// Cosmetic only: the sim never reads this.
import { UPGRADE_IDS, type UpgradeId } from './ids';

/** a part's stage by its upgrade level: 0 none, 1 installed (Lv1), 2 (Lv4), 3 (Lv8) */
export const PART_STAGE_AT: readonly number[] = [1, 4, 8];
/** the whole blade's stage by total levels: 1 parts, 2 gold glow, 3 ribbon trail, 4 rainbow aura, 5 orbiting sparks */
export const EVOLUTION_AT: readonly number[] = [1, 6, 14, 28, 48];

export interface GearLook { parts: Record<UpgradeId, number>; stage: number }

const reached = (marks: readonly number[], level: number): number => marks.filter((m) => level >= m).length;
export const partStage = (level: number): number => reached(PART_STAGE_AT, level);

export function gearLook(levels: Readonly<Record<UpgradeId, number>>): GearLook {
  const parts: Record<UpgradeId, number> = { arm: 0, twist: 0, aerofoil: 0, grip: 0, snag: 0, counterweight: 0 };
  let total = 0;
  for (const id of UPGRADE_IDS) { parts[id] = partStage(levels[id]); total += levels[id]; }
  return { parts, stage: reached(EVOLUTION_AT, total) };
}
