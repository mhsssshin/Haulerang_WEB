// UPU benchmark 2 (2026-12-30): the whole journey as nine stages on a bar at the top of the screen. The borders are
// the game's own distance marks: the five relics, the first marker (B1), the glass wall (E8) and two midpoints of the
// long late gaps. 100 % = the last relic (2,450 m). Distance, not the drawn altitude tiers of data/altitude.
import { RELIC_ORDER } from './biomes';
import { MILESTONES } from './milestones';
import { WALLS } from './walls';

const relic = (i: number): number => RELIC_ORDER[i]?.atM ?? 0;

/** stage i runs from JOURNEY_MARKS_M[i] to [i + 1] (metres) */
export const JOURNEY_MARKS_M: readonly number[] = [
  0, relic(0), MILESTONES[0]?.atM ?? 150, relic(1), WALLS[2]?.atM ?? 500, relic(2), 1000, relic(3), 1900, relic(4),
];
export const JOURNEY_STAGES = JOURNEY_MARKS_M.length - 1;
