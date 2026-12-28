# Haulerang — CrazyGames listing (T19)

Draft for the developer portal. Controls and content checked against the build on 2026-12-15
(`src/core/InputManager.ts` KEY_MAP + pointer input, `src/game/data/*`).

## Title
Haulerang

## Short description (≤ 160 characters)
Only what you catch on the way back is banked — the more you haul, the harder it flies home! Hurl, catch, upgrade, and soar into space.

(135 characters)

## Description
Only what you catch on the way back is banked — the more you haul, the harder it flies home.
Miss the catch and your whole haul scatters on the ground!

**Hold** to wind up, **release** to throw. While your boomerang flies out, **hold** again to stretch the throw a little further — but every second costs spin. On the way out it snags apples, pears, melons, gems and golden acorns, and every piece of loot weighs it down. When it swings back, **tap** as it reaches your glove to catch it. Only what you catch is banked: miss, and the whole haul scatters on the ground.

- **Catch for coins.** GOOD and PERFECT catches, last-moment CLUTCH catches and Hot Hand streaks multiply what you bank.
- **Read the return.** The arrival ghost shows where the boomerang will come home. Too heavy, and it sags below your reach.
- **Upgrade the workshop.** Six upgrades (Arm Power, Twist, Aerofoil, Grip Glove, Snag Edge, Counterweight), and trails to show off.
- **Collect 15 boomerangs.** Each flies its own way: one bends twice, one hops, one pulls loot in, one brings a twin, one fires a rocket.
- **Travel through five lands.** Orchard Hill, Windmill Meadows, Lighthouse Cliffs, Sunstone Canyon and the Cloud Isles, each with its own wind and a relic to bring home, then the endless Jet Stream.
- **Come back daily.** A daily basket, three daily orders and a wind of the day.

Cartoon style, no violence: the boomerang never hits anything alive.

## Controls
- **Desktop:** Space or left mouse button. Hold to wind up, release to throw, hold while it flies out to stretch, press as it returns to catch. P pauses, M mutes.
- **Touch:** the same with one finger anywhere on the play area. On-screen buttons for pause, mute, Workshop and Orders.

## Tags (suggested)
Skill, Arcade, Upgrade, Throwing, One Button, Casual, Mobile, Incremental, Animal

## Category
Arcade (secondary: Casual)

## Submission settings
- Upload: `release/haulerang-web-v<version>.zip` as **HTML5**, `index.html` at the zip root (2 files, 148 KB). A single-file
  build is also available: `release/haulerang-web-v<version>-single.zip` (one `index.html`, script inlined).
- SDK: CrazyGames HTML5 SDK v3.
- Progress save: **"Yes, using the Data module from the CrazyGames SDK"**.
- Ads: midgame (run summary after a miss, paced; never on a summary that offers Fetch!) and rewarded (Fetch!, Double Run,
  Tailwind, Basket 2×), each with an equal-size non-ad option. No in-app purchases, no multiplayer, no login.
- Orientation: landscape. Mobile: yes. Languages: English, Korean.
- `happytime()` only on the first retrieval of relics 1–5. Completion 20/40/60/80/100 % on relics 1–5.

## Store assets
| File | Spec |
|---|---|
| `cover_landscape_1920x1080.png` | 16:9, title only |
| `cover_portrait_800x1200.png` | 2:3, title only |
| `cover_square_800x800.png` | 1:1, title only |
| `preview_landscape_1920x1080.mp4` | 15–20 s, no audio, first frame = landscape cover |
| `preview_portrait_1080x1620.mp4` | 15–20 s, no audio, first frame = portrait cover |

Regenerate: `npm run build && npm run covers && npm run preview_video` (checks in `scripts/check_store.mjs`).

## Name re-check log
| Date | Check | Result |
|---|---|---|
| 2026-12-12 | Full check (ORIGINALITY_REPORT §6) | No conflict, **Haulerang** adopted |
| 2026-12-15 | `crazygames.com/game/haulerang` | 404 |
| 2026-12-15 | `poki.com/en/g/haulerang` | 404 |
| 2026-12-15 | iTunes Search API "haulerang" | Unrelated trucking apps only (uShip, Trucker Path …) |
| 2026-12-15 | Steam search suggest "haulerang" | 0 results |
| 2026-12-15 | Web search `"Haulerang" game` | No game of that name (only "Hauler"/"Haulin'" board and trucking games) |
| 2026-12-15 | Web search "boomerang catch game" on CrazyGames/Poki | Boomerang Chang (CrazyGames, 2018: throw at enemies); **Koala Bros Bash** (Poki: drag-aim a boomerang to knock down fruit). Neither has catch-to-bank, haul weight, distance or upgrades, and Pip the raccoon looks nothing like either. Koala Bros Bash shares "boomerang + fruit", so the owner should glance at it before upload (not in ORIGINALITY_REPORT §1). |

## Localized short descriptions (D3 draft, 2026-12-28)
- **KO:** 돌아올 때 잡아야 내 코인! 욕심내서 많이 긁을수록 무거워서 집까지 못 돌아와요.
- **JA:** 帰り道にキャッチして初めて獲得！欲張るほど重くなり、手元に戻りにくくなるブーメランアクション。
- **ES:** ¡Solo cobras lo que atrapas al volver! Cuanto más cargas tu bumerán, más cuesta hacerlo regresar a tu mano.
