// Where a distance sits on the nine-stage journey (data/journey). Pure.
import { JOURNEY_MARKS_M, JOURNEY_STAGES } from '../data/journey';

export interface JourneyPos {
  /** 0..8 */
  stage: number;
  /** 0..1 inside the stage */
  frac: number;
  /** position along the bar in %, one decimal, rounded down (100 only at the end): every stage is 1/9 of the bar */
  pct: number;
}

export function journeyAt(m: number): JourneyPos {
  const d = Number.isFinite(m) ? Math.max(0, m) : 0;
  let stage = 0;
  while (stage < JOURNEY_STAGES - 1 && d >= (JOURNEY_MARKS_M[stage + 1] ?? Infinity)) stage++;
  const a = JOURNEY_MARKS_M[stage] ?? 0, b = JOURNEY_MARKS_M[stage + 1] ?? a + 1;
  const frac = Math.min(1, (d - a) / (b - a));
  return { stage, frac, pct: Math.floor(((stage + frac) / JOURNEY_STAGES) * 1000 + 1e-9) / 10 };
}
