// Wind-of-the-day goal (IMPROVEMENTS C3, PRD §10): one line under today's wind — "catch 5", "3 in a row", "haul 4 in one
// catch" — paid once per UTC day. Progress lives in save.daily.windGoal and resets with the day. Pure over plain data.
import { WIND_OF_DAY, WIND_GOAL_MIN, WIND_GOAL_REWARD_FRACTION } from '../data/windOfDay';
import { cheapestNext } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';
import type { ThrowResult, WindGoalDef } from '../data/types';
import type { WindOfDayIdT } from '../data/ids';

type WindGoalState = SaveV1['daily']['windGoal'];

export function windGoalOf(wind: WindOfDayIdT): WindGoalDef { return WIND_OF_DAY[wind].goal; }

/** a new UTC day → progress 0, not done. True when it changed. */
export function ensureWindGoalDay(g: WindGoalState, day: string): boolean {
  if (g.day === day) return false;
  g.day = day; g.progress = 0; g.done = false;
  return true;
}

/** progress from one finished throw (streak = catches in a row this run, including this one); true when it just got done */
export function applyWindGoalThrow(g: WindGoalState, wind: WindOfDayIdT, r: ThrowResult, streak: number): boolean {
  if (g.done) return false;
  const d = windGoalOf(wind);
  let p = g.progress;
  switch (d.metric) {
    case 'catches': if (r.caught) p += 1; break;
    case 'streak': p = Math.max(p, r.caught ? streak : 0); break;
    case 'itemsOneThrow': if (r.caught) p = Math.max(p, r.haul.length); break;
  }
  g.progress = Math.min(p, d.target);
  if (g.progress >= d.target) { g.done = true; return true; }
  return false;
}

export function windGoalCoins(s: Pick<SaveV1, 'upgrades'>): number {
  return Math.max(WIND_GOAL_MIN, Math.round(WIND_GOAL_REWARD_FRACTION * (cheapestNext(s.upgrades) ?? 250)));
}

/** C3: what the READY goal card shows for today's wind goal (a stale day reads as fresh) */
export function windGoalView(s: Pick<SaveV1, 'daily' | 'upgrades'>, wind: WindOfDayIdT, day: string): { def: WindGoalDef; progress: number; done: boolean; coins: number } {
  const g = s.daily.windGoal, fresh = g.day === day;
  return { def: windGoalOf(wind), progress: fresh ? g.progress : 0, done: fresh && g.done, coins: windGoalCoins(s) };
}
