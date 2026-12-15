// Daily basket and login streak (PRD §10, BALANCE §5): once per UTC day; coins = Economy.basketCoins
// (round(0.6 × cheapest next × (1 + 0.1 × min(loginStreak, 6)))). The 7-cell strip is lenient: each
// missed day costs one cell instead of a reset. Day keys are 'YYYY-MM-DD' (UTC), injected by the shell.
import { basketCoins } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';

type Daily = SaveV1['daily'];
export const STRIP_DAYS = 7;

/** days since 1970-01-01 of a valid day key (days_from_civil) */
export function dayNumber(key: string): number {
  const [y0, m, d] = key.split('-').map(Number) as [number, number, number];
  const y = m <= 2 ? y0 - 1 : y0;
  const era = Math.floor(y / 400), yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** a visit on `day`: yesterday → +1; a gap of g missed days → −g (lenient), then +1 for today; same day → no change */
export function visitDay(d: Daily, day: string): boolean {
  if (d.lastSeenDay === day) return false;
  if (d.lastSeenDay === null) d.loginStreak = 1;
  else {
    const gap = dayNumber(day) - dayNumber(d.lastSeenDay);
    if (gap <= 0) return false;                       // clock moved back: keep everything
    d.loginStreak = Math.min(STRIP_DAYS, Math.max(0, d.loginStreak - (gap - 1)) + 1);
  }
  d.lastSeenDay = day;
  return true;
}

export function basketClaimable(d: Daily, day: string): boolean { return d.lastBasketDay !== day; }

/** claim today's basket (mul 1 or 2 after a finished rewarded ad); 0 if already claimed today */
export function claimBasket(s: SaveV1, day: string, mul: 1 | 2): number {
  if (!basketClaimable(s.daily, day)) return 0;
  const c = basketCoins(s.upgrades, s.daily.loginStreak) * mul;
  s.coins += c; s.daily.lastBasketDay = day;
  return c;
}
