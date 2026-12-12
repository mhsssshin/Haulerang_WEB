# Store assets plan

Requirements checked on 2026-12-12 against https://docs.crazygames.com/requirements/game-covers/ and
https://docs.crazygames.com/resources/basic-launch-metrics/. Since **23 Nov 2026, click-through rate (CTR)
is a Basic Launch metric** next to average playtime, Day-1 retention and conversion — the cover and the
hover video now directly decide whether the game reaches Full Launch. Treat this as a product task, not
an afterthought.

## 1. Art direction (shared by game, covers, video)
- One hero: the rubber test robot (working name Boing-Bot; rename with O1) — round body, big eyes, visible rubber band/sling straps, a single strong accent colour that survives at 120 px thumbnails.
- Setting: "Boing Labs" proving ground → sky → orbit. Covers show the *peak moment*: the robot stretched mid-launch (squash & stretch exaggerated), Earth curve and a shattered Test Barrier behind.
- Palette per biome from `data/biomes.ts`; covers use biome 3→5 colours (pastel sky to deep space) for contrast.
- Font: one bold rounded display font, OFL-licensed, subset to the title glyphs (record licence file in the repo). Title is the only text.
- Source: covers are rendered from real in-game scenes by a script, then composited (title, glow) — the same pipeline the owner used before (scene → PNG → Pillow polish). If O5 decides on an illustrated key art, the script still produces the gameplay frames for the video.

## 2. Deliverables (`store_assets/`)
| File | Spec | Notes |
|---|---|---|
| `cover_landscape_1920x1080.png` | 16:9, mandatory | Hero left-centre, title right; also used as video first frame (landscape) |
| `cover_portrait_800x1200.png` | 2:3, mandatory | Hero top, title bottom third |
| `cover_square_800x800.png` | 1:1, mandatory | Hero + short title lock-up |
| `preview_landscape_1920x1080.mp4` | 1080p 16:9, 15–20 s, ≤ 50 MB, no sound | First frame = landscape cover |
| `preview_portrait_1080x1620.mp4` | 1080p 2:3, 15–20 s, ≤ 50 MB, no sound | First frame = portrait cover (re-rendered at 1080×1620) |
| `listing.md` | text | Title, ≤160-char short description, long description, controls, tags, category, submission settings |

Restrictions (docs): no borders; no text except the title (no "New", "Play", "Updated"); no icons or store logos; no copyrighted visuals; no blurry/pixelated images. Video: no black screen/logo transition, no black bars, no default mouse cursor, no "Play Now"/promo text, no app/social icons, no fast-forwarding (the platform speeds it up slightly), no sound.

## 3. Preview video storyboard (18 s, recorded deterministically)
| t (s) | Shot | How |
|---|---|---|
| 0.0–0.5 | Static cover frame | cover PNG held 15 frames |
| 0.5–2.5 | PERFECT LAUNCH: gauge hits gold, shockwave, robot stretches off the sling | scripted inputs, seed S1 |
| 2.5–6.0 | Slam onto a spring pad → huge bounce, balloon pop, speed ring chain (combo 4) | same flight |
| 6.0–9.0 | Glide into a thermal in Red Canyon, camera zooms out | same flight |
| 9.0–11.5 | Barrier smash in slow motion, debris | teleport hook to 3,480 m with high upgrades |
| 11.5–14.0 | (If O2 = Re-Sling) pendulum PERFECT RE-SLING; else rocket burst through Cloud Carnival | seed S2 |
| 14.0–16.5 | Stratosphere → ORBIT: Earth curve, stars | seed S3 |
| 16.5–18.0 | Garage: upgrade bar fills, NEW RECORD flag | UI capture without cursor |

Recording pipeline (T19): build with `?test=1&manual=1`, drive the game frame by frame at a virtual 30 fps through `window.__sb`, screenshot each frame with Playwright (`deviceScaleFactor` so the canvas is native 1920×1080 / 1080×1620), then `scripts/encode_preview.sh` (ffmpeg: prepend cover frames, H.264 yuv420p, CRF ≈ 20, `-an`, `+faststart`). Because the sim is deterministic the recording can be split into ranges and re-run identically (`FROM=0 TO=180`, …) — useful under a 2-minute command limit. Portrait video: render the same scenes with a portrait camera framing (the game itself stays landscape; this is a video-only framing via the test hook), never letterboxed.

Self-checks in the script: `ffprobe` duration 15–20 s, resolution exact, no audio stream, size ≤ 50 MB; first-frame SSIM vs cover ≥ 0.98.

## 4. Listing (draft skeleton for `listing.md`)
- **Title:** (O1) — must be checked against CrazyGames/Poki/app stores before use.
- **Short description:** "Sling a rubber robot into the sky, slam and glide through five zones, smash the test barriers and bounce all the way to orbit!" (≤ 160 chars)
- **Description:** what you do (launch timing, slam, glide, barriers), upgrades (6), biomes (5), skins (3), daily crate & missions, no violence line.
- **Controls:** Desktop — Click/Space: launch; tap: slam; hold: glide; W/right-click: rocket; P: pause; M: mute. Touch — tap/hold; ROCKET button; top buttons.
- **Tags (suggested):** Launch, Physics, Upgrade, Arcade, Casual, One Button, Flying, Robot, Mobile, Incremental.
- **Category:** Arcade (secondary: Casual).
- **Submission settings:** HTML5; SDK v3 yes; Progress save via Data module; ads: midgame (settlement) + rewarded (2× Bolts, Super Rocket, Second Wind, daily 2×), each with equal non-ad option; no IAP; no multiplayer; languages EN (+KO).

## 5. After Full Launch
- A/B test a second cover (e.g. close-up face vs. wide orbit shot) via the portal's artwork experiments.
- Refresh covers with any content update (docs: session spike after cover updates), not too often.
