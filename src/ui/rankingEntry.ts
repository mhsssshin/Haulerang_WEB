// Lazy chunk for the optional ranking (ADR 0004): loaded after boot, so the first throw never waits for it (E25).
// Everything it needs from the entry chunk is passed in; it imports only modules no one else imports at runtime
// (the single-file release inlines lazy chunks that have a default export and no imports, scripts/zip_release.mjs).
import { Leaderboard, browserLbHost, loadNick, storeNick } from '../leaderboard';
import { RankingUi, type RankingHost } from './Leaderboard';
import { RankingCard, type RankingCardHost } from './RankingCard';
import css from './leaderboard.css?raw';

export interface RankingBoot extends Omit<RankingHost, 'lb' | 'loadNick' | 'storeNick' | 'bestChanged'>, Pick<RankingCardHost, 'openRanking'> {
  sdk: { env: string; offline: boolean };
  /** `?test=1&lb=on`: online paths against a mocked endpoint */
  force: boolean;
}

function createRanking(b: RankingBoot): { ui: RankingUi; lb: Leaderboard; card: RankingCard } {
  const style = document.createElement('style'); style.id = 'rankCss'; style.textContent = css;
  document.head.appendChild(style);
  const lb = new Leaderboard(browserLbHost(b.sdk, b.force));
  let card: RankingCard | null = null;
  const ui = new RankingUi({ ...b, lb, loadNick, storeNick, bestChanged: () => card?.redraw() });
  card = new RankingCard({ ...b, lb, loadNick, now: () => performance.now(), bestState: (m) => ui.bestState(m ?? 'dist') });
  return { ui, lb, card };
}
export default createRanking;
