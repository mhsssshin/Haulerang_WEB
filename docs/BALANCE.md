# Balance — Haulerang

Single source of truth for every number. Design intent lives in `docs/PRD_v2.md`; types in `docs/DATA_SCHEMAS.md`.
Values below are **v2.0 starting values**. The flight model was sanity-checked on 2026-12-12 with a throwaway
prototype (not in this repo; reference results in §4.4), but the economy is untested until the balance bot
exists (T17). When the bot changes a value, update this file and `src/game/data/*` in the same commit and
paste the before/after report lines in the commit body.

## 1. Units & global
| Constant | Value | Note |
|---|---|---|
| `PX_PER_M` | 10 | 1 m = 10 px |
| `FIXED_DT` | 1/60 s | 60 ticks/s |
| `MAX_FRAME_DT` | 0.05 s | accumulator cap |
| `HOLD_TICKS` | 9 | tap vs hold on READY |
| Coordinate system | y up, ground y = 0 | |
| `HAND` | (0, 120) px | thrower's catch point |
| `throwCapTicks` | 5,400 (90 s) | reaching it = MISSED('cap'); bot asserts never reached |
| `maxVx` | 2,550 px/s (T17; was 3,000) | caps the launch too: max-level throws stay ≤ 45 s |
| `maxActiveObjects` | 120 | pooled |
| `chunkLengthPx` | 1,000 (100 m) | spawner unit |

## 2. Throw (wind-up)
| Param | Value |
|---|---|
| `windPeriodTicks` | 72 (triangle wave, 0 → 1 in 36 ticks → 0) |
| PERFECT band | `p ≥ 0.92` → speed × 1.15 |
| Initial spin | `s0 = 0.90 + 0.10·p` |
| Speed | `v0 = armSpeed × (0.45 + 0.55·p) × perfect × (1 + min(0.03·streak, 0.15)) × model.armMul × tailwind(1.25) × windOfDay.v0Mul` |
| Tap (released before `HOLD_TICKS`) | treated as `p` at release (weak throw, allowed) |

## 3. Upgrade stat tables (value per level, index = level)
| Stat | Upgrade | Table |
|---|---|---|
| `armSpeed` px/s | arm (max 16) | 300, 380, 470, 560, 650, 790, 950, 1160, 1420, 1590, 1930, 2180, 2340, 2420, 2480, 2520, 2550 |
| `turnPull` px/s² | arm | 150, 145, 140, 135, 130, 125, 120, 115, 110, 107, 104, then 102 |
| `spinDecay` /s | twist (max 14) | 0.040, 0.032, 0.025, 0.019, 0.0145, 0.011, 0.0085, 0.0066, 0.0052, 0.0042, 0.0035, 0.0033, 0.0031, 0.0029, 0.0028 |
| `H` (hover) | aerofoil (max 12) | linear 1.10 → 1.70 |
| `cdx` (horizontal drag /s) | aerofoil | linear 0.040 → 0.018 |
| `goodTicks` | grip (max 12) | 6, 7, 7, 8, 8, 9, 9, 9, 10, 10, 11, 11, 12 |
| `perfectTicks` | grip | 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5 |
| `reachPx` | grip | 90, 96, 102, 109, 115, 121, 127, 134, 140, 143, 146, 149, 152 |
| `pickupRadiusPx` | snag (max 10) | 42, 51, 60, 68, 76, 84, 91, 98, 104, 109, 114 (E15; was 28 … 82) |
| `massMul` | counterweight (max 12) | 1.00, 0.92, 0.85, 0.78, 0.71, 0.64, 0.57, 0.51, 0.45, 0.41, 0.37, 0.34, 0.31 |

### 3.1 Boomerangs (bought in the boomerang shop, data/models.ts)
| Boomerang | Coins | Effect | Data |
|---|---|---|---|
| Woodie | 0 | none, the baseline | — |
| Featherlight | 250 | flies 10 % farther (8–13 % by Arm level), loot × 0.85 mass | `massMul 0.85, turnMul 0.875` |
| Tri-Wing | 900 | bends twice: at the first turn it hooks up and dashes out again | `kinkV0 0.42, decayMul 0.90, armMul 0.95` (`kinkLiftVy` 900, needs spin ≥ 0.3) |
| Froggy | 1,800 | a new press on the way out hops, 3 × per throw | `hops 3` (`hopVy` 1,100, `hopV0` 0.06 of v0) |
| Magno | 3,200 | pulls loot in: pickup radius × 2.2 (E2: was 2) | `pickupMul 2.2` |
| Shelly | 5,000 | hazards and downdrafts do nothing | `shield` |
| Bouncy | 7,500 | bounces off the ground, 3 × per throw | `bounces 3` (`bounceVy` 1,500) |
| Clover | 11,000 | 1 item in 5 is lucky and pays × 5 | `luckyMul 5` (`luckyOneIn` 5, a pure function of seed and item id) |
| Goldie | 16,000 | apples, pears and melons pay × 3 | `fruitMul 3` |
| Snowflake | 24,000 | + 3 % of v0 per item on the way out, up to 12 items | `snowV0 0.03` (`snowMax` 12) |
| Twins | 35,000 | a second blade weaves ± 130 px and collects too (never snags hazards) | `twinPx 130` (`twinRate` 0.11 rad/tick) |
| Pidge | 50,000 | steers itself to the glove height on the way home | `homing 0.16` of the gap per tick |
| Windrider | 75,000 | rides every updraft 30 % higher (E2: `windRideLiftMul` 6 × 0.05) and adds 5 % of v0, up to 6 × | `windRide 0.05` (`windRideMax` 6) |
| Comet | 110,000 | one press on the way out fires a rocket: + 35 % of v0 | `rocketV0 0.35` |
| Phantom | 160,000 | a missed return loops round once for a second chance | `loopBack` (`loopPx` 420, `loopSpin` 0.5) |

### 3.2 Relic powers (permanent once the relic is home, `RelicDef.bonus`)
Grandma's Kite sag × 0.9 · Golden Weathervane throw speed × 1.03 · Lighthouse Bell catch reach × 1.1 · Sun Compass coins × 1.15 ·
Star Lantern spin burn × 0.87 (lasts 15 % longer).

