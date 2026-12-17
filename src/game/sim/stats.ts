// Stat resolver (T04): linear and table stats per upgrade level (BALANCE §3) + model modifiers + relic bonuses.
import { UPGRADES } from '../data/upgrades';
import { MODELS } from '../data/models';
import { WIND_OF_DAY } from '../data/windOfDay';
import { relicBonus } from '../data/biomes';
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
    spinDecay: statAt('twist', 'spinDecay', lv.twist) * (mods.decayMul ?? 1) * relicBonus(l.relics, 'spinDecay'),
    hover: statAt('aerofoil', 'hover', lv.aerofoil),
    cdx: statAt('aerofoil', 'cdx', lv.aerofoil),
    goodTicks: statAt('grip', 'goodTicks', lv.grip),
    perfectTicks: statAt('grip', 'perfectTicks', lv.grip),
    reachPx: statAt('grip', 'reachPx', lv.grip) * relicBonus(l.relics, 'reach'),
    pickupRadiusPx: statAt('snag', 'pickupRadiusPx', lv.snag) * (mods.pickupMul ?? 1),
    kinkV0: mods.kinkV0 ?? 0, bounces: mods.bounces ?? 0, fruitMul: mods.fruitMul ?? 1, twinPx: mods.twinPx ?? 0,
    windRide: mods.windRide ?? 0, rocketV0: mods.rocketV0 ?? 0, loopBack: mods.loopBack ?? false,
    hops: mods.hops ?? 0, shield: mods.shield ?? false, luckyMul: mods.luckyMul ?? 1, snowV0: mods.snowV0 ?? 0, homing: mods.homing ?? 0,
    sagMul: relicBonus(l.relics, 'sag'),
    massMul: statAt('counterweight', 'massMul', lv.counterweight) * (mods.massMul ?? 1),
    v0Mul: (l.tailwind ? ECONOMY.tailwind.v0Mul : 1) * (WIND_OF_DAY[l.windOfDay].mods.v0Mul ?? 1) * relicBonus(l.relics, 'v0'),
    streakMul: 1 + Math.min(TUNING.streakV0Step * Math.max(0, l.streak), TUNING.streakV0Cap),
  };
}
