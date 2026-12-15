import { test, eq } from './lib/t';
import { newAdSession, fetchEligible, fetchAdCooldownSec, summaryOffer, midgameAllowed, onRunEnd, onOfferShown, onFetchAdPaid } from '../src/game/meta/AdRules';

test('ad rules: Fetch threshold max(60, 0.25 × cheapest next); cooldown 300 s after the first Fetch ad of a session', () => {
  eq([fetchEligible(59, 30), fetchEligible(60, 30), fetchEligible(60, 400), fetchEligible(100, 400), fetchEligible(100, null)], [false, true, false, true, true]);
  const s = newAdSession(0, false);
  eq(fetchAdCooldownSec(s, 5000), 0, 'first per session: ready');
  onFetchAdPaid(s, 10_000);
  eq([fetchAdCooldownSec(s, 10_000), fetchAdCooldownSec(s, 10_000 + 1), fetchAdCooldownSec(s, 309_000), fetchAdCooldownSec(s, 310_000)], [300, 300, 1, 0]);
});

test('ad rules: one offer per summary — Fetch first; Double Run only without Fetch, run bank ≥ 100, not within 2 runs of the last offer', () => {
  const s = newAdSession(0, false);
  const offers: string[] = [];
  const runs: Array<[number, number]> = [[200, 50], [10, 150], [10, 150], [10, 150], [10, 150], [10, 99], [80, 500], [10, 150]];
  for (const [dropped, runBank] of runs) {
    onRunEnd(s);
    const o = summaryOffer(s, { dropped, runBank, cheapestNext: 30 });
    onOfferShown(s, o); offers.push(o ?? '-');
  }
  eq(offers, ['fetch', 'doubleRun', '-', '-', 'doubleRun', '-', 'fetch', 'doubleRun'], 'at most one Double Run per 3 runs (runs 2, 5, 8)');
});

test('ad rules: midgame only ≥ 180 s into the session, from run 3 in a first session, never on a summary with Fetch', () => {
  const first = newAdSession(0, true), later = newAdSession(0, false);
  const rows: boolean[] = [];
  onRunEnd(first); onRunEnd(later);
  rows.push(midgameAllowed(first, 200_000, null), midgameAllowed(later, 200_000, null), midgameAllowed(later, 179_000, null), midgameAllowed(later, 200_000, 'fetch'), midgameAllowed(later, 200_000, 'doubleRun'));
  onRunEnd(first); rows.push(midgameAllowed(first, 200_000, null));
  onRunEnd(first); rows.push(midgameAllowed(first, 200_000, null), midgameAllowed(first, 100_000, null), midgameAllowed(first, 200_000, 'fetch'));
  eq(rows, [false, true, false, false, true, false, true, false, false]);
});
