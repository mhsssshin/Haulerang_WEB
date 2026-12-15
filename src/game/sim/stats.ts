// Stat resolver (T04): linear and table stats per upgrade level (BALANCE §3) + model modifiers.
import { UPGRADES } from '../data/upgrades';
import { MODELS } from '../data/models';
import { WIND_OF_DAY } from '../data/windOfDay';
import { ECONOMY } from '../data/economy';
import { TUNING } from '../data/tuning';
import type { StatKey, Loadout } from '../data/types';
import type { UpgradeId } from '../data/ids';
import type { ResolvedStats } from './types';

/** Value of `stat` provided by `upgradeId` at `level` (clamped to 0..maxLevel). */
export function statAt(upgradeId: UpgradeId, stat: StatKey, level: number): number {
  const def = UPGRADES[upgradeId];
  const spec = def.stats.find((x) => x.stat === stat);
  if (!spec) throw new Error(`${upgradeId} has no stat ${stat}`);
  const lv = Math.max(0, Math.min(def.maxLevel, Math.floor(level)));
  if ('table' in spec) return spec.table[lv] ?? spec.table[spec.table.length - 1] ?? 0;
  return spec.from + ((spec.to - spec.from) * lv) / def.maxLevel;
}

export function resolveStats(l: Loadout): ResolvedStats {
  const mods = MODELS[l.model].mods;
  const lv = l.levels;
  return {
    armSpeed: statAt('arm', 'armSpeed', lv.arm),
    armMul: mods.armMul ?? 1,
    turnPull: statAt('arm', 'turnPull', lv.arm) * (mods.turnMul ?? 1),
    spinDecay: statAt('twist', 'spinDecay', lv.twist) * (mods.decayMul ?? 1),
    hover: statAt('aerofoil', 'hover', lv.aerofoil),
    cdx: statAt('aerofoil', 'cdx', lv.aerofoil),
    goodTicks: statAt('grip', 'goodTicks', lv.grip),
    perfectTicks: statAt('grip', 'perfectTicks', lv.grip),
    reachPx: statAt('grip', 'reachPx', lv.grip),
    pickupRadiusPx: statAt('snag', 'pickupRadiusPx', lv.snag),
    massMul: statAt('counterweight', 'massMul', lv.counterweight) * (mods.massMul ?? 1),
    v0Mul: (l.tailwind ? ECONOMY.tailwind.v0Mul : 1) * (WIND_OF_DAY[l.windOfDay].mods.v0Mul ?? 1),
    streakMul: 1 + Math.min(TUNING.streakV0Step * Math.max(0, l.streak), TUNING.streakV0Cap),
  };
}
