---
description: Build the Haulerang upload package, refresh store assets and the listing
---
1. Confirm `docs/QA_CHECKLIST.md` has no ❌ rows (run `/qa-pass` first if it is stale).
2. Bump `version` in `package.json` (semver; ask the owner if unsure) and add a `CHANGELOG.md` entry.
3. `npm run release` → paste its summary line (files, KB, zip KB, limits OK).
4. `npm run covers`; record preview videos per `docs/STORE_ASSETS_PLAN.md` §3 (split frame ranges if commands are time-limited); run the encoder self-checks (duration 15–20 s, exact resolution, no audio, ≤ 50 MB, first frame = cover).
5. Re-check the name "Haulerang" and "boomerang catch" on CrazyGames/Poki search (ORIGINALITY_REPORT §5) and note the date.
6. Update `store_assets/listing.md` (controls, features, submission settings) to match the build.
7. Commit `chore(release): vX.Y.Z` (+ `feat(store): …` for assets). Do not upload to CrazyGames — that is the owner's step. Report the zip path, sizes and the owner's remaining portal steps (QA_CHECKLIST §C).
