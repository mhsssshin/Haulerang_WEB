// The "now → next" numbers on an upgrade card (UPU benchmark 3, item 3): metres for speed and distances (10 px = 1 m),
// "x1.25" against level 0 for the rest.
import { UPGRADES } from '../data/upgrades';
import type { StatKey, UpgradeDef } from '../data/types';
import type { UpgradeId } from '../data/ids';

const PX_PER_M = 10;

/** the stat's value at level 0, from the upgrade tables */
function base(id: UpgradeId, stat: StatKey): number {
  const def: UpgradeDef = UPGRADES[id];
  const s = def.stats.find((x) => x.stat === stat);
  if (!s) return 1;
  return 'table' in s ? (s.table[0] ?? 1) : s.from;
}

export function previewValue(stat: StatKey, v: number): string {
  switch (stat) {
    case 'armSpeed': return `${Math.round(v / PX_PER_M)}`;
    case 'reachPx': case 'pickupRadiusPx': return (v / PX_PER_M).toFixed(1);
    case 'spinDecay': return `x${(base('twist', stat) / v).toFixed(2)}`; // less loss = longer spin
    case 'hover': return `x${(v / base('aerofoil', stat)).toFixed(2)}`;
    case 'massMul': return `x${v.toFixed(2)}`;
    default: return `${Math.round(v)}`;
  }
}
