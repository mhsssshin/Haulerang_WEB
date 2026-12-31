// Today's distance record (2026-12-30 feedback: a reason to come back tomorrow). UTC day keys, saved locally; the
// record of the last day played before today is the one to beat. Works beside the Daily Run: every throw counts.
import { dayNumber } from './Daily';

export interface DistanceRecord {
  /** the UTC day bestM belongs to (null = no throw yet) */
  day: string | null; bestM: number;
  /** the last day played before `day`, and its best */
  prevDay: string | null; prevM: number;
}
export function newDistanceRecord(): DistanceRecord { return { day: null, bestM: 0, prevDay: null, prevM: 0 }; }

export interface DistanceView {
  todayM: number;
  /** 0 = no earlier day to beat */
  prevM: number;
  /** the earlier day was exactly yesterday */
  yesterday: boolean;
  /** today is past it */
  beaten: boolean;
}

/** the record as seen on `day` (read only: a stored older day is the one to beat). A clock moved back keeps it. */
export function distanceView(r: DistanceRecord, day: string): DistanceView {
  const older = r.day !== null && dayNumber(day) > dayNumber(r.day);
  const todayM = older ? 0 : r.bestM, prevM = older ? r.bestM : r.prevM, prevDay = older ? r.day : r.prevDay;
  return { todayM, prevM, yesterday: prevDay !== null && dayNumber(day) - dayNumber(prevDay) === 1, beaten: prevM > 0 && todayM > prevM };
}

/** one finished throw, caught or not */
export function recordDistance(r: DistanceRecord, day: string, m: number): void {
  if (r.day === null) r.day = day;
  else if (dayNumber(day) > dayNumber(r.day)) { r.prevDay = r.day; r.prevM = r.bestM; r.day = day; r.bestM = 0; }
  r.bestM = Math.max(r.bestM, m);
}
