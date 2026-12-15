// Workshop upgrades (BALANCE §3 stat tables, §6 costs). Linear stats interpolate from level 0 to maxLevel.
import type { UpgradeDef } from './types';
import type { UpgradeId } from './ids';

export const UPGRADES: Readonly<Record<UpgradeId, UpgradeDef>> = {
  arm: {
    id: 'arm', nameKey: 'upgrade.arm', maxLevel: 12, icon: 'arm', cost: { base: 30, exp: 1.90, geo: 1.22 },
    stats: [
      { stat: 'armSpeed', table: [300, 370, 450, 540, 640, 760, 900, 1060, 1240, 1450, 1700, 2000, 2350] },
      { stat: 'turnPull', from: 150, to: 90 },
    ],
  },
  twist: {
    id: 'twist', nameKey: 'upgrade.twist', maxLevel: 10, icon: 'twist', cost: { base: 35, exp: 1.92, geo: 1.22 },
    stats: [{ stat: 'spinDecay', table: [0.040, 0.032, 0.025, 0.019, 0.0145, 0.011, 0.0085, 0.0066, 0.0052, 0.0042, 0.0035] }],
  },
  aerofoil: {
    id: 'aerofoil', nameKey: 'upgrade.aerofoil', maxLevel: 8, icon: 'aerofoil', cost: { base: 45, exp: 1.95, geo: 1.22 },
    stats: [{ stat: 'hover', from: 1.10, to: 1.55 }, { stat: 'cdx', from: 0.040, to: 0.020 }],
  },
  grip: {
    id: 'grip', nameKey: 'upgrade.grip', maxLevel: 8, icon: 'grip', cost: { base: 40, exp: 1.90, geo: 1.22 },
    stats: [
      { stat: 'goodTicks', table: [6, 7, 7, 8, 9, 10, 10, 11, 12] },
      { stat: 'perfectTicks', table: [2, 2, 2, 3, 3, 3, 4, 4, 4] },
      { stat: 'reachPx', from: 90, to: 140 },
    ],
  },
  snag: {
    id: 'snag', nameKey: 'upgrade.snag', maxLevel: 6, icon: 'snag', cost: { base: 50, exp: 1.95, geo: 1.22 },
    stats: [{ stat: 'pickupRadiusPx', table: [28, 34, 40, 46, 52, 58, 64] }],
  },
  counterweight: {
    id: 'counterweight', nameKey: 'upgrade.counterweight', maxLevel: 8, icon: 'counterweight', cost: { base: 55, exp: 1.98, geo: 1.22 },
    stats: [{ stat: 'massMul', table: [1.00, 0.92, 0.85, 0.78, 0.71, 0.64, 0.57, 0.51, 0.45] }],
  },
};
