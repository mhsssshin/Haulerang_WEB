// Workshop upgrades (BALANCE §3 stat tables, §6 costs). Linear stats interpolate from level 0 to maxLevel.
import type { UpgradeDef } from './types';
import type { UpgradeId } from './ids';

// requires: the card stays locked until that upgrade has one level (BALANCE §6b). The chain follows the Lv1 price order.
export const UPGRADES: Readonly<Record<UpgradeId, UpgradeDef>> = {
  arm: {
    id: 'arm', nameKey: 'upgrade.arm', maxLevel: 16, icon: 'arm', cost: { base: 36, exp: 1.10, geo: 1.7, lateFrom: 8, lateGeo: 1.18 },
    stats: [
      { stat: 'armSpeed', table: [300, 380, 470, 560, 650, 790, 950, 1160, 1420, 1590, 1930, 2180, 2340, 2420, 2480, 2520, 2550] },
      { stat: 'turnPull', table: [150, 145, 140, 135, 130, 125, 120, 115, 110, 107, 104, 102, 102, 102, 102, 102, 102] },
    ],
  },
  twist: {
    id: 'twist', requires: 'arm',nameKey: 'upgrade.twist', maxLevel: 14, icon: 'twist', cost: { base: 42, exp: 1.12, geo: 1.7, lateFrom: 8, lateGeo: 1.2 },
    stats: [{ stat: 'spinDecay', table: [0.040, 0.032, 0.025, 0.019, 0.0145, 0.011, 0.0085, 0.0066, 0.0052, 0.0042, 0.0035, 0.0033, 0.0031, 0.0029, 0.0028] }],
  },
  aerofoil: {
    id: 'aerofoil', requires: 'grip',nameKey: 'upgrade.aerofoil', maxLevel: 12, icon: 'aerofoil', cost: { base: 54, exp: 1.15, geo: 1.7, lateFrom: 7, lateGeo: 1.2 },
    stats: [{ stat: 'hover', from: 1.10, to: 1.70 }, { stat: 'cdx', from: 0.040, to: 0.018 }],
  },
  grip: {
    id: 'grip', requires: 'twist',nameKey: 'upgrade.grip', maxLevel: 12, icon: 'grip', cost: { base: 48, exp: 1.10, geo: 1.7, lateFrom: 8, lateGeo: 1.25 },
    stats: [
      { stat: 'goodTicks', table: [6, 7, 7, 8, 8, 9, 9, 9, 10, 10, 11, 11, 12] },
      { stat: 'perfectTicks', table: [2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5] },
      { stat: 'reachPx', table: [90, 96, 102, 109, 115, 121, 127, 134, 140, 143, 146, 149, 152] },
    ],
  },
  snag: {
    id: 'snag', requires: 'aerofoil',nameKey: 'upgrade.snag', maxLevel: 10, icon: 'snag', cost: { base: 60, exp: 1.15, geo: 1.7, lateFrom: 5, lateGeo: 1.25 },
    // IMPROVEMENTS E15: ×1.5 → ×1.4 of the old table (was 28 … 82), so a first throw sweeps more than a few apples
    stats: [{ stat: 'pickupRadiusPx', table: [42, 51, 60, 68, 76, 84, 91, 98, 104, 109, 114] }],
  },
  counterweight: {
    id: 'counterweight', requires: 'snag',nameKey: 'upgrade.counterweight', maxLevel: 12, icon: 'counterweight', cost: { base: 66, exp: 1.18, geo: 1.7, lateFrom: 7, lateGeo: 1.2 },
    stats: [{ stat: 'massMul', table: [1.00, 0.92, 0.85, 0.78, 0.71, 0.64, 0.57, 0.51, 0.45, 0.41, 0.37, 0.34, 0.31] }],
  },
};
