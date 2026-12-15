# Store assets plan — Haulerang

Requirements checked on 2026-12-12 against https://docs.crazygames.com/requirements/game-covers/ and
https://docs.crazygames.com/resources/basic-launch-metrics/. Since **23 Nov 2026, click-through rate (CTR)** is a
Basic Launch metric next to average playtime, Day-1 retention and conversion: the cover and the hover video decide
whether the game reaches Full Launch. The docs' advice: one clear focal point (the main character), the title on the
cover in a bold stylised font, genre readable at a glance, honest to the game, a 15–20 s video that starts with the
cover image and shows the best moments.

## 1. Art direction (shared by game, covers, video)
- **Focal point:** Pip (goggled raccoon, working name) mid-catch, glove out, as an overloaded boomerang swings back
  into frame — apples, a melon, a glittering gem and a relic skewered on the blade. Expression: wide-eyed "got it!".
  This single image says *throw → haul → catch* and is unlike every boomerang cover found in ORIGINALITY_REPORT
  (combat, targets, puzzles).
- **Genre cues:** distance flags in the background (100 m / 300 m), a long dotted return arc, coins bursting from the catch.
- **Palette:** warm orchard afternoon (biome 1–2) foreground against the Cloud Isles' cool blues behind for contrast; one
  strong accent colour on the boomerang so it reads at 120 px.
- **No outback / Aboriginal motifs** (PRD §14). No text except the title.
- **Font:** one bold rounded display font, OFL-licensed, subset to the title glyphs; licence file committed.
- **Source:** covers are composed from real in-game renders (scene → PNG → Pillow polish: title, glow, slight
  depth-of-field), the pipeline used on the owner's earlier games. If D4 chooses illustrated key art, the script still
  produces the gameplay frames for the videos.

## 2. Deliverables (`store_assets/`)
| File | Spec | Notes |
|---|---|---|
| `cover_landscape_1920x1080.png` | 16:9, mandatory | Pip + boomerang left-centre, title right; also the landscape video's first frame |
| `cover_portrait_800x1200.png` | 2:3, mandatory | Boomerang arc top → Pip catching bottom-centre, title lower third |
| `cover_square_800x800.png` | 1:1, mandatory | Tight on glove + loaded boomerang, short title lock-up |
| `preview_landscape_1920x1080.mp4` | 1080p 16:9, 15–20 s, ≤ 50 MB, no sound | First frame = landscape cover |
| `preview_portrait_1080x1620.mp4` | 1080p 2:3, 15–20 s, ≤ 50 MB, no sound | First frame = portrait cover (re-rendered at 1080×1620) |
| `listing.md` | text | Title, ≤ 160-char short description, description, controls, tags, category, submission settings, name re-check log |

Restrictions (docs): no borders; no text except the title (no "New", "Play", "Updated"); no icons or store logos; no
copyrighted visuals; no blurry images. Video: no black screen or logo intro, no black bars, no mouse cursor, no promo
text, no app/social icons, no fast-forwarding (the platform speeds it up slightly), no sound.

## 3. Preview video storyboard (18 s, recorded deterministically)
| t (s) | Shot | How |
|---|---|---|
| 0.0–0.5 | Static cover frame | cover PNG held 15 frames |
| 0.5–2.5 | Wind-up → PERFECT THROW: gold flash, boomerang whips off screen | scripted inputs, seed S1, Orchard |
| 2.5–5.5 | Outbound: snag, snag, snag — apples and a melon stack on the blade; stretch held, spin ring draining | same throw |
| 5.5–8.0 | Turn, return arc dipping under the weight; arrival ghost at Pip's glove creeps toward the edge of reach | same throw |
| 8.0–9.5 | Catch cam → PERFECT CLUTCH catch, coins stream into the wallet, streak ×1.6 | same throw |
| 9.5–12.0 | Hot Hand: two fast throws in Lighthouse Cliffs, streak climbing ×2.2 | seed S2, teleport hook, high upgrades |
| 12.0–14.5 | A greedy throw drops short — haul scatters (shows the stakes, 1.5 s) → instant cut to a successful relic catch: "RELIC RETRIEVED" slow-mo with the Lighthouse Bell | seeds S3/S4 |
| 14.5–16.5 | Cloud Isles: very long throw, camera zoomed out, golden acorns | seed S5 |
| 16.5–18.0 | Workshop: Grip level bar fills, new model equipped | UI capture without cursor |

