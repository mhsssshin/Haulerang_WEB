// UTC day keys for the daily systems (ARCHITECTURE §1): a pure function of a timestamp, so it does not depend on the
// player's time zone. Computed with integer civil-date arithmetic (days since 1970-01-01 → y/m/d), no Date object.

const MS_PER_DAY = 86_400_000;
const pad = (n: number, w: number): string => String(n).padStart(w, '0');

/** 'YYYY-MM-DD' of the UTC day containing `ms` (milliseconds since the Unix epoch). */
export function dayKey(ms: number): string {
  const days = Math.floor(ms / MS_PER_DAY);
  // civil_from_days (proleptic Gregorian), valid for any day number
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

/** A valid 'YYYY-MM-DD' (real calendar date) or null. */
export function parseDayKey(s: string | null | undefined): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  if (m < 1 || m > 12 || d < 1) return null;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const len = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
  return d <= len ? s : null;
}

/** Today's key: the `?day=` override when allowed (test/QA builds) and valid, otherwise the UTC day of `nowMs`. */
export function resolveDayKey(nowMs: number, override: string | null, allowOverride: boolean): string {
  const o = allowOverride ? parseDayKey(override) : null;
  return o ?? dayKey(nowMs);
}
