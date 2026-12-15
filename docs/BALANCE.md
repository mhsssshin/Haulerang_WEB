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
| `armSpeed` px/s | arm (max 12) | 300, 380, 470, 560, 650, 790, 950, 1160, 1420, 1720, 2050, 2220, 2350 |
| `turnPull` px/s² | arm | linear 150 → 90 (lv 0 → 12) |
| `spinDecay` /s | twist (max 10) | 0.040, 0.032, 0.025, 0.019, 0.0145, 0.011, 0.0085, 0.0066, 0.0052, 0.0042, 0.0035 |
| `H` (hover) | aerofoil (max 8) | linear 1.10 → 1.55 |
| `cdx` (horizontal drag /s) | aerofoil | linear 0.040 → 0.020 |
| `goodTicks` | grip (max 8) | 6, 7, 7, 8, 8, 9, 9, 10, 11 |
| `perfectTicks` | grip | 2, 2, 2, 3, 3, 3, 4, 4, 4 |
| `reachPx` | grip | linear 90 → 140 |
| `pickupRadiusPx` | snag (max 6) | 28, 34, 40, 46, 52, 58, 64 |
| `massMul` | counterweight (max 8) | 1.00, 0.92, 0.85, 0.78, 0.71, 0.64, 0.57, 0.51, 0.45 |

Boomerang models: Woodie (none) · Tri-Wing `decayMul 0.90, armMul 0.95` · Featherlight `massMul ×0.85, turnMul 1.05`.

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
| `returnArcMul` | 0.6 | arc on the way back |
| `returnPullMul` | 2.0 (T17) | RETURN pull = turnPull × s × 2.0, **no mass divisor**: the way home is quicker (late throws 25–45 s) and a heavy haul costs height (sag), not 90 s of drifting |
| OUT pull | turnPull × s / √m × (stretch 0.35) | T17: √m (was m) — a heavy haul still flies a little further, not twice as far |
| `sagK` | 180 px (T17; 400 → 220 → 180) | sag = sagK × max(0, m/(H·s) − 1) |
| `outSagMul` | 0.3 | sag applied on the way out |
| `kTrack` | 4.0 /s | vertical tracking gain |
| `maxVy` | 900 px/s | clamp |
| `passMarginPx` | 60 | beyond the hand → MISSED('passed') |
| `passTicks` | 3 | late-catch tolerance |
| `whiffLockTicks` | 15 | |
| `catchCam` | render 0.6× when ticksToHand ≤ 24 | render only |
| Assist | first 3 throws auto-catch at ticksToHand ≤ 2; first 15 throws goodTicks × 2 (T17; was 10) | |
| Assist setting | goodTicks × 1.5, no PERFECT | |

### 4.1 Objects
| Kind | Coins | Mass | Effect | First appears |
|---|---|---|---|---|
| apple | 1 | 0.010 | — | biome 1 |
| pear | 2 | 0.014 | — | biome 1 |
| melon | 8 | 0.060 | — | biome 2 |
| gem | 15 | 0.020 | — | biome 3 |
| goldenAcorn | 40 | 0.030 | rare (≤ 1 per 2 chunks) | biome 5 |
| whirlFeather | 0 | 0 | spin +0.15 (cap 1.0) | biome 1 |
| updraftRing | 0 | 0 | sag × 0.4 for 90 ticks | biome 4 (rare from 2) |
| dandelionCloud | 0 | 0 | spin −0.06 | ≥ 40 m |
| kiteString | 0 | 0 | vx × 0.85 | biome 4 |
| gustZone | 0 | 0 | vertical impulse ±180 px/s (seeded), decays 0.5 s | biome 2 |
| relic | 0 | 0.15 (T17; was 0.25) | unlock on catch | one per biome |
Mass is multiplied by `massMul × model.massMul` when picked up. `m = 1 + Σ effective mass`.
Relics (T08): only the **next** relic stands in the world (relic b + 1 appears once relic b is retrieved); it is a band, so
passing its x snags it at any height. Misty = every biome past the next un-retrieved relic's biome.
Sea wind: ±40 px/s² per seeded 50 m band (Lighthouse Cliffs only). Updraft columns: one seeded column per 100 m Canyon
chunk, ±40 px wide, holding the updraft sag × 0.4 (90 ticks) like a ring.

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
| 1 | 0 | 100 | 95 | 0.65 | 1.0 | none |
| 2 | 100 | 300 | 290 | 4.2 | 1.0 | gusts |
| 3 | 300 | 700 | 680 | 4.2 | 1.0 | sea wind ax ±40 px/s² in seeded 50 m bands |
| 4 | 700 | 1400 | 1380 | 8.5 | 0.85 | updraft columns |
| 5 | 1400 | 2500 | 2450 | 8.5 | 0.6 | gusts |
| ∞ | 2500 | — | — | 8.5 | 0.6 | gusts |

