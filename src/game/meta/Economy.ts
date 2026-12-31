// Economy (PRD §7, BALANCE §5–6): distance coins with biome multipliers and misty zones, the bank on a catch, the
// dropped haul on a miss, upgrade costs and the dynamic prices. Pure functions over plain data.
import { BIOMES } from '../data/biomes';
import { ECONOMY } from '../data/economy';
import { UPGRADES } from '../data/upgrades';
import { UPGRADE_IDS, type UpgradeId, type WindOfDayIdT } from '../data/ids';
import { WIND_OF_DAY } from '../data/windOfDay';
import { isMistyBiome } from '../sim/ChunkSpawner';
import type { ThrowResult } from '../data/types';

/** Σ_b metres in b × coinPerM × coinMul[b] × (misty ? 0.25 : 1); misty = biome past the next un-retrieved relic */
export function distanceCoins(perBiomeM: ThrowResult['perBiomeM'], relicsRetrieved: number): number {
  let sum = 0;
  for (const b of BIOMES) sum += (perBiomeM[b.id] ?? 0) * ECONOMY.coinPerM * b.coinMul * (isMistyBiome(b.id, relicsRetrieved) ? ECONOMY.mistyMul : 1);
  return sum;
}

/** x1, x2, x3; combo = catches in a row before this one (a miss or a whiffed press resets it) */
export function comboMul(combo: number): number { return ECONOMY.combo[Math.max(0, Math.min(ECONOMY.combo.length - 1, Math.floor(combo)))] ?? 1; }

export interface BankInput {
  r: ThrowResult;
  /** best distance before this throw (PB bonus) */
  bestM: number;
  /** relics retrieved before this throw (the zone was misty while flying it) */
  relicsRetrieved: number;
  combo: number;
  windOfDay: WindOfDayIdT;
  /** no catch ever before this one */
  firstCatchEver: boolean;
  /** permanent coin bonus from relics (Sun Compass); default 1 */
  bonusMul?: number;
}
export interface Bank {
  distance: number; items: number; pb: number; base: number;
  catchMul: number; clutchMul: number; comboMul: number; windMul: number;
  /** coins banked (0 on a miss) */
  bank: number;
  /** what a miss drops: round((distance + items) × comboMul × windMul) — no PB, no catch bonuses (Fetch price base) */
  dropped: number;
}

/** the haul a throw carries right now (grey, locked): round((distance + items) × comboMul × windMul) */
export function haulValue(perBiomeM: ThrowResult['perBiomeM'], itemCoins: number, relicsRetrieved: number, combo: number, windOfDay: WindOfDayIdT, bonusMul = 1): number {
  return Math.round((distanceCoins(perBiomeM, relicsRetrieved) + itemCoins) * ECONOMY.haulMul * comboMul(combo) * (WIND_OF_DAY[windOfDay].mods.coinMul ?? 1) * bonusMul);
}

export function bank(i: BankInput): Bank {
  const { r } = i;
  const distance = distanceCoins(r.perBiomeM, i.relicsRetrieved);
  const items = r.haul.reduce((a, h) => a + h.coins, 0);
  const pb = r.caught ? Math.max(0, r.distanceM - i.bestM) * ECONOMY.pbPerM : 0;
  const base = (distance + items) * ECONOMY.haulMul + pb;
  const cm = r.caught ? ECONOMY.catchMul[r.quality ?? 'good'] : 0;
  const clutch = r.caught && r.clutch ? ECONOMY.clutch.mul : 1;
  const sm = comboMul(i.combo);
  const wm = WIND_OF_DAY[i.windOfDay].mods.coinMul ?? 1, bm = i.bonusMul ?? 1;
  let b = r.caught ? Math.round(base * cm * clutch * sm * wm * bm) : 0;
  if (r.caught && i.firstCatchEver) b = Math.max(b, ECONOMY.firstCatchMin);
  const dropped = r.caught ? 0 : haulValue(r.perBiomeM, items, i.relicsRetrieved, i.combo, i.windOfDay, bm);
  return { distance, items, pb, base, catchMul: cm, clutchMul: clutch, comboMul: sm, windMul: wm, bank: b, dropped };
}

