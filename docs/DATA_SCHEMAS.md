# Data schemas

TypeScript interfaces for all content data under `src/game/data/`. Values shown are the v1.1 starting
values from `docs/BALANCE.md`; the balance bot may retune them — when it does, update both files.
All world units are px / px·s⁻¹ (1 m = 10 px). Durations are in **ticks** (60 per second) unless named `…Sec`.

```ts
// ───────── ids ─────────
export type BiomeId = 1 | 2 | 3 | 4 | 5;
export type ObjectKind =
  | 'springPad' | 'balloon' | 'speedRing' | 'thermal' | 'boltCapsule' | 'mud' | 'stickyCloud'
  | 'anchor';                       // Re-Sling anchor, only when config.features.reSling (PRD O2)
export type UpgradeId = 'slingTension' | 'rubberArmor' | 'slamThruster' | 'aeroGlider' | 'skyBoosters' | 'boltMagnet';
export type SkinId = 'boingBot' | 'astroPlush' | 'turboAcorn';
export type LocaleId = 'en' | 'ko';
export type HintId = 'tapToSlam' | 'holdToGlide' | 'barrierNeed' | 'rocket' | 'reSling';
export type MissionId = string;     // stable, e.g. 'pop5InOneFlight'

// ───────── tuning (global physics) ─────────
export interface Tuning {
  pxPerM: 10;
  gravity: number;                  // 980 px/s²
  groundY: number;                  // world y of ground line (px), y grows downward
  launchAngleDeg: number;           // 42
  gaugePeriodTicks: number;         // 54 (0.9 s round trip)
  perfectWindow: number;            // 0.12 (fraction of gauge centred on 0.5)
  perfectMul: number;               // 1.35
  gaugeMinPower: number;            // 0.55 (power at gauge edge, fraction of full)
  holdTicks: number;                // 9
  slamDiveVy: number;               // 1500 px/s (downward)
  slamRestitutionMul: number;       // 1.45
  restitutionCap: number;           // 0.98
  maxVy: number;                    // 1400 px/s upward after pads
  maxVx: number;                    // 2600 px/s
  stopVx: number;                   // 15 px/s
  stopTicks: number;                // 30
  flightCapTicks: number;           // 7200 (120 s)
  rocketVx: number;                 // +600 px/s
  rocketTicks: number;              // 72
  comboWindowTicks: number;         // 120
  comboBoltStep: number;            // 0.10
  comboBoltMax: number;             // 2.0
  barrierBounceMul: number;         // -0.15
  slowMo: { scale: number; realSec: number };  // 0.25, 0.35
  orbitM: number;                   // 10000
  maxActiveObjects: number;         // 160
}

// ───────── biomes ─────────
export interface Biome {
  id: BiomeId;
  name: string;                     // locale key, e.g. 'biome.scrapyard'
  startM: number;                   // 0, 1500, 3500, 6000, 9000
  endM: number | null;              // null = endless
  rewardMul: number;                // 1.0, 2.0, 3.5, 5.5, 8.0
  gravityMul: number;               // 1.0 (biome 5: 0.6)
  entryBarrier: Barrier | null;     // barrier at startM that leads INTO this biome (null for biome 1)
  palette: { skyTop: string; skyBottom: string; ground: string; accent: string; far: string; near: string };
  spawn: SpawnTable;
}
export interface Barrier {
  index: 1 | 2 | 3 | 4;
  atM: number;                      // equals the biome's startM
  minVx: number;                    // px/s: 420, 580, 740, 920
  completionPct: 20 | 40 | 60 | 80;
}
export interface SpawnTable {
  chunkLengthPx: number;            // 2000
  // expected count per chunk before Sky Boosters; spawner draws Poisson-ish counts from the seeded RNG
  perChunk: Partial<Record<ObjectKind, number>>;
  altitudeBandsPx: Partial<Record<ObjectKind, [minAboveGround: number, maxAboveGround: number]>>;
  noHazardBeforeM?: number;         // 300 for biome 1 (mud/sticky)
}

// ───────── objects ─────────
export interface ObjectDef {
  kind: ObjectKind;
  radiusPx: number;
  effect:
    | { type: 'verticalBoost'; mul: number }                 // springPad 1.5
    | { type: 'popRefillSlam'; slots: number; vxAdd: number } // balloon 1, +120
    | { type: 'vxAdd'; add: number }                         // speedRing +220
    | { type: 'updraft'; accel: number; requiresGlide: true }// thermal -900 px/s² (upward)
    | { type: 'bolts'; amount: number }                      // boltCapsule 10
    | { type: 'vxMul'; mul: number }                         // mud/stickyCloud 0.65
    | { type: 'anchor'; rangePx: number; releaseMul: number; perfectMul: number; maxLatchTicks: number };
  bolts: number;                    // base bolts on interaction: balloon 2, ring 3, pad 1, capsule 10, others 0
  countsForCombo: boolean;
  requiresSlam?: boolean;           // balloon pops only from a slam
}

// ───────── upgrades ─────────
export interface UpgradeDef {
  id: UpgradeId;
  maxLevel: number;
  cost: { base: number; exp: number; geo: number };  // cost(lv) = round(base * (lv+1)^exp * geo^lv), lv = current level
  // value(lv) for each stat this upgrade changes; linear unless 'table' given
  stats: Array<
    | { stat: StatKey; from: number; to: number }                 // linear interpolation 0..maxLevel
    | { stat: StatKey; table: number[] }                         // explicit per level (length maxLevel+1)
  >;
  icon: string;                     // sprite/atlas key or procedural icon id
}
export type StatKey =
  | 'launchSpeed'        // px/s at full gauge: 520 × (1 + 0.12·lv)
  | 'restitution'        // 0.55 → 0.85
  | 'groundKeep'         // vx multiplier on plain ground contact: 0.80 → 0.92
  | 'slamSlots'          // 2 → 6 (integer table)
  | 'slamVxBonus'        // 140 → 260
  | 'glideGravityMul'    // 0.38 → 0.30
  | 'drag'               // 0.020 → 0.012 per second
  | 'boosterDensity'     // 1.0 → 2.2 (×1.15 per level, compounding table)
  | 'magnetRadius'       // 60px × (1 + 0.25·lv)
  | 'boltGainMul';       // 1 + 0.15·lv

// ───────── skins ─────────
export interface SkinDef {
  id: SkinId;
  unlockAtM: number | null;         // null = default; 2500 Astro-Plush; 6000 Turbo-Acorn
  modifiers: Partial<{ gravityMul: number; ringBoostMul: number }>; // astro 0.93; acorn 1.25
  palette: { body: string; accent: string; eye: string };
}

// ───────── missions ─────────
export interface MissionDef {
  id: MissionId;
  textKey: string;                  // locale key with {n}
  scope: 'flight' | 'lifetime';     // within one flight or cumulative
  metric: 'popBalloons' | 'rings' | 'combo' | 'glideM' | 'distanceM' | 'altitudeM' | 'perfectLaunch'
        | 'breakBarrierPerfect' | 'slams' | 'capsules' | 'flightsInRow';
  target: number;
  reward: { bolts: number } | { rockets: number };
  minBestM?: number;                // only offered once the player has reached this distance
}
export interface MissionState { id: MissionId; progress: number; done: boolean; claimed: boolean }

// ───────── economy / ads ─────────
export interface EconomyDef {
  boltsPerM: number;                // 0.1 (× biome rewardMul for the metres flown inside each biome)
  boltsPerAltM: number;             // 0.02 (max altitude)
  pbBonusPerM: number;              // 0.2 (only the metres beyond the previous best)
  firstFlightMin: number;           // 40
  dailyCrate: { costFraction: number; rockets: number };       // 0.6 of cheapest next upgrade, +1 rocket
  superRocket: { launchMul: number; rockets: number; boltPriceFraction: number; boltPriceMin: number }; // 1.35, 1, 0.35, 150
  secondWind: { withinFraction: number; cooldownSec: number; boltPriceFraction: number; boltPriceMin: number }; // 0.15, 300, 0.5, 100
  doublePayout: { minBolts: number; skipFlights: number };     // 100, 2
  midgame: { minSessionSec: number; minFlightsFirstSession: number }; // 180, 3
}

// ───────── locales ─────────
export type LocaleTable = Record<string, string>;            // flat keys: 'hud.next', 'btn.claim1x', …
export interface Locales { en: LocaleTable; ko?: LocaleTable } // en is the fallback and must have every key

// ───────── sim I/O ─────────
export interface TickInput {
  pressed: boolean;                 // a press began this tick
  released: boolean;                // a press ended this tick
  down: boolean;                    // currently held
  rocket: boolean;                  // rocket requested this tick
}
export interface Loadout {
  levels: Record<UpgradeId, number>;
  skin: SkinId;
  rockets: number;
  superRocket: boolean;             // consumes on launch
  continueFrom?: { xPx: number; distanceM: number; vx: number; vy: number }; // SECOND WIND
}
export interface FlightResult {
  seed: number;
  distanceM: number;
  maxAltitudeM: number;
  perBiomeM: Record<BiomeId, number>;
  objects: Record<ObjectKind, number>;
  maxCombo: number;
  perfectLaunch: boolean;
  barriersBroken: number[];         // indices broken this flight
  endReason: 'stopped' | 'barrier' | 'cap';
  barrierFail?: { index: 1|2|3|4; needVx: number; hadVx: number };
  ticks: number;
  rocketsUsed: number;
  glideM: number;
  slams: number;
}
```

## Validation rules (enforced by `npm test`)
- Biome `startM` strictly increasing; `entryBarrier.atM === startM`; barriers 1–4 present once each.
- Every `UpgradeDef.stats` table has length `maxLevel + 1`; linear stats have `from ≠ to`.
- Cost strictly increasing per level for every upgrade.
- Every locale key used in data exists in `en`; `ko` (if enabled) has the same key set.
- Mission ids unique; targets > 0; rewards > 0.
- `JSON.stringify(defaultSave)` ≤ 16 KB.