## 4. Flight model constants (PRD §5)
| Constant | Value | Effect |
|---|---|---|
| `stretchTurnMul` | 0.35 | pull while stretching |
| `stretchDecayMul` | 3.0 | spin burn while stretching |
| `stallSpin` | 0.12 | OUT **or RETURN** with s ≤ this → STALL (T17: a spinless return used to hang until the cap) |
| `stallFallVy` | −300 px/s | |
| `stallDragMul` | 3.0 | |
| `arcK` | 0.18 | arc height = 0.18 × maxX … |
| `arcCapPx` | 900 | … capped |
| `returnArcMul` | 1.0 | E20: the way back follows the climb's arc, `arcK × x` (capped), so it mirrors the way out |
| `returnMinFallVy` | 240 px/s | E20: far out the fall home is at most 45° (\|vx\|), and at least this much at the turn |
| `returnSettlePx` | 2,000 | E20: inside this distance the fall limit opens up (to `maxVy` at the hand), so a gust never costs the catch |
| `returnPullMul` | 2.0 (T17) | RETURN pull = turnPull × s × 2.0, **no mass divisor**: the way home is quicker (late throws 25–45 s) and a heavy haul costs height (sag), not 90 s of drifting |
| OUT pull | turnPull × s / √m × (stretch 0.35) | T17: √m (was m) — a heavy haul still flies a little further, not twice as far |
| `sagK` | 180 px (T17; 400 → 220 → 180) | sag = sagK × max(0, m/(H·s) − 1) |
| `outSagMul` | 0.3 | sag applied on the way out |
| `kTrack` | 4.0 /s | vertical tracking gain |
| `maxVy` | 900 px/s | clamp |
| `passMarginPx` | 120 | beyond the hand → MISSED('passed') |
| `passTicks` | 3 | late-catch tolerance |
| `returnRate` | 2 | flight steps per tick in RETURN: same path, half the time (5c) |
| `whiffLockTicks` | 15 | |
| `catchCam` | render 0.6× when ticksToHand ≤ 24 | render only |
| Assist | first 3 throws auto-catch at ticksToHand ≤ 2; first 15 throws goodTicks × 2 (T17; was 10) | |
| Assist setting | goodTicks × 1.5, no PERFECT | |

### 4.1 Objects
| Kind | Coins | Mass | Effect | First appears |
|---|---|---|---|---|
| apple | 1 | 0.005 (E15; was 0.010) | — | biome 1 |
| pear | 2 | 0.007 (E15; was 0.014) | — | biome 1 |
| melon | 8 | 0.060 | — | biome 2 |
| gem | 15 | 0.020 | — | biome 3 |
| goldenAcorn | 40 | 0.030 | rare (≤ 1 per 2 chunks) | biome 5 |
| whirlFeather | 0 | 0 | spin +0.15 (cap 1.0) | biome 1 |
| updraftRing | 0 | 0 | sag × 0.4 for 90 ticks; on the way out also a lift of 1,200 px/s (scaled like a gust) | biome 4 (rare from 2) |
| dandelionCloud | 0 | 0 | spin −0.06 | ≥ 40 m |
| kiteString | 0 | 0 | vx × 0.85 | biome 4 |
| gustZone | 0 | 0 | updraft only since E2 (the half that blew down is no longer spawned): vertical impulse +1,700 px/s × (1 + 1.2 × min(1, x / 2,500 px)), cap 4,500; dies out in 2.2 s (5 time constants), 3 × faster in RETURN. E22: a rising gust is a bonus, not a hazard: it holds sag × 0.4 for 90 ticks like a ring and lifts on the way out only; on the way home any remaining lift fades out inside 600 px of the hand (`gustReturnCushionPx`), though it still pushes up to hand height. 19/19, hash `65c497931751fed3` | biome 2 |
| relic | 0 | 0.15 (T17; was 0.25) | unlock on catch | one per biome |
Mass is multiplied by `massMul × model.massMul` when picked up. `m = 1 + Σ effective mass`.

**First treasure (1-C, `TREASURE` in data/objects.ts):** while a save has no catch, throws 1–3 (the auto-catch throws)
carry one golden acorn at x = 200 px, snagged at any height. 40 coins, mass 0 (the flight is unchanged), no first-time
codex bonus, never in the Daily Run. 19/19, hash `065cd94b7d0f9406`.
Relics (T08): only the **next** relic stands in the world (relic b + 1 appears once relic b is retrieved); it is a band, so
passing its x snags it at any height. Misty = every biome past the next un-retrieved relic's biome.
Sea wind: ±40 px/s² per seeded 50 m band (Lighthouse Cliffs only). Updraft columns: one seeded column per 100 m Canyon
chunk, ±40 px wide, holding the updraft sag × 0.4 (90 ticks) like a ring, with the same lift on the way out.
Gust strength (owner request 2026-12-18; was ±180 px/s over 0.5 s = 18 px of height): a gust now moves the boomerang
≥ 150 px up or ≥ 120 px down from cruising height, more far out because the camera zooms out. Kept fair by two rules: a
downdraft fades to nothing between 120 and 40 px above the ground, and what is left of a gust at the hand is < 25 px
(`tests/spawner.test.ts`). Bots after the change: 19/19 targets (skilled 100 % at 60.5 min, floor 60; was 62.1).