T17 retune: coinMul and sagMul above replace the v2.0 values (1.0 / 1.8 / 3.0 / 5.0 / 8.0 / 8.0 and sagMul 0.7 for 5–6); coinMul never
drops with distance, so a further biome always pays at least as much per metre.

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
base          = distanceCoins + itemCoins + pbBonus
bank          = round(base × catchMul × clutchMul × streakMul × windOfDay.coinMul)
catchMul      = PERFECT 1.2 | GOOD 1.0      clutchMul = s < 0.25 ? 1.25 : 1      // T17: PERFECT was 1.5
streakMul     = min(1 + 0.08 × streak, 2.0) // streak = consecutive catches before this one, this run (T17: was 0.2, cap 3.0)
first catch ever = max(bank, 20)
miss          → bank 0, streak 0, run ends
droppedHaul   = round((distanceCoins + itemCoins) × streakMul × windOfDay.coinMul)   // T11: no PB, no catch bonuses;
                the grey HUD value during flight; Fetch price base
```
Distance-only reference (no items, GOOD, streak 0, all relics retrieved):

| Distance m | 30 | 60 | 100 | 200 | 300 | 500 | 700 | 1,000 | 1,400 | 2,000 | 2,500 | 3,000 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Coins | 8 | 16 | 26 | 194 | 362 | 698 | 1,034 | 2,054 | 3,414 | 5,454 | 7,154 | 8,854 |

Fetch by rewarded ad pays `round(recoverFraction × droppedHaul)`, `recoverFraction` 2.0 (T17; the knob existed at 1.0 but
the game paid the bare haul): "Pip brings it back with interest". Fetch for coins still pays the haul itself.

Dynamic prices: Tailwind `max(120, round(0.35 × cheapestNext))` · Fetch (coins) `max(80, round(0.6 × droppedHaul))` ·
Daily basket `round(0.6 × cheapestNext × (1 + 0.1 × min(loginStreak, 6)))` · Orders reward `round(0.4 × cheapestNext)` or a trail.

## 6. Upgrade costs
`cost(lv) = round(base × (lv + 1)^exp × geo^lv)`, lv = current level (cost of lv → lv+1).

| Upgrade | Max | base | exp | geo | Lv0→1 | last level | total |
|---|---|---|---|---|---|---|---|
| arm | 12 | 36 | 1.10 | 1.70 | 36 | 189,819 | 401,888 |
| twist | 10 | 42 | 1.12 | 1.70 | 42 | 65,658 | 134,791 |
| aerofoil | 8 | 54 | 1.15 | 1.70 | 54 | 24,215 | 47,439 |
| grip | 8 | 48 | 1.10 | 1.70 | 48 | 19,399 | 38,269 |
| snag | 6 | 60 | 1.15 | 1.70 | 60 | 6,688 | 12,229 |
| counterweight | 8 | 66 | 1.18 | 1.70 | 66 | 31,502 | 61,458 |
| **All** | | | | | | | **696,074** |

T17 retune, pass 1 (bot evidence, `npm run balance`, 50 seeds): `exp` +0.5 and `geo` 1.17 → 1.22 on every upgrade; with the v1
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

## 7. Targets (`reasonable` profile, no ads, unless stated)
| Metric | Target |
|---|---|
| Throw 1 | ≥ 20 m, caught (assist), bank ≥ 20 |
| "Safe throw" | for every Arm level 0–12 with Twist ≥ round(arm × 10/12) and no haul, a p = 1 unstretched throw is caught with GOOD timing (arrival inside reach) |
| Relic 1 (95 m) | 6–10 min (incl. 6 s READY/summary overhead per throw, 15 s per Workshop visit) |
| Relic 2 (290 m) | 18–28 min |
| Relic 3 (680 m) | 35–55 min |
| Relic 4 (1,380 m) | 60–85 min |
| Relic 5 (2,450 m) = 100 % | 90–130 min |
| All upgrades maxed | 140–190 min |
| Catch rate | 65–85 % of throws (reasonable); 40–65 % casual; ≥ 88 % skilled |
| Median run length | 3–8 throws |
| Throw duration | p50 4–7 s at start → 25–45 s at 100 %; cap never hit |
| Next-goal gap (an upgrade affordable, a relic, or a PB) | ≤ 4 runs, 95th pct |
| `noAds` vs `ads` (accepts every allowed rewarded) | ads reach 100 % 10–30 % sooner, never > 40 % |
| `casual` | still retrieves relic 1 by minute 15 |
| `skilled` | 100 % no sooner than 60 min |
| Determinism | each profile run twice with the same seeds → identical report hash |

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
