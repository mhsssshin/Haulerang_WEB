// World objects (BALANCE §4.1, DATA_SCHEMAS ObjectDef). Nothing living is ever hit (PEGI / PRD §5.6).
import type { ObjectDef, ObjectKind } from './types';

// IMPROVEMENTS E15: apples and pears weigh half what they did (0.010 / 0.014): there are 2–2.5× as many (clusters) and
// the snag reaches farther, so the haul's weight — the Heavy Haul tension — stays where BALANCE §7 tuned it
export const OBJECTS: Readonly<Record<ObjectKind, ObjectDef>> = {
  apple: { kind: 'apple', shape: 'circle', radiusPx: 14, coins: 1, mass: 0.005, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  pear: { kind: 'pear', shape: 'circle', radiusPx: 15, coins: 2, mass: 0.007, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  melon: { kind: 'melon', shape: 'circle', radiusPx: 22, coins: 8, mass: 0.060, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  gem: { kind: 'gem', shape: 'circle', radiusPx: 14, coins: 15, mass: 0.020, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  goldenAcorn: { kind: 'goldenAcorn', shape: 'circle', radiusPx: 16, coins: 40, mass: 0.030, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  whirlFeather: { kind: 'whirlFeather', shape: 'circle', radiusPx: 18, coins: 0, mass: 0, effect: { type: 'spinAdd', amount: 0.15 }, hazard: false, stacksOnBlade: false },
  updraftRing: { kind: 'updraftRing', shape: 'circle', radiusPx: 34, coins: 0, mass: 0, effect: { type: 'sagMul', mul: 0.4, ticks: 90, liftVy: 1200 }, hazard: false, stacksOnBlade: false },
  dandelionCloud: { kind: 'dandelionCloud', shape: 'circle', radiusPx: 30, coins: 0, mass: 0, effect: { type: 'spinAdd', amount: -0.06 }, hazard: true, stacksOnBlade: false },
  kiteString: { kind: 'kiteString', shape: 'circle', radiusPx: 26, coins: 0, mass: 0, effect: { type: 'vxMul', mul: 0.85 }, hazard: true, stacksOnBlade: false },
  gustZone: { kind: 'gustZone', shape: 'band', radiusPx: 60, coins: 0, mass: 0, effect: { type: 'gust', vyImpulse: 1700, decaySec: 2.2 }, hazard: true, stacksOnBlade: false },
  // E5: space loot, only in the band above SPACE.altPx (drawn) — light, so a high flight is not punished for it
  star: { kind: 'star', shape: 'circle', radiusPx: 18, coins: 7, mass: 0.012, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  comet: { kind: 'comet', shape: 'circle', radiusPx: 22, coins: 25, mass: 0.03, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  // IMPROVEMENTS E17 ④: a planet gem — the high tiers' loot (Moon and up, data/altitude PLANET_GEMS), light like the stars
  planetGem: { kind: 'planetGem', shape: 'circle', radiusPx: 20, coins: 30, mass: 0.015, effect: { type: 'haul' }, hazard: false, stacksOnBlade: true },
  // E7: an item capsule — loads the active-item queue (no coins, no mass)
  capsule: { kind: 'capsule', shape: 'circle', radiusPx: 24, coins: 0, mass: 0, effect: { type: 'item' }, hazard: false, stacksOnBlade: false },
  relic: { kind: 'relic', shape: 'circle', radiusPx: 24, coins: 0, mass: 0.15, effect: { type: 'relic' }, hazard: false, stacksOnBlade: true },
};

/** 2026-12-30 feedback: the first treasure. While nothing has been caught yet, the auto-catch throws carry one golden
 *  acorn at x (world px), snagged at any height like a relic; every first throw flies past it (min reach ~240 px) */
export const TREASURE: { readonly kind: 'goldenAcorn'; readonly x: number; readonly aboveHandPx: number; coins: number; codex: boolean } = { kind: 'goldenAcorn', x: 200, aboveHandPx: 28, coins: 40, codex: false };

/** fixed order the spawner rolls kinds in (changing it changes every golden snapshot) */
export const SPAWN_ORDER: readonly ObjectKind[] = ['apple', 'pear', 'melon', 'gem', 'goldenAcorn', 'whirlFeather', 'updraftRing', 'dandelionCloud', 'kiteString', 'gustZone'];
export const HAUL_KINDS: readonly ObjectKind[] = ['apple', 'pear', 'melon', 'gem', 'goldenAcorn', 'star', 'comet', 'planetGem'];