/** cost of lv → lv + 1: round(base × (lv + 1)^exp × geo^lv), gentler growth from lateFrom on; null at max level */
export function upgradeCost(id: UpgradeId, lv: number): number | null {
  const u = UPGRADES[id];
  if (lv >= u.maxLevel) return null;
  const c = u.cost;
  return Math.round(c.base * Math.pow(lv + 1, c.exp) * Math.pow(c.geo, Math.min(lv, c.lateFrom)) * Math.pow(c.lateGeo, Math.max(0, lv - c.lateFrom)));
}

/** the upgrade that has to be bought before `id` opens; null = open (anything already levelled stays open) */
export function lockedBy(levels: Readonly<Record<UpgradeId, number>>, id: UpgradeId): UpgradeId | null {
  const req = UPGRADES[id].requires;
  return req && levels[id] === 0 && levels[req] === 0 ? req : null;
}

/** a shop price after the cost perk (`costMul` ≤ 1, meta/Progression) */
export function discounted(base: number, costMul = 1): number { return Math.max(1, Math.round(base * costMul)); }

/** what the next level costs this player: the table cost, except the one-time starter price (BALANCE §6b), × the cost perk */
export function upgradePrice(levels: Readonly<Record<UpgradeId, number>>, id: UpgradeId, costMul = 1): number | null {
  const base = id === ECONOMY.starter.id && UPGRADE_IDS.every((u) => levels[u] === 0) ? ECONOMY.starter.price : upgradeCost(id, levels[id]);
  return base === null ? null : discounted(base, costMul);
}

/** coins a miss adds so the first upgrade is always within reach; 0 once any upgrade is bought */
export function starterGrant(save: { coins: number; upgrades: Readonly<Record<UpgradeId, number>> }): number {
  if (!UPGRADE_IDS.every((u) => save.upgrades[u] === 0)) return 0;
  return Math.max(0, ECONOMY.starter.price - save.coins);
}

/** the cheapest next upgrade over all tracks (null when everything is maxed) */
export function cheapestNext(levels: Readonly<Record<UpgradeId, number>>): number | null {
  let best: number | null = null;
  for (const id of UPGRADE_IDS) { const c = upgradeCost(id, levels[id]); if (c !== null && (best === null || c < best)) best = c; }
  return best;
}

/** upgrades affordable now, cheapest first */
export function affordable(levels: Readonly<Record<UpgradeId, number>>, coins: number, costMul = 1): UpgradeId[] {
  return UPGRADE_IDS
    .filter((id) => lockedBy(levels, id) === null)
    .map((id) => [id, upgradePrice(levels, id, costMul)] as const)
    .filter((x): x is readonly [UpgradeId, number] => x[1] !== null && x[1] <= coins)
    .sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}

/** BALANCE §5 dynamic prices (all upgrades maxed → the floor) */
export function tailwindPrice(levels: Readonly<Record<UpgradeId, number>>, costMul = 1): number {
  return discounted(Math.max(ECONOMY.tailwind.priceMin, Math.round(ECONOMY.tailwind.priceFraction * (cheapestNext(levels) ?? 0))), costMul);
}
/** Fetch by rewarded ad pays the dropped haul × recoverFraction (BALANCE §5: 1.5 — Pip brings back a little extra) */
export function fetchAdReward(dropped: number): number { return Math.round(ECONOMY.fetch.recoverFraction * dropped); }
export function fetchPrice(dropped: number): number { return Math.max(ECONOMY.fetch.priceMin, Math.round(ECONOMY.fetch.priceFraction * dropped)); }
export function basketCoins(levels: Readonly<Record<UpgradeId, number>>, loginStreak: number): number {
  const b = ECONOMY.basket;
  return Math.round(b.fraction * (cheapestNext(levels) ?? 0) * (1 + b.perStreakDay * Math.min(Math.max(0, loginStreak), b.maxStreakDays)));
}