Pipeline (T19): build with `?test=1&manual=1`, drive frame by frame at a virtual 30 fps through `window.__hr`, screenshot
each frame with Playwright (`deviceScaleFactor` so the canvas is native 1920×1080 / 1080×1620), then
`scripts/encode_preview.sh` (ffmpeg: prepend cover frames, H.264 yuv420p, CRF ≈ 20, `-an`, `+faststart`). The sim is
deterministic, so recording can be split into frame ranges and re-run identically (`FROM=0 TO=180`, …) under a 2-minute
command limit. Portrait video uses a portrait camera framing via the test hook (video only; the game stays landscape),
never letterboxed.

Self-checks: `ffprobe` duration 15–20 s, exact resolution, no audio stream, ≤ 50 MB; first-frame SSIM vs cover ≥ 0.98;
covers downscaled to 120 px and checked for title legibility (👁).

## 4. Listing (draft for `listing.md`)
- **Title:** Haulerang
- **Short description (≤ 160):** "Throw your boomerang far, snag fruit and treasure — but it only counts if you catch it on the way back. The more you haul, the harder it flies home!"
- **Description:** how a throw works (hold to wind, hold to stretch, tap to catch), the risk (heavy haul sags, spin runs out), Hot Hand streaks, six upgrades, three boomerang models, five lands and their relics, daily basket, orders and wind of the day; no violence line.
- **Controls:** Desktop — Space or left mouse: hold to wind up, release to throw, hold while it flies out to stretch, press as it returns to catch; P pause; M mute. Touch — the same with one finger anywhere; buttons for pause, mute and Workshop.
- **Tags (suggested):** Skill, Arcade, Upgrade, Throwing, One Button, Physics, Casual, Mobile, Incremental, Animal.
- **Category:** Arcade (secondary: Casual).
- **Submission settings:** HTML5; SDK v3; progress save via Data module; ads: midgame (run summary after a miss) + rewarded (Fetch!, Double Run, Tailwind, Basket 2×), each with an equal non-ad option; no IAP; no multiplayer; languages EN (+ KO).
- **Name re-check log:** date + result of searching "Haulerang" and "boomerang catch" on CrazyGames, Poki, app stores (ORIGINALITY_REPORT §5).

## 5. After Full Launch
- A/B test a second cover (close-up glove catch vs. wide arc with Cloud Isles) via the portal's artwork experiments.
- Refresh covers with content updates (new land, new model), not too often.

## 6. As built (T19, 2026-12-15)
- `npm run covers` = `scripts/record_store.mjs covers` (staged scene through `__hr.render.stage` + `__hr.render.cover`: fixed camera,
  `catch` pose, no HUD, ghost or world labels; DOM UI hidden) → `scripts/make_covers.py` (Pillow: cover-fit crop, light vignette,
  title in Fredoka Bold, `store_assets/src/fredoka-700.woff` + `OFL.txt`). Scene: Pip in the Orchard, glove out, the boomerang
  coming home loaded with a melon, an apple, a gem and a pear.
- `npm run preview_video` = `scripts/record_store.mjs video` (4 deterministic segments at 30 fps through `__hr.stepExact`: Orchard
  wind-up → catch, Lighthouse Cliffs PERFECT catch with the coin burst, Cloud Isles at 1,750 m with the rainbow trail, Workshop Arm
  upgrade) → `scripts/encode_preview.mjs` (ffmpeg from `$FFMPEG` / PATH / the `imageio-ffmpeg` Python package; cover 1 s, 0.5 s fade,
  0.3 s cross-fades). Portrait: the dimmed portrait cover as the backdrop, gameplay 1080×608 in the middle, a 1080×400 detail crop
  below; no black bars.
- Differences from §3: no deliberate miss/scatter shot and no relic slow-mo (16.9 s total kept every segment readable); the Workshop
  Tailwind row (it carries a rewarded "Ad" button) is hidden in the video.
- `npm run store:check` re-runs every check (sizes, title = `GAME_TITLE`, durations, no audio, ≤ 50 MB, first-frame SSIM ≥ 0.98) and
  writes 120 px thumbnails to `store_assets/.thumbs/`.