### 4.2 Spawn densities (expected per 100 m chunk, before Snag)
| Biome | apple | pear | melon | gem | acorn | feather | updraft | dandelion | kite | gust |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 Orchard | 6 | 2 | — | — | — | 0.5 | — | 0.5 (≥40 m) | — | — |
| 2 Meadows | 5 | 3 | 1 | — | — | 0.6 | 0.2 | 0.8 | — | 1 |
| 3 Cliffs | 4 | 3 | 1.2 | 0.8 | — | 0.6 | 0.3 | 1 | — | 1 |
| 4 Canyon | 3 | 3 | 1.4 | 1 | — | 0.7 | 1 | 1 | 0.6 | 0.5 |
| 5 Cloud Isles | 2 | 3 | 1.5 | 1.2 | 0.5 | 0.8 | 1 | 1.2 | 0.6 | 0.8 |
| Jet Stream | 2 | 3 | 1.5 | 1.5 | 0.5 | 0.8 | 1 | 1.5 | 0.8 | 1 |
Objects are placed at heights inside the band `[HAND.y − 60, HAND.y + arc]` of a typical throw for that distance (spawner uses the chunk's x to estimate arc), so both the outbound and return path cross some of them. Misty zone (biome b+1 before relic b): no coin objects, hazards only. Nothing spawns within 15 m of the thrower
(`SPAWN_MIN_X_PX` 150, it would be snagged on release). Each kind draws one roll per chunk even when its density is 0,
so a table change in one kind does not shift the others (golden snapshots in `tests/fixtures/chunkGolden.ts`).
Object radii (px): apple 14, pear 15, melon 22, gem 14, acorn 16, feather 18, updraft 34, dandelion 30, kite 26,
gust zone = vertical band ±60, relic 24.

### 4.3 Biomes
| # | startM | endM | relicAtM | coinMul | sagMul | wind |
|---|---|---|---|---|---|---|
| 1 | 0 | 100 | 95 | 0.56 | 1.0 | none |
| 2 | 100 | 300 | 290 | 3.9 | 1.0 | gusts |
| 3 | 300 | 700 | 680 | 4.2 | 1.0 | sea wind ax ±40 px/s² in seeded 50 m bands |
| 4 | 700 | 1400 | 1380 | 7.5 | 0.85 | updraft columns |
| 5 | 1400 | 2500 | 2450 | 6.6 | 0.6 | gusts |
| ∞ | 2500 | — | — | 6.6 | 0.6 | gusts |

T17 retune: coinMul and sagMul above replace the v2.0 values (1.0 / 1.8 / 3.0 / 5.0 / 8.0 / 8.0 and sagMul 0.7 for 5–6); coinMul never
drops with distance, so a further biome always pays at least as much per metre. (Superseded for biomes 5–6 by §5b.)

### 4.6 Route obstacles: bird and branch (player feedback 2026-12-30, part 1-B, `data/obstacles.ts`)
Their own hash of (throw seed, chunk), so the object stream is untouched. At most one per 100 m chunk, chance 0.30, none
before 60 m, in the first 5 lifetime throws, within 15 m of a wall or an updraft column. **Way out only.**

| kind | where | hit | 
|---|---|---|
| branch | glide line − 30 px ± 40, half-height 90 px | vx × 0.90 |
| bird | glide line − 30 px, swings ± 220 px (90-tick period), half-height 75 px | vx × 0.95, spin − 0.03 (never below stall + 0.10) |

Holding (stretch) slips past either (the price is the stretch's own spin burn); a shield, Midas or the rocket blocks it;
height alone (hop, lift, sag) can clear it. No reward or coin change. Tuning: chance 0.40 / 0.85 / 0.92 / 0.04 gave
18/19 (`next-goal gap p95` 5 > 4); the values above give 19/19, report hash `15781c92a3c9ce3e`.

### 4.5 Distance markers (IMPROVEMENTS B1, 2026-12-26, `data/milestones.ts`)
Relic 1 (95 m) → relic 2 (290 m) took ~17 min with no goal in between. Three one-time markers cut it into ~2–3-min steps:

| Marker | 150 m | 200 m | 250 m |
|---|---|---|---|
| Coins (once, first caught throw past it) | 60 | 90 | 120 |

Paid by `applyThrowProgress` when `bestM` crosses the marker on a caught throw (no save field). While one lies before the next
relic it replaces the relic line on the READY card and the summary goal. ≈ one meadow throw each: relic 2 moved 23.6 → 23.0 min.

### 4.4 Prototype reference (2026-12-12, light haul, no stretch, PERFECT-free p = 1, H = 1.0)
Arm speed paired with a plausible Twist level; results are *distance m / round-trip s / arrival offset from hand px*:

| v0 px/s | turnPull | spinDecay | result |
|---|---|---|---|
| 300 | 150 | 0.040 | caught · 29 m · 4.1 s · −65 |
| 450 | 140 | 0.030 | caught · 68 m · 6.6 s · −80 |
| 900 | 120 | 0.016 | miss (sag) · 291 m · 14.8 s · −97 |
| 1200 | 110 | 0.011 | caught · 524 m · 20.9 s · −87 |
| 1900 | 95 | 0.0055 | caught · 1,283 m · 35.1 s · −54 |
| 2400 | 90 | 0.0040 | caught · 1,945 m · 44.5 s · −40 |

Load at v0 = 450: H 1.0 → misses from +0.03 mass; H 1.25 → catchable up to +0.15, drop at +0.20.
Stretch at v0 = 450, H 1.0: +30 ticks → 83 m but sag miss; +60 ticks → ground drop.
**Conclusion used for the starting values:** base `H` raised to 1.10 so an unloaded, unstretched throw is
safely catchable at every Arm level when Twist keeps pace; risk then comes only from haul and stretch, as
designed. The bot must confirm (§7 targets "safe throw").

## 5. Economy
```
distanceCoins = Σ_b metresInside(b, maxX) × coinPerM(0.4) × coinMul[b] × (misty ? 0.25 : 1)
itemCoins     = Σ haul coins
pbBonus       = max(0, distanceM − bestM) × 0.2           // only when caught
base          = (distanceCoins + itemCoins) × haulMul(0.40) + pbBonus          // 5c
bank          = round(base × catchMul × clutchMul × comboMul × windOfDay.coinMul × relic coin bonus)
catchMul      = PERFECT 1.17 | GOOD 1.0     clutchMul = s < 0.25 ? 1.25 : 1      // T17: PERFECT was 1.5; E2: 1.2 → 1.17
comboMul      = [1, 2, 3][min(combo, 2)]     // catches in a row before this one; 0 after a miss (the B2 save too) or a whiffed press (5c)
first catch ever = max(bank, 10)   (A1: throw → upgrade → farther fits the first minute; was 40 for a 36-coin Arm Lv1, §6b)
miss          → bank 0, streak 0, combo 0, run ends
droppedHaul   = round((distanceCoins + itemCoins) × haulMul × comboMul × windOfDay.coinMul)   // T11: no PB, no catch bonuses;
                the grey HUD value during flight; Fetch price base
```
Distance-only reference (no items, GOOD, combo 0, all relics retrieved; before haulMul .41):

| Distance m | 30 | 60 | 100 | 200 | 300 | 500 | 700 | 1,000 | 1,400 | 2,000 | 2,500 | 3,000 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Coins | 7 | 13 | 22 | 178 | 334 | 670 | 1,006 | 1,906 | 3,106 | 4,690 | 6,010 | 7,330 |

Fetch by rewarded ad pays `round(recoverFraction × droppedHaul)`, `recoverFraction` 2.0 (T17; the knob existed at 1.0 but
the game paid the bare haul): "Pip brings it back with interest". Fetch for coins still pays the haul itself.

Dynamic prices: Tailwind `max(120, round(0.35 × cheapestNext))` · Fetch (coins) `max(80, round(0.6 × droppedHaul))` ·
Daily basket `round(0.6 × cheapestNext × (1 + 0.1 × min(loginStreak, 6)))`, plus a trail on strip days 3 (Petals) and 7 (Sparkle)
when not owned (C2, `data/dailyStrip.ts`) · Wind-of-the-day goal `max(20, round(0.5 × cheapestNext))` once a day (C3) · Orders reward `round(0.4 × cheapestNext)` or a trail.

Offline orchard harvest (C5, `data/economy.ts` `OFFLINE`): away < 30 min → 0; otherwise
`max(1, round(B × min(away, 12 h) / 12 h))` with `B = round(0.6 × cheapestNext)` (a Daily Basket without the streak
bonus). Unclaimed coins stop at `B`. A clock that moved back, a first visit and a maxed account earn 0. Free, no ad.
The bots have no time away, so it is outside §7.

## 5b. Growth: XP → level → gems → permanent multipliers (player feedback 2026-12-30, UPU benchmark 3, `data/progression.ts`)
```
XP per throw   = round((5 + 0.1 × distanceM + 0.5 × items aboard + 10 if caught + 5 if PERFECT) × xpMul)
XP to L + 1    = 40 + 250 × (L − 1)          // max level 999
gems per level = 1, + 2 on every 5th level
```
| Perk | per step | steps | gem price of step n (from 1) | total | at max |
|---|---|---|---|---|---|
| Coins (`income`) | +10 % | 10 | 14 + 4 × (n − 1) | 320 | ×2.00 |
| XP (`xp`) | +10 % | 10 | 14 + 4 × (n − 1) | 320 | ×2.00 |
| Cost (`cost`) | −5 % | 8 | 14 + 4 × (n − 1) | 224 | ×0.60 |

The coin multiplier applies to throw pay (bank and dropped haul) and the offline orchard; fixed rewards (quests, markers,
session milestones, basket) are not multiplied. The cost multiplier applies to upgrades, Tailwind, models and items
(not the swap slot). Old saves start at level 1 with no retroactive XP.

**Compensation:** the perks add income, so Cloud Isles and Jet Stream `coinMul` went 8.5 → **6.6**. They now pay less per
metre than the Canyon (7.5), which replaces the T17 rule that coinMul never drops with distance. No target window moved.

**Measured** (`npm run balance`, 50 seeds): 19/19, hash `a6923a1ae84afd02`; relic minutes `reasonable`
6.1 / 18.5 / 36.5 / 70.9 / 90.2, `noAds` 6.1 / 19.2 / 36.8 / 72.0 / 90.3, `ads` 6.0 / 17.5 / 34.4 / 65.9 / 80.2,
`casual` 9.8 / 65.0 / 116.5 / 198.9 / 281.7, `skilled` 4.2 / 14.8 / 27.5 / 48.2 / 69.2; all maxed 302.7; catch rate
0.65 / 0.80 / 0.99 (casual / reasonable / skilled). The bots buy the cheapest affordable perk first; the first one
comes around throw 11. **Thin margins:** relic 1 6.1 (floor 6), relic 2 18.5 (floor 18), relic 5 90.2 (floor 90),
casual catch 0.65 (top 0.65).

## 5c. Double-speed way home and the catch combo (player feedback 2026-12-30, part 1-A; 2026-12-31) — 19/19, report hash `52391736fa954521`

- **Way home ×2.** `returnRate` 2: in RETURN a tick runs two flight steps, so the path, sag, spin burn and pickup are the
  same and only the time halves (empty air, Lv0 103 → 52 ticks; arm/twist 6 383 → 192; arm 12 / twist 10 966 → 484).
  `returnPullMul`, `returnMinFallVy` and the damping constants are unchanged. `ticksToHand`, `goodTicks`, `perfectTicks`,
  `passTicks` and the whiff lock stay in played ticks, so the reaction window in milliseconds is what it was.
  `passMarginPx` 60 → 120 (the same late window at double speed), `catchCamTicks` 24 → 12 (the same share of the path).
- **Catch combo** replaces `streakMul` (+8 % a catch, cap ×2), it does not stack on it: ×1, ×2, ×3 by catches in a row;
  reset by a miss (the B2 free save keeps the streak and its speed bonus, not the combo) and by a whiffed press, even
  when that throw is caught afterwards. The chain event adds one step.
- **Economy.** Combo + faster return made progress about twice as fast (relic 1 at 3.3 min, skilled 100 % at 35 min).
  `haulMul` 0.40 on distance + pocket coins, Orchard `coinMul` 0.65 → 0.56 (Meadows stays 3.9).
- **One target changed:** throw duration p50 at the start 4–7 s → **3.5–7 s**. It measured 4.85 s before and 3.92 s
  now; the drop is the requested double-speed way home itself, which no economy number moves.
- Measured (`reasonable`): relics 6.5 / 19.6 / 38.3 / 74.9 / 92.2 min, all maxed 306, catch 0.80, next-goal gap p95 4;
  casual catch 0.648, relic 1 12.5 min; skilled 100 % 68.7 min; ads 12.8 % sooner. **Thin margins:** casual catch
  (top 0.65), next-goal gap (top 4), relic 5 (floor 90).

## 6. Upgrade costs
`cost(lv) = round(base × (lv + 1)^exp × geo^min(lv, lateFrom) × lateGeo^max(0, lv − lateFrom))`, lv = current level (cost of lv → lv+1).

| Upgrade | Max | base | exp | geo | lateFrom / lateGeo | Lv0→1 | last level | total |
|---|---|---|---|---|---|---|---|---|
| arm | 16 | 36 | 1.10 | 1.70 | 8 / 1.18 | 36 | 168,888 | 695,259 |
| twist | 14 | 42 | 1.12 | 1.70 | 8 / 1.20 | 42 | 140,091 | 506,756 |
| aerofoil | 12 | 54 | 1.15 | 1.70 | 7 / 1.20 | 54 | 80,042 | 266,176 |
| grip | 12 | 48 | 1.10 | 1.70 | 8 / 1.25 | 48 | 100,615 | 302,261 |
| snag | 10 | 60 | 1.15 | 1.70 | 5 / 1.25 | 60 | 29,379 | 86,957 |
| counterweight | 12 | 66 | 1.18 | 1.70 | 7 / 1.20 | 66 | 105,401 | 348,588 |
| **All** | | | | | | | | **2,205,997** |

Earlier curve (max 12/10/8/8/6/8, total 696,074), kept for the record: T17 retune, pass 1 (bot evidence, `npm run balance`, 50 seeds): `exp` +0.5 and `geo` 1.17 → 1.22 on every upgrade; with the v1
curve the `reasonable` bot maxed everything at 65 min and reached relic 2–4 at 27 / 42 / 58 min. `sagK` 400 → 220: at 400 the haul
made 35–40 % of all throws "too heavy" even for the skilled bot (catch rate 0.58, median run 2 throws). Result 11/19.

T17 retune, pass 2 (the four design questions of pass 1, decided with the defaults below; 19/19): relic 5 needed ~87 % of the
whole upgrade spend, so 100 % and "all maxed" came together. Arm levels 7–11 now carry the distance (relic 5 is in reach at
Arm 10, about half of the spend), and the cost curve is flat early and steep late (`exp` −0.8, `geo` 1.70, `base` × 1.2): the
first levels cost what they did, the last two levels of each upgrade are the long post-100 % goal (relic 5 at 49 % of the
spend, all maxed 43 min later).

Knobs, in the order the bot should try them: `geo` (1.5 – 1.8, with `exp` ≈ 1.1) for overall length; `coinMul` of biomes 4–5
for the mid/late game; `streakMul` cap (2.5 – 3.5) if skilled players trivialise; `sagK` and base `H` for
how punishing haul is; `goodTicks` table for catch difficulty.

## 6b. Entry price, lock chain and gear look (player feedback 2026-12-30, UPU benchmark 1)
- **Starter price.** While no upgrade is bought, Arm Lv1 costs **5** (table: 36), `ECONOMY.starter`. A run that ends in a
  miss tops the wallet up to 5 (`starterGrant`), so a first throw that drops still pays for the first upgrade. The
  top-up stops once any upgrade is owned. `firstCatchMin` went **40 → 10**: it was 40 only to cover the 36-coin Arm Lv1,
  and the 31 coins the price lost come off the floor, so early coins stay where they were.
- **Lock chain** (`UpgradeDef.requires`): arm → twist → grip → aerofoil → snag → counterweight, one level each. It is the
  order of the Lv1 prices (36 / 42 / 48 / 54 / 60 / 66), so a cheapest-first player never meets a lock. A card already
  levelled in an older save stays open. Prices from Lv2 on are unchanged; `cheapestNext` (dynamic prices) is unchanged.
- **Gear look** (`data/gear.ts`, render only): a part per upgrade at Lv1, bigger at Lv4 and Lv8; the blade evolves at
  total levels 1 / 6 / 14 / 28 / 48 (glow, ribbon trail, rainbow aura, sparks).
- **Measured** (`npm run balance`, 50 seeds): 18/19, hash `6adeba403e573737`; reasonable relics 6.1 / 18.5 / 37.8 / 71.0 /
  90.8 min, all maxed 295, casual catch 0.65 (the one FAIL, as before: `d5eb48da5babafb8` was also 18/19 with 6.1 / 18.5 /
  37.1 / 69.2 / 90.1). With the floor left at 40 relic 2 came in at 17.7 min (floor 18). Over 150 seeds relic 1 reads
  5.8–5.9 (6.0 before this change): the margin under it is thin.

## 7. Targets (`reasonable` profile, no ads, unless stated)
| Metric | Target |
|---|---|
| Throw 1 | ≥ 20 m, caught (assist), bank ≥ 10 (first upgrade, 5 coins, affordable; §6b) |
| "Safe throw" | for every Arm level 0–16 with Twist ≥ round(arm × 10/12) and no haul, a p = 1 unstretched throw is caught with GOOD timing (arrival inside reach) |
| Relic 1 (95 m) | 6–10 min (incl. 6 s READY/summary overhead per throw, 15 s per Workshop visit) |
| Relic 2 (290 m) | 18–28 min |
| Relic 3 (680 m) | 35–55 min |
| Relic 4 (1,380 m) | 60–85 min |
| Relic 5 (2,450 m) = 100 % | 90–130 min |
| All upgrades maxed | 240–360 min (was 140–190; the owner asked for a longer climb on 2026-12-18) |
| Catch rate | 65–85 % of throws (reasonable); 40–65 % casual; ≥ 88 % skilled |
| Median run length | 3–8 throws |
| Throw duration | p50 3.5–7 s at start (was 4–7, 5c) → 25–45 s at 100 %; cap never hit |
| Next-goal gap (an upgrade affordable, a relic, or a PB) | ≤ 4 runs, 95th pct |
| `noAds` vs `ads` (accepts every allowed rewarded) | ads reach 100 % 10–30 % sooner, never > 40 % |
| `casual` | still retrieves relic 1 by minute 15 |
| `skilled` | 100 % no sooner than 60 min |
| Determinism | each profile run twice with the same seeds → identical report hash |

## 7u. Distance goals on the summary (UPU benchmark 2, 2026-12-30, `data/quests.ts`) — 19/19, report hash `44d232f210834e8b`
| Goal (one throw, caught or not) | 200 m | 500 m | 1000 m |
|---|---|---|---|
| Coins, paid once | 350 | 600 | 1200 |

Relic minutes, `reasonable` median: 6.1 / 18.5 / 36.5 / 71 / 90; all maxed 291.4; catch rate casual 0.65, reasonable 0.80, skilled 0.99. **Thin margins:** relic 1 6.1 (floor 6), relic 2 18.5 (floor 18), relic 5 90.0 (floor 90): any further income needs a re-run. The casual catch target, which failed in the §6b run (just above 0.65), passes in this run at the edge of the band.

## 7t. Mid-game run events (IMPROVEMENTS E28, 2026-12-28) — 18/19, report hash `d5eb48da5babafb8`
`data/events.ts` + `meta/Events.ts`, the bots follow the same schedule as the game. Armed on READY when `runsTotal % 3 == 2`,
or once after 150 s of a session with none; at least 2 runs apart; lasts 3 throws; off in the coach and the Daily Run.
Gold rush: 0.5 chance per chunk of 3 golden fruit, coins ×2, mass ×0.5. Wind fever: 0.4 chance of an updraft ring + 2 stars.
Chain: streak multiplier +1 step (cap unchanged); 3/3 caught pays `max(10, min(floor(basket / 2), round(0.15 × cheapestNext)))`.
First tuning (×3, 0.8 chance, 3 stars, 25 %) gave 16/19 (relic 1 5.8 min, relic 5 89.5 min); ×2 / 4 fruit / 20 % gave
17/19 (ads gain 9.8 %). Now, against the run before E28: reasonable relics 6.1/18.5/37.1/69.2/90.1 (was
6.1/18.0/36.6/72.2/91.5), all maxed 296 (306) min, ads gain 14 % (12 %), casual catch 0.651 (0.651, the one FAIL, older
than E28). The margins on relic 1 (6.1, floor 6) and relic 5 (90.1, floor 90) are thin.

## 7s. Session milestones (IMPROVEMENTS B3 + E27, 2026-12-28, `data/economy.ts` `SESSION`)
Visible minutes of one visit 2 / 5 / 8 / 10 / 12, each paid once. One payment = `max(5, min(floor(basket / 2), round(0.15 × cheapestNext)))`,
8 when everything is maxed (was 5 / 10 at 35 %, floor 10, maxed 20), so five payments stay near one upgrade price. The bots
claim none of them, so §7 is unchanged: 18/19, hash `9df106d5f8ceab0a`, casual catch 0.6509 as in 7r, left as is.

## 7r. Sky lane and item carry-over (IMPROVEMENTS E25, 2026-12-27) — 18/19, report hash `246c8a59a04d4dab`
Sky lane (`data/space` SKY): 0.55 chance of one formation per clear chunk, 90–170 px above the fruit band's top (6 pears,
5 star coins or 4 gems; 25 % a capsule, else 15 % an updraft ring). A probe put a boosted blade 90–220 px over the top
and a plain one at or under it. Carry-over: unused RETURN capsules start the next throw (bots included).
The one miss is **casual catch 0.6509 (target 40–65 %), and it predates E25**: the same 50 casual seeds on `e095b7d`
give 0.6518, so E24 left it over the edge. Not retuned here. Reasonable relics 6.1 / 20 / 36.8 / 73.7 / 93.7 min, catch
0.81; skilled catch 0.99; ads gain 0.14.

## 7p. The mirrored return arc (IMPROVEMENTS E20, 2026-12-27) — 19/19, report hash `507798c5ec78e5be`
The E18 loop (7o) is gone: it dived to the ground and the display lift switched off with it, which read as a sudden
drop. The target on the way home is now hand + `arcPx(x)` − sag, the climb's own line, with the arc's slope fed forward
so the blade does not trail ~90 px over the glove. Far out the fall is limited to 45° (`returnMinFallVy`,
`returnSettlePx`). The display lift fades linearly below hand height again. With no tracking lag above the glove, a
weighed-down blade now arrives at a true hand − sag, so the bots see more `cause.short` ground misses than under E18
(reasonable 34 → 188, skilled 38 → 176). 2,000 seeded throws with a perfect press: 1,972 caught (E18 1,967, before E18
1,985), no ground miss with sag inside reach. Measured: reasonable relics 6.4 / 20.5 / 46.6 / 77.4 / 104.5 min, catch
0.79; casual catch 0.65 (the top of its 40–65 % band); skilled catch 0.97; ads gain 0.13 (was 0.18).

## 7o. The return loop (IMPROVEMENTS E18, 2026-12-27, replaced by 7p) — 19/19, report hash `523a96873eb2abad`
The way home is a big loop instead of a gentle glide: from the turn the target height falls on a quarter ellipse to a
flat bottom at sim y 54 (`returnLoop.dipPx`), then eases back up to hand − sag by the rise point (0.35·maxX from the
hand, 300…1,600 px), so the catch window always opens on the level glide and the catch judge is unchanged. While
looping the blade is held at y ≥ 40 (`floorPx`): a return no longer ends on the ground there (a heavy haul still sags
under the glove at the end). Throws under 40 m keep the old glide, full loop from 120 m. On screen the lift fades on a
square below hand height (`LIFT_LOW_FROM_PX` 48), so the bottom draws ~60–75 px over the ground beside the low fruit
and the bouncers. Measured: reasonable relics 6.4 / 21.4 / 46.3 / 83.2 / 102.2 min (16 seeds), catch 0.78; skilled
100 % 66.3, catch 0.96; ads gain 0.18 (50 seeds: 19/19).

## 7n. Nine altitude tiers (IMPROVEMENTS E17, 2026-12-27) — 19/19, report hash `090e6db1fac1aa69`
The drawn height (`sim/Lift.drawnAlt`, the E1 lift) now climbs through nine named tiers instead of jumping from the
ground into space: ground 0 · above the clouds 450 · stratosphere 900 · satellite orbit 1,500 (= `SPACE.altPx`, the
E5 band) · Moon 2,300 · Mars 3,200 · Jupiter 4,300 · Sun 5,700 · galaxy 7,500 · the E6 black hole from 8,000. They sit
on the reach the lift already gives (E5 probes: arm 3 peaks 1,180–1,520, arm 4 1,540–1,950, arm 6 2,500–2,800, arm 8+
4,200–9,800), so `liftPx` is unchanged: an early updraft tastes the clouds and the stratosphere, upgrades and the E14
rocket climb on. New loot up high: planet gems (30 coins, mass 0.015, 0.35 a chunk from chunk 3, Moon-to-Jupiter
heights, own hash after everything else; codex +50). The best tier is saved (`bestTier`) and shown on READY and the
summary. Measured: reasonable relics 6.4 / 21.5 / 43.6 / 77.7 / 104.5 min, catch 0.77; casual relic 1 11.1, catch
0.64; skilled 100 % 68.7, catch 0.94; ads gain 0.16 (16 seeds read 0.099 — sampling noise; 50 seeds pass).

## 7m. Fruit clusters and a wider snag (IMPROVEMENTS E15, 2026-12-27) — 19/19, report hash `5984b5ead115ffe3`
On top of the scattered fruit, every biome lays ~1.4 lines/arcs a chunk of 5–8 apples or pears (`ClusterSpec`, their
own hash after everything else, none in the mist or the first 30 m): ≥ 2× the fruit of a chunk, swept as one combo.
Snag table 28 … 82 → 42 … 114 px (Lv 0 = 3× an apple). Apples 0.010 → 0.005 and pears 0.014 → 0.007 in mass, so the
haul's weight stays where §7 tuned it (without it: 16/19 — skilled catch 0.87, the next-goal gap and the ads gain
failed). Meadows coinMul 4.2 → 3.9 for the extra fruit coins. Relic 2 then sat at 17.4 min (floor 18) whatever the
coins: it is distance-gated, and the E14 rocket's forward burn decided it (16 seeds: burn 0 → 23.1, 30 → 19.8,
60 → 17.4), so `rocketThrust` 60 → 30 (the kick and the 2.5 s climb stay). Measured: reasonable relics 6.4 / 21.5 /
43.7 / 76.0 / 103.8 min, catch 0.77; casual relic 1 11.1, catch 0.64; skilled 100 % 66.3, catch 0.94; ads gain 0.13.
Active objects in a long throw stay ≤ 120 (clusters.test; e2e E49 46).

