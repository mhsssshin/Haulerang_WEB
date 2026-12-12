# Balance

Single source of truth for every number. Starting values below are **v1.1 initial guesses** derived from
the PRD; they are expected to move once `npm run balance` exists (T17). When a bot run changes a value,
update this file and `src/game/data/*` in the same commit and paste the before/after report lines.

## 1. Units
- 1 m = 10 px. Display speed km/h = px/s × 0.36. Gravity 980 px/s² (= 9.8 m/s² × 10 × 10 — a "cartoon" gravity, fine for feel).
- 60 ticks/s. Flight hard cap 7,200 ticks (120 s).

## 2. Launch
| Param | Value |
|---|---|
| Base launch speed at full gauge | 520 px/s × (1 + 0.12 × SlingTension) → Lv12 = 1,269 px/s |
| Gauge power at edge / centre | 0.55 / 1.00 (triangle wave over 54 ticks) |
| PERFECT window | centre ±6 % → speed × 1.35 |
| Launch angle | 42° |
| Super Rocket | launch × 1.35 + 1 rocket |

## 3. Flight physics
| Param | Lv0 | Max | Upgrade |
|---|---|---|---|
| Restitution (plain ground) | 0.55 | 0.85 (Lv10) | Rubber Armor |
| Ground keep (vx × on contact) | 0.80 | 0.92 (Lv10) | Rubber Armor |
| Slam restitution | min(e × 1.45, 0.98) | 0.98 | — |
| Slam slots | 2 | 6 (Lv8: table 2,2,3,3,4,4,5,5,6) | Slam Thruster |
| Slam vx bonus | 140 | 260 (Lv8) | Slam Thruster |
| Slam dive vy | 1,500 px/s | — | — |
| Glide gravity × | 0.38 | 0.30 (Lv8) | Aero Glider |
| Drag (per s) | 0.020 | 0.012 (Lv8) | Aero Glider |
| Spring Pad | vy × 1.5 (cap 1,400 up) | — | — |
| Speed Ring | vx + 220 (cap 2,600) | Turbo-Acorn × 1.25 | — |
| Balloon (slam only) | +1 slam slot, vx + 120 | — | — |
| Thermal (gliding) | −900 px/s² vertical | — | — |
| Mud / Sticky | vx × 0.65; none before 300 m | — | — |
| Rocket | vx + 600 for 72 ticks | — | consumable |
| Biome 5 gravity | × 0.6 | — | — |
| Astro-Plush gravity | × 0.93 | — | skin |

**Runaway guard:** with slam restitution capped at 0.98 and slots limited, energy can only grow through
pads/rings/balloons/thermals. The bot asserts **no flight exceeds 7,200 ticks** for any profile at max
upgrades, and that the 95th-percentile flight at max upgrades ends in ≤ 75 s.

## 4. Barriers
| # | at m | min vx px/s | km/h | completion |
|---|---|---|---|---|
| 1 | 1,500 | 420 | 151 | 20 % |
| 2 | 3,500 | 580 | 209 | 40 % |
| 3 | 6,000 | 740 | 266 | 60 % |
| 4 | 9,000 | 920 | 331 | 80 % |
| ORBIT | 10,000 | — | — | 100 % |

## 5. Payout
```
distanceBolts = Σ_biomes (metres flown inside biome b) × 0.1 × rewardMul[b]     // 1, 2, 3.5, 5.5, 8
altitudeBolts = maxAltitudeM × 0.02
objectBolts   = Σ objects base bolts × comboMul        // balloon 2, ring 3, pad 1, capsule 10; comboMul = min(1 + 0.1·combo, 2)
pbBonus       = max(0, distanceM − previousBestM) × 0.2
payout        = round((distanceBolts + altitudeBolts + objectBolts + pbBonus) × (1 + 0.15 × BoltMagnet))
first flight  = max(payout, 40)
```
Distance-only reference (PRD multipliers, 0.1 Bolt/m):

| Distance m | 180 | 420 | 1,100 | 1,500 | 2,500 | 3,500 | 5,000 | 6,000 | 9,000 | 10,000 | 12,000 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bolts | 18 | 42 | 110 | 150 | 350 | 550 | 1,075 | 1,425 | 3,075 | 3,875 | 5,475 |

## 6. Upgrade costs
`cost(lv) = round(base × (lv + 1)^exp × geo^lv)`, `lv` = current level (cost to go lv → lv+1).

