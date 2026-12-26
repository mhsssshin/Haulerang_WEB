# 0002 — Painted raster art, baked offline and inlined
- Status: accepted
- Date: 2026-12-17

## Context
The owner asked for in-game art and covers at the level of `docs/art_reference_cover.png` (`IMPROVEMENTS.md`, found
2026-12-16). Circles and gradients drawn with Canvas paths cannot carry fur, leaves, stone or cloth, and would be too slow
to draw per frame. Until now the game had no image files at all.

## Decision
- The art is painted offline by `scripts/art/` (Python: numpy, OpenCV, Pillow; dev-only, pinned in
  `scripts/art/requirements.txt`) and committed as WebP in `src/assets/`: one sprite atlas plus far / mid / ground strips
  per biome. `npm run art` rebuilds it, together with the generated frame table `src/render/atlas.ts`.
- Pip's head, glove, scarf and tail, the boomerang, apple, pear, gem and the title lettering are cut from the owner's
  reference key art; everything else (body, other faces, trees, cliffs, windmill, clouds …) is painted in the same light.
- The WebP files are inlined as data URIs in JS chunks, not loaded as files: no CORS or path issues, and the single-file
  release keeps working.
- Two sets: a half-size one in the entry chunk (first frame, first throws) and the full one in a lazy chunk (`artFull.ts`),
  fetched after the first frame and swapped in only between flights. If it fails to load, the half-size set stays.
- 2026-12-26 (IMPROVEMENTS A3): the entry chunk keeps only the half-size atlas and biomes 1–2; the half-size biomes 3–6
  (`artLiteDeep.ts`) are a small lazy chunk fetched right after the first frame and installed between flights unless the
  full set is already in. A throw starts in biome 1 and biome 3 is ≥ 300 m out, so nothing visible waits for it.
- The runtime stays Canvas 2D with zero dependencies. `sim/`, balance and rules are untouched.

## Consequences
- Initial download before the first `gameplayStart`: 385 KB (was 148 KB; budget 2 MB). Whole build: 1.75 MB in 3 files.
  With one full-size set in the entry chunk the E25 cold start took 8.3 s; with the split it is 2.5 s (budget 3 s).
- Render cost per frame stays at about 1.5 ms on average at 1920×1080 (E24).
- The single-file release moves the entry script behind the stage and hands the lazy chunk over inline
  (`inlineLazy` in `scripts/zip_release.mjs`, unit-tested).
- `__hr.ready` (test hook) turns true only when the full set is in, so screenshots and recordings use the final art.
- The reference key art is owner-supplied; its licence is the owner's responsibility.