## 7l. Stronger items (IMPROVEMENTS E14, 2026-12-27) — 19/19, report hash `af911754b8ccc1c3`
Durations: magnet 150 → 390 ticks (6.5 s), mega 300 → 570 (9.5 s), lift-up 120 → 270 (4.5 s) and now a sustained rise
(gust floor 380 px/s while it runs), slow-mo 1.6 → 2.5 s (render only). Capsules 0.55 → 1.0 a chunk. The rocket keeps
its kick (+30 % of v0, 1,700 up) and burns on for 150 ticks: + 60 px/s² forward on the out leg (30 since E15, §7m) and a rise floor of
450 px/s on either leg (`rocketThrust`, `rocketHoldVy`). Tuning, 16 seeds each: durations + density alone 19/19; a burn
of 700 px/s² → 15/19 at 50 seeds (relic 5 at 81 min, 100 % throws over 45 s); 300 / 120 → relic 5 and skilled under
the floor; the forward push compounds through v², so it stays small and the burn is mostly the climb. Rocket on the
Launch Pad 4,000 → 5,000. Measured: reasonable relics 6.9 / 19.2 / 46.9 / 76.7 / 98.6 min, catch 0.78; casual 11.1,
catch 0.65; skilled 100 % 69.4; ads gain 0.14. Relic 2 sits nearer its floor (19.2 vs 18): free rockets from capsules
and the slot now carry a throw past it a few runs sooner.

