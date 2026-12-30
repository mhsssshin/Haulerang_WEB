// Shop policies: cheapest affordable, or value per coin with a safety rule (catch rate < 65 % → catch-side upgrades).
import { upgradePrice, lockedBy } from '../../src/game/meta/Economy';
import { UPGRADE_IDS, type UpgradeId } from '../../src/game/data/ids';
import type { BotMemory } from './policy';

export function cheapestOf(levels: Readonly<Record<UpgradeId, number>>, coins: number, only?: readonly UpgradeId[]): UpgradeId | null {
  let best: UpgradeId | null = null, bc = Infinity;
  for (const id of only ?? UPGRADE_IDS) { const c = lockedBy(levels, id) ? null : upgradePrice(levels, id); if (c !== null && c <= coins && c < bc) { bc = c; best = id; } }
  return best;
}
/** how much a level is worth to a player who wants distance and catches (Δ expected bank, relative) */
const VALUE: Readonly<Record<UpgradeId, number>> = { arm: 1.0, twist: 0.85, aerofoil: 0.75, grip: 0.7, snag: 0.45, counterweight: 0.65 };
const SAFETY: readonly UpgradeId[] = ['grip', 'aerofoil', 'counterweight'];
export function valueShop(levels: Readonly<Record<UpgradeId, number>>, coins: number, mem: BotMemory): UpgradeId | null {
  const rate = mem.recent.length ? mem.recent.filter(Boolean).length / mem.recent.length : 1;
  if (mem.recent.length >= 6 && rate < 0.65) { const s = cheapestOf(levels, coins, SAFETY); if (s) return s; }
  let best: UpgradeId | null = null, bv = 0;
  for (const id of UPGRADE_IDS) {
    const c = lockedBy(levels, id) ? null : upgradePrice(levels, id);
    if (c === null || c > coins) continue;
    const v = VALUE[id] / c;
    if (v > bv) { bv = v; best = id; }
  }
  return best;
}