| Upgrade | Max | base | exp | geo (v1.1) | Lv0→1 | last level | total (geo 1.18) | total (PRD, geo 1.0) |
|---|---|---|---|---|---|---|---|---|
| Sling Tension | 12 | 40 | 1.42 | 1.18 | 40 | 8,418 | 29,777 | 7,451 |
| Rubber Armor | 10 | 45 | 1.40 | 1.18 | 45 | 5,014 | 16,254 | 5,285 |
| Slam Thruster | 8 | 60 | 1.48 | 1.18 | 60 | 4,149 | 11,688 | 4,871 |
| Aero Glider | 8 | 55 | 1.45 | 1.18 | 55 | 3,573 | 10,143 | 4,239 |
| Sky Boosters | 8 | 70 | 1.50 | 1.18 | 70 | 5,046 | 14,147 | 5,884 |
| Bolt Magnet | 6 | 80 | 1.50 | 1.18 | 80 | 2,690 | 6,402 | 3,432 |
| **All** | | | | | | | **88,411** | **31,162** |

Why `geo`: with PRD costs a single ORBIT flight (~3,900 Bolts) buys a big share of everything that is
left, so the end game lasts ~8 flights. `geo = 1.18` stretches it; `1.12` (62k) and `1.22` (111k) are the
bracket the bot may choose from. Alternative knob if bots show the mid game drags: lower `rewardMul` of
biomes 4–5 instead of raising costs.

Dynamic prices: Super Rocket = `max(150, round(0.35 × cheapestNextUpgrade))`; SECOND WIND (bolts) =
`max(100, round(0.5 × thisFlightPayout))`; Daily crate = `round(0.6 × cheapestNextUpgrade)` + 1 rocket.

## 7. Targets (the bot must hit these; "reasonable" profile, no ads, unless stated)
| Metric | Target |
|---|---|
| Flight 1 distance | 150–250 m; payout ≥ 40 |
| Flight 3 distance | ≥ 400 m |
| Barrier 1 first break | flight 8–12 (≈ 5–7 min incl. 15 s garage time per flight) |
| Barrier 2 | 18–25 min |
| Barrier 3 | 35–50 min |
| ORBIT | 70–110 min |
| All upgrades maxed | 120–180 min |
| Gap between "next goals" (any upgrade affordable or barrier/PB) | ≤ 4 flights, 95th pct |
| Median flight duration | 20–30 s early → 45–60 s at ORBIT; hard cap never hit |
| `noAds` vs `reasonable` (watches every offered rewarded) | ads speed ORBIT up by 15–30 %, never > 40 % |
| `casual` (no slams/glides except tutorial, imperfect timing) | still breaks Barrier 1 by flight 20 |
| `skilled` | ORBIT ≥ 45 min (no trivialising) |
| Determinism | each profile run twice with the same seeds → identical report hash |

## 8. Launch-sim bot (T17) — how validation works
- Bundles `src/game/sim` + `src/game/meta` with esbuild and runs in Node (no browser).
- Loop: for each simulated flight: `seed = hash32(runSeed, flightIndex)` → `createFlight(seed, loadout)` → step until over, the bot producing `TickInput` each tick → `payout()` → shop policy buys upgrades → repeat. Wall-clock estimate per flight = flight seconds + 15 s (settlement/garage) + 2 s launch.
- Profiles:
  - `casual`: launch at a random gauge phase (uniform), slams only when the hint shows, never glides, buys the cheapest upgrade.
  - `reasonable`: launches within ±10 % of centre (PERFECT ~50 %), slams when within 120 px of a pad/balloon or when vy > 0 and altitude < 200 px with slots left, glides when vx > 300 and altitude > 250 px or in a thermal, buys by value-per-bolt heuristic (ΔexpectedDistance / cost, estimated from the last 5 flights).
  - `skilled`: PERFECT every launch, look-ahead planner (simulates 120 ticks ahead on a cloned state for slam/glide decisions — allowed because sim is pure).
  - `noAds` = reasonable without any rewarded; `ads` = reasonable that accepts every rewarded offer the rules allow (2×, Super Rocket, SECOND WIND, daily 2×).
- Output `tests/balance-report.json`: per profile — flights & minutes to each milestone, distance percentiles per flight index, payout curve, purchase log, flight duration p50/p95, max ticks, "next-goal gap" distribution, ad offers/accepts.
- `npm run balance` exits non-zero if any §7 target is missed; `BALANCE_REPORT_ONLY=1` prints without asserting (for tuning).
- Tuning loop: change one knob → run (fixed seeds 1..50 per profile) → compare → commit with the report diff in the message body.