## 7k. Launch Pad and Swap (E7 ①⑤, 2026-12-27) — 19/19, report hash `81b2512b8bfcb5a7`
Workshop → Launch Pad: unlock an item with coins (slow-mo 400, lift-up 700, magnet 900, mega 1,800, rocket 4,000;
`ITEM_PRICE`), equip one at a time; it sits at the front of the queue from the first tick of every throw (slot items
queue behind it). Swap (`SWAP_PRICE` 1,500, once) lets the front and the next item trade places in flight. The bots buy
both like the boomerangs (price order, once the price ≤ 1.5 × the next upgrade), fly with the dearest item they own and
never swap. First try at rocket 2,400 / mega 1,200: 19/19 but skilled 100 % at 61.5 min (1.5 min above the floor) and
relic 4 at 65.2 → the two strong items were priced up. Measured: reasonable relics 6.9 / 25.2 / 45.9 / 73.9 / 106.0 min,
catch 0.79; casual relic 1 11.1, catch 0.65; skilled 100 % 68.1.

## 7j. Silhouette codex (E11, 2026-12-27) — 19/19, report hash `ecaf09f1259f5d69`
13 entries: apple 10, pear 10, melon 15, gem 20, golden acorn 25, gold star 25, comet 40 (found when they come home
in a caught haul), relics 50 each (once retrieved), and a locked "?" (the E6 teaser, 0). A first find pays its one-off
bonus into the wallet (not the run bank), the same call in Game.finish and the bots. 385 coins in all, most of it in
the first minutes. Measured: reasonable relics 6.9 / 24.1 / 39.4 / 73.2 / 120.0 min, catch 0.79; casual relic 1 11.1,
catch 0.65; skilled 100 % 68.0.

