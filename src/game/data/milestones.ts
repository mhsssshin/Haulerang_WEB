// Distance markers between relic 1 (95 m) and relic 2 (290 m) (IMPROVEMENTS B1, BALANCE §4.5): the 17-minute stretch
// without a goal is cut into ~2–3-minute steps. Paid once, the first time a caught throw passes the marker (bestM crosses
// it), so no save field is needed. Coins ≈ one meadow throw each: a nudge, not a shortcut (balance 19/19).
import type { MilestoneDef } from './types';

export const MILESTONES: readonly MilestoneDef[] = [
  { atM: 150, coins: 60 },
  { atM: 200, coins: 90 },
  { atM: 250, coins: 120 },
];
