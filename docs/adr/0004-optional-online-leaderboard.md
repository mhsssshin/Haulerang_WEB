# 0004 — Optional online leaderboard (Supabase, shared table)
- Status: accepted
- Date: 2026-12-18

## Context
The owner asked for an online ranking (IMPROVEMENTS.md, "Supabase 공용 선택형 리더보드 연동"). Several of the owner's
games share one Supabase table, `public.leaderboards`. Row-level security allows SELECT and INSERT for everyone and
nothing else, and requests use the project's publishable (client) key. Until now `AGENTS.md` §2/§9 allowed no network
request except the SDK script.

## Decision
- One more outside address is allowed: `https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards`. It is used for
  GET (Top 20: `game_slug=eq.haulerang`, `order=score.desc,created_at.asc`) and POST (one row:
  `{game_slug:'haulerang', mode:'default', nickname, score, wave:0}`, `Prefer: return=minimal`). Never UPDATE or
  DELETE, never another slug, no table or RLS changes and no secret keys. `scripts/zip_release.mjs` and e2e E19
  allow exactly this URL.
- `src/leaderboard.ts` holds the constants, nickname and score cleaning, and the per-run ledger. Every request has a
  3.5 s abort, never throws and logs at most one `console.warn` per session.
- Requests happen only on CrazyGames proper (SDK env `crazygames`, not `SDK.game.isOfflineMode`) or on the owner's
  games portal `mhsssshin.github.io` (`OWN_SITES`; amended 2026-12-18 at the owner's request: the portal build has no
  SDK), and only while `navigator.onLine !== false`. With `?nosdk=1`, the stub, the local SDK or another site, nothing is sent and only the
  local best (`save.stats.bestRunBank`) is shown. `?test=1&lb=on` forces the online paths for e2e against a mocked
  endpoint.
- Posting is the player's choice:
  - The Run Summary shows one line, "Post +N to the ranking? [Post] [Skip]", only for a run that banked coins while
    online.
  - Post opens the ranking panel with the nickname form next to the Top 10. The form remembers the last nickname
    (localStorage `haulerang.lb.nick`), shows a notice that only the nickname and score are saved, and has its own
    Skip.
  - Each run is posted or skipped at most once. State is keyed by the run's `Summary` object, so redraws, paid offers
    and returning from the panel never ask twice. A failed post is not retried.
  - There is no login and no automatic post.
- The READY bar gets a "Ranking" button that opens the Top 20 panel. Like the orders panel it is a menu and sends
  `gameplayStop`.
- Scores are computed on the client and can be forged. There is no server check, and none is attempted.
- The ranking code and its CSS are a lazy chunk (`src/ui/rankingEntry.ts`, `src/ui/leaderboard.css`), loaded after the
  first frame. It imports nothing from the entry chunk at runtime: the DOM helpers and the locale lookup are passed in.
  This keeps it inlinable in the single-file release. The READY button appears once the chunk has arrived.

## Consequences
- First `gameplayStart` is unchanged. With everything in the entry chunk, E25 rose from about 2.83 s to 2.93–3.01 s;
  the lazy chunk brought it back to 2.83–2.88 s. A read-only GET from a page origin returned 200, so CORS and the key
  work.
- E29 covers:
  - Offline: no request, local best only.
  - Online (mocked): Skip sends nothing; one POST with the right body; typing never reaches the game; the row is
    marked in the table.
  - Failure (HTTP 500, aborted GET): quiet fallback.
  - Fit at 800×450, mobile 800×450, 844×390 and 1920×1080.
- Unit tests in `tests/leaderboard.test.ts` cover cleaning, request shape, offline, timeout, non-2xx, bad JSON and the
  once-per-run ledger.
- On touch screens with the ranking question showing, the summary's "why" and "next goal" boxes share a row so the
  48 px buttons still fit a landscape phone.
- Other players' nicknames may use characters outside the bundled font subsets; those fall back to system fonts.

## Amendment 2026-12-30 — current ranking on READY (player feedback)
- READY shows a small card (`src/ui/RankingCard.ts`, in the same lazy chunk): the all-time Top 5, the local best and,
  when the remembered nickname is in the Top 20, its place. Nicknames are not accounts, so the match is by name only.
- The card makes the same Top 20 GET as the panel, under the same host rules, now without a button press: once when
  READY is shown and the 30 s cache has run out. One request at a time; after a failure nothing is asked again for 30 s;
  no timer refreshes it. Offline or failed, it shows the local best with no error text.
- Only the card's title is a button (it opens the panel). The rest is `pointer-events: none`, so a press on it throws.
- Tests: `tests/rankcard.test.ts`, e2e E36.

## Amendment 2026-12-31 — post the best run from READY (owner request)
- The READY card and the panel opened from READY have a big post button (online, best run > 0). It opens the same
  nickname form and posts `save.stats.bestRunBank` to the all-time board; still only after a typed nickname and Post.
- A score already posted to that board this session (from a summary or from READY) is not sent again. A failed
  best-run post can be retried. The card therefore has a second pressable element; the rest still lets presses through.
- Tests: `tests/rankcard.test.ts`, e2e E65.

## Amendment 2026-12-31 — single-throw records, two boards (owner request; replaces run totals)
Rankings no longer use a run's summed coins (`run.bank`, `stats.bestRunBank`). This supersedes what the sections above
and the Daily Run amendment say about scores, `mode` values and the "Post +N" wording.

| Board | `mode` | `wave` | score |
|---|---|---|---|
| Longest throw, all time | `haulerang_dist` | 0 | whole metres of `save.bestM` |
| Best coins from one throw | `haulerang_throw` | 0 | `save.stats.bestThrowCoins` |
| Longest throw, today's Daily Run | `haulerang_dist_daily` | UTC day number | the run's longest throw |

- Same table and columns. The old `default` / `daily` rows are neither read nor written, so the boards start empty.
- Distance counts every throw, caught or not (as `save.bestM` always has). Coins count caught throws only.
- The panel has **Distance (m) / Best Throw** tabs; Today / All time show for distance only. The READY card is distance.
- The summary asks about the run's longest throw, so it asks after any run while online, also one with no catch.
- The duplicate lock is per board and score (`BestPosts`).
- Tests: `tests/leaderboard.test.ts`, `tests/rankcard.test.ts`, e2e E29, E34, E36, E65, E66, E68.

## Amendment 2026-12-26 — Daily Run board (IMPROVEMENTS C3)
- A second board for the **Daily Run**: one run a day (READY "Daily Run" button after the coach, `save.daily.dailyRunDay`)
  whose throw seeds are `hash32('dailyRun', day, throwInRun)`, the same for every player that day.
- Rows use the same table, slug and columns: `mode 'daily'` (the value the owner's other games already use) and
  `wave` = the UTC day number (days since 1970-01-01). The all-time board now reads `mode=eq.default` only, so daily
  rows never mix into it; a daily board reads `mode=eq.daily&wave=eq.<day>`.
- Still SELECT/INSERT only, still `game_slug 'haulerang'`, still a POST only after a typed nickname and Post. A Daily
  Run's summary asks "Post +N to today's Daily Run ranking?" and posts to that day's board; every other run posts to
  the all-time board as before.
- The ranking panel gets **Today / All time** tabs (hidden while the post form is up). One cache entry per board.
- Tests: `tests/leaderboard.test.ts` (query shape per board, daily POST body), `tests/dailyrun.test.ts` (seeds, one try a
  day, summary board), e2e E34 (button, post to the daily board, tabs, fit at 1280×720, 844×390 and 390×844).