## 7i. Power slot launch (E13, 2026-12-27) — 19/19, report hash `180fd942574f949a`
The hold-and-release wind-up is replaced in play by a 0.4 s three-reel slot (one tap; reels stop on ticks 8 / 16 / 24 and
the throw leaves on the last). Reels come from the throw seed; six symbols (7, fire, rocket, magnet, star, clover).
v0 = armSpeed × `basePower` 0.92 × line multiplier × streak × model × wind; spin is always full. Lines: no match ×1.0
(the floor, 55.6 %); two alike (41.7 %) ×1.15 + that symbol's item (7 and fire ×1.2, no item); three alike (2.8 %)
×1.2 + two items (fire ×1.3 + slow-mo; 7 7 7 ×1.35 + rocket + mega). Mean multiplier 1.076 ≈ the old reasonable wind-up
(1.079); two alike or better counts as a PERFECT throw. The timing skill moves to items in flight (E7).
First pass at basePower 1.0: 14/19 — reasonable relic 5 at 94 min, skilled 100 % at 55 (every throw a full pull plus
the starting items, and distance grows faster than speed). 0.90: 18/19 (relic 5 130.8). 0.92: 19/19 — reasonable relics
7.1 / 25.4 / 40.2 / 71.4 / 125.2, catch 0.79; casual relic 1 11.7, catch 0.65; skilled 100 % 68.9; ads 19 % sooner.
The bots tap and wait (their old releaseTick is unused). The safe-throw sweep now uses the strongest line (7 7 7, ×1.35),
stricter than the old full pull (×1.15), and still passes for Arm 0–16. The classic wind-up stays in the sim (no `slot`
option) for the physics and determinism tests.

