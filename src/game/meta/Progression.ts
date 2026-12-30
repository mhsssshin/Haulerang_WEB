// XP → level → gems → permanent multipliers (data/progression). Pure over `save.growth`.
import { GEMS, PERKS, PERK_IDS, XP, type PerkId } from '../data/progression';
import type { ThrowResult } from '../data/types';

export interface Growth {
  level: number;
  /** XP inside the current level */
  xp: number;
  gems: number;
  perks: Record<PerkId, number>;
}
export const newGrowth = (): Growth => ({ level: 1, xp: 0, gems: 0, perks: { income: 0, xp: 0, cost: 0 } });

type Holder = { growth: Growth };

/** the multiplier a perk gives now (`at`: at another step, for the "now → next" preview) */
export function perkValue(id: PerkId, at: number): number { return Math.round((1 + PERKS[id].step * at) * 100) / 100; }
export const perkMul = (save: Holder, id: PerkId): number => perkValue(id, save.growth.perks[id]);
export const incomeMul = (save: Holder): number => perkMul(save, 'income');
export const costMul = (save: Holder): number => perkMul(save, 'cost');

export function xpToNext(level: number): number { return XP.first + XP.step * (Math.max(1, level) - 1); }
export const gemsForLevel = (level: number): number => GEMS.perLevel + (level % GEMS.every === 0 ? GEMS.bonus : 0);

/** the XP one finished throw is worth, before the XP perk */
export function throwXp(r: Pick<ThrowResult, 'distanceM' | 'haul' | 'caught' | 'quality'>): number {
  return XP.perThrow + r.distanceM * XP.perMetre + r.haul.length * XP.perPickup + (r.caught ? XP.caught + (r.quality === 'perfect' ? XP.perfect : 0) : 0);
}

export interface XpGain { xp: number; levels: number; gems: number }
/** bank one throw's XP: levels up as often as it fills and pays each level's gems */
export function addThrowXp(save: Holder, r: Pick<ThrowResult, 'distanceM' | 'haul' | 'caught' | 'quality'>): XpGain {
  const g = save.growth, out: XpGain = { xp: Math.round(throwXp(r) * perkMul(save, 'xp')), levels: 0, gems: 0 };
  g.xp += out.xp;
  while (g.level < XP.maxLevel && g.xp >= xpToNext(g.level)) {
    g.xp -= xpToNext(g.level); g.level++;
    out.levels++; out.gems += gemsForLevel(g.level);
  }
  if (g.level >= XP.maxLevel) g.xp = Math.min(g.xp, xpToNext(g.level));
  g.gems += out.gems;
  return out;
}

/** gems for the next step of a perk; null when all steps are bought */
export function perkPrice(save: Holder, id: PerkId): number | null { return PERKS[id].prices[save.growth.perks[id]] ?? null; }
export function buyPerk(save: Holder, id: PerkId): boolean {
  const price = perkPrice(save, id);
  if (price === null || save.growth.gems < price) return false;
  save.growth.gems -= price; save.growth.perks[id]++;
  return true;
}
/** the cheapest perk the gems can pay for (ties: list order) */
export function affordablePerk(save: Holder): PerkId | null {
  let best: PerkId | null = null, bp = Infinity;
  for (const id of PERK_IDS) { const p = perkPrice(save, id); if (p !== null && p <= save.growth.gems && p < bp) { bp = p; best = id; } }
  return best;
}