## 7h. Active items (E7, 2026-12-27) — 19/19, report hash `c678c9585f9c98a7`
Item capsules (0.55 per 100 m chunk from 30 m, in the fruit band, their own hash appended after the object stream) load a
FIFO queue of 3; a 4th is lost. The item is a pure function of (throw seed, capsule id): rocket (+30 % of v0 on the way
out, +1,700 px/s up), magnet (pickup radius × 3 for 150 ticks), mega (× 2 for 300 ticks), slow-mo (render 0.3× for 1.6 s,
the sim untouched), lift-up (+2,200 px/s up and the updraft sag relief for 120 ticks). Controls: the item button (the front
slot, bottom left) fires on either leg; Space/a press fires it on the way **out** while the queue holds one (then it is not
Comet's rocket or Froggy's hop); on the way **home** a press is always the catch. The bots fire items whenever their stretch
press lands on a queued item (a fair stand-in for a player who presses on the way out). Measured: reasonable relics
6.3 / 23.4 / 39.1 / 74.7 / 124.1 min, catch 0.79; casual relic 1 14.3, catch 0.65; skilled 100 % 61.2 min (floor 60 —
the tightest margin now). Not in this pass: a starting slot bought in the Workshop (spec ①'s meta half) and Swap (⑤, P2).

## 7g. Space (E5, 2026-12-27) — 19/19, report hash `eb7ff1fef436e9e9`
From 1,500 px of *drawn* height (E1 lift included), gold stars (2.2 per chunk, 7 coins) and comets (≤ 1 per 3 chunks,
25 coins) hang in a band above the sky (their own hash, appended after the object stream; none in misty chunks).
A dev probe of drawn apex heights (p50 / p90) by all-upgrade level: L2 950 / 950, L3 1,180 / 1,520, L4 1,540 / 1,950,
L6 2,500 / 2,800, L8 4,200 / 5,200, L10+ 6,900 / 9,800. So the first taste comes with an updraft around L3–4, space
is routine by mid-game, and the late game flies deep through it. At 10 / 35 coins skilled reached 100 % at 59.8 min
(18/19); 7 / 25 gives 19/19. Measured (reasonable): relics 6.3 / 23.4 / 39.1 / 77.9 / 125.2 min, catch 0.79; casual
relic 1 14.3; skilled 100 % 61.6.
Not met: "space within 3 minutes". A first-session player is at L1–2 (≤ 950 px). Bringing space down to that height
would put the whole mid- and late-game in space and devalue it, so this is left for the owner to decide.

## 7f. Ground bouncers (E10, 2026-12-27) — 19/19, report hash `72ed35c4f7b2d254`
A cloud cushion or a fruit cart in 18 % of the 100 m chunks up to 700 m (Orchard → Cliffs), from its own hash, so the
object stream and the chunk goldens are unchanged. A ground contact within ±80 px of one leaps back up (gust +1,900 px/s),
at most once a throw, then ground hits are misses again (Bouncy's own bounces come after). Rare and capped, so Heavy Haul
still bites. Measured (reasonable): relics 6.3 / 23.4 / 40.6 / 76.8 / 125.7, catch 0.79; casual catch 0.65, relic 1 14.3;
skilled 100 % 61.4. Changes from §7e are within noise.

## 7e. Break walls (E8, 2026-12-27) — 19/19, report hash `5833775a90730774`
Walls at 100 m (fence), 250 m (clouds) and 500 m (glass) on the out leg. At the wall the sim asks how far the blade would
still fly, `vx² / (2·turnAcc)`. At least `minRemM` (12 / 20 / 30 m) smashes the wall. Less, and the blade rebounds
(`vx = −0.3·vx`) and turns home at the wall, with "Need +X% speed!", where X = √(2·a·minRem) / vx − 1. So a wall costs at
most `minRemM` of distance, and only to throws that were about to turn anyway.
The planned speed kick on a smash was dropped. Remaining distance grows with v², so the kick compounds over three walls:
8 % gave relic 4 at 53.9 min, skilled 100 % at 39 min and 16/19; 2 % gave skilled 56.7 min. `WALL_BOOST` stays in data at
0, and the hit-stop, shards and callout are the reward.
Measured (reasonable): relics 6.3 / 23.4 / 40.6 / 76.8 / 125.3 min, all max 336, catch 0.79; casual relic 1 14.3; skilled 100 % 61.4.

## 7d. Status 2026-12-27 (E2: no downdrafts, PERFECT 1.17; report hash `c2e54e6f7b67d5be`) — 19/19
| Target | Measured (`reasonable` unless named) | |
|---|---|---|
| Relic 1 / 2 / 3 / 4 / 5 | 6.3 / 23.5 / 40.8 / 78.5 / 122.9 min | ✅ |
| All upgrades maxed (240–360) | 339 min | ✅ |
| Catch rate reasonable / casual / skilled | 0.79 / 0.65 / 0.97 | ✅ |
| Casual relic 1 (≤ 15) / skilled 100 % (≥ 60) | 14.3 / 61.1 min | ✅ |
| `ads` vs `noAds` to 100 % | 108.6 vs 125.0 min (13 % sooner) | ✅ |

Why: with downdrafts gone, flipping them into updrafts doubled the updrafts and broke two targets (casual catch > 65 %,
skilled 100 % at 57.8 min), so the downdraft half is simply not spawned and updrafts keep their old count. That still
left skilled at 58.3 min (fewer downdraft misses, fewer wasted throws); PERFECT 1.2 → 1.17 hits precise players most and
brings it to 61.1 (1.15 overshot: reasonable relic 5 129.5–130.1). Cloud Isles pay was tried at 8.0 and put back.
The E1 display altitude does not touch the sim (hash unchanged by E1).

## 7c. Status 2026-12-26 (A1 first catch ≥ 40, B1 distance markers; 50 seeds) — 19/19
| Target | Measured (`reasonable` unless named) | |
|---|---|---|
| Throw 1 (bank ≥ 40 = first upgrade affordable) / safe throw | every seed / arm 0–16 | ✅ |
| Relic 1 / 2 / 3 / 4 / 5 | 6.3 / 23.0 / 39.5 / 74.7 / 127.8 min | ✅ |
| All upgrades maxed (240–360) | 344 min | ✅ |
| Casual relic 1 (≤ 15) / skilled 100 % (≥ 60) | 14.4 / 60.9 min | ✅ |
| Markers reached (median, all profiles) | 3 of 3 | — |
| Featherlight (250): affordable / bought by the bot | 7.2 / 16.6 min (skilled 3.2 / 12.6, casual 26.6 / 33.2) | — |

A1 lifted the first catch from 20 to 40: relic 1 unchanged at 6.3 (floor 6.0), casual relic 1 14.7 → 14.4. The bots buy a boomerang
only once it costs ≤ 1.5 × the next upgrade, so they hold Featherlight later than a player who follows the shop's red dot could.

## 7b. Status 2026-12-18 (boomerang shop, relic powers, higher level caps, strong gusts; report hash `9096a7e3ca720097`) — 19/19
| Target | Measured (`reasonable` unless named) | |
|---|---|---|
| Throw 1 / safe throw | every seed / arm 0–16 | ✅ |
| Relic 1 / 2 / 3 / 4 / 5 | 6.3 / 23.8 / 40.2 / 78.0 / 128.7 min | ✅ |
| All upgrades maxed (240–360) | 349 min | ✅ |
| Catch rate reasonable / casual / skilled | 0.78 / 0.65 / 0.96 | ✅ |
| Median run · next-goal gap p95 | 3 throws · 4 runs | ✅ |
| Throw duration p50 at start / at 100 % | 5.3 s / 42.4 s | ✅ |
| Max ticks, all profiles (< 5,400) | 5,151 | ✅ |
| `ads` vs `noAds` to 100 % (10–30 %) | 16 % sooner | ✅ |
| Casual relic 1 (≤ 15) / skilled 100 % (≥ 60) | 14.7 / 60.8 min | ✅ |

Why the numbers moved: relic powers and Featherlight alone brought `skilled` to 100 % in 50.7 min (floor 60). The owner chose more
boomerangs and higher caps over lower pay, so each upgrade got 4 more levels with a gentler cost slope (`lateGeo`), Arm 9 is a smaller
step (1,720 → 1,590) and the old top speed now sits at Arm 12–13. Canyon pays 7.5 instead of 8.5 per metre; the rest is unchanged.
The bots buy each boomerang once it costs ≤ 1.5 × the next upgrade but always fly Featherlight: the skill-based ones are not modelled.
Margins to watch: relic 5 (128.7, ceiling 130), skilled 100 % (60.8, floor 60), casual catch (0.65, ceiling 0.65).

## 7a. T17 status (2026-12-15, `npm run balance`, seeds 1..50, report hash `8300bcfe66810622` twice, 66 s) — 19/19
| Target | Measured (`reasonable` unless named) | |
|---|---|---|
| Throw 1 / safe throw | every seed / arm 0–12 | ✅ |
| Relic 1 / 2 / 3 / 4 / 5 | 6.3 / 25.5 / 40.5 / 75.7 / 123.1 min | ✅ |
| All upgrades maxed (140–190) | 166.2 min (relic 5 at 49 % of the spend) | ✅ |
| Catch rate reasonable / casual / skilled | 0.79 / 0.65 / 0.93 | ✅ |
| Median run · next-goal gap p95 | 3 throws · 4 runs | ✅ |
| Throw duration p50 at start / at 100 % | 5.3 s / 39.6 s (p95 50.9 s) | ✅ |
| Max ticks, all profiles (< 5,400) | 5,086 | ✅ |
| `ads` vs `noAds` to 100 % (10–30 %) | 12.2 % sooner (107.2 vs 122.2 min; 30 s per ad) | ✅ |
| Casual relic 1 (≤ 15) / skilled 100 % (≥ 60) | 14.4 / 62.1 min | ✅ |

Design decisions taken in pass 2 (defaults chosen by the agent under the owner's "run to the end" instruction; each is one data
value or one line of sim code, so the owner can revert any of them — the bot then shows what moves):
1. **Relic 5 ≈ all maxed** → mid Arm levels carry the distance + flat-early / steep-late cost curve (above). Not chosen: moving
   relic 5 or dropping the all-max target.
2. **Late throws too long** → `returnPullMul` 2.0 with no mass divisor on the way home, √m on the way out, `maxVx` 2,550,
   STALL on either leg. Late p50 57 s → 40 s; the 90 s cap is never reached.
3. **Rewarded ads barely paid** → Fetch by ad pays 2 × the dropped haul (`recoverFraction`, a knob that was in the data but not
   wired). Ad length assumption unchanged (30 s).
4. **Skilled catch rate** → the `skilled` bot got the look-ahead planner §8 always described (it had only the adaptive rule),
   plus lower late sag (Canyon 0.85, Cloud Isles / Jet Stream 0.6) and `sagK` 180.
Side effects tuned on the way: streak v0 bonus cap +30 % → +15 % and coin streak 0.2/3.0 → 0.08/2.0, PERFECT coins 1.5 → 1.2 (a
skilled player otherwise finished in 48 min), relic mass 0.25 → 0.15 (less sag on the throw that carries a relic), first 15 throws get the wide
window (casual relic 1 by minute 15), Grip goodTicks top 12 → 11 (casual catch rate ≤ 65 %).
Margins to watch: relic 1 (6.3, floor 6), casual catch (0.645, ceiling 0.65), skilled 100 % (62.1, floor 60), ads gain (12 %, floor 10 %).

## 8. Balance bot (T17) — how validation works
- Bundles `src/game/sim` + `src/game/meta` with esbuild, runs in Node, no browser.
- Loop per simulated throw: `seed = hash32(runSeed, throwIndex)` → `createThrow(seed, loadout)` → bot emits `TickInput` each tick until the throw ends → `bank()` → economy, streak, relic unlocks → shop policy at every run end (and optionally mid-run when an upgrade is affordable) → repeat. Wall clock per throw = sim seconds + 6 s overhead; + 15 s per Workshop visit; Run Summary + 5 s.
- Bot decisions are made from the **same information the player sees** (state + the arrival-ghost prediction), except `skilled`, which may clone the state and simulate ahead (allowed because the sim is pure).
- Profiles:
  - `casual`: releases the wind-up at a uniform-random tick in [24, 60]; never stretches; catches with a press at `ticksToHand` drawn from N(0, 4) ticks (clamped), 20 % chance of an early whiff; buys the cheapest upgrade.
  - `reasonable`: releases within ±4 ticks of the peak (PERFECT ≈ 50 %); stretches while the arrival ghost stays ≥ 30 px inside reach (re-checked every 10 ticks); press at N(0, 2) ticks; prefers relic when within reach; buys by value-per-coin (Δ expected bank / cost, estimated from the last 10 throws), never lets catch rate fall under 65 % (buys Grip/Aerofoil/Counterweight first when it does).
  - `skilled`: PERFECT every throw, press within ±1 tick of the hand; adaptive stretch (+10/−20, cap 220) checked every 15 stretch ticks by a look-ahead planner: a clone stretches 15 more ticks, then flies untouched to the hand — stretching stops unless it still arrives ≥ 45 px inside reach (`planSafe` in `tests/bots/career.ts`); buys by value per coin.
  - `noAds` = reasonable without rewarded; `ads` = reasonable that accepts every rewarded the rules allow (Fetch, Double Run, Tailwind, Basket 2×).
- Output `tests/balance-report.json`: per profile — minutes/throws to each relic and to all-max, catch rate by phase, run length distribution, throw duration p50/p95, max ticks, distance percentiles by throw index, bank curve, purchase log, next-goal gap distribution, ad offers/accepts, miss reasons (`ground`/`stall`/`passed`/`whiff→passed`).
- `npm run balance` exits non-zero if any §7 target is missed; `BALANCE_REPORT_ONLY=1` prints without asserting.
- Seeds 1..50 per profile. Tuning loop: change one knob → run → compare → commit with the report diff.
