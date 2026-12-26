// Daily basket and login streak (PRD §10, BALANCE §5): once per UTC day; coins = Economy.basketCoins
// (round(0.6 × cheapest next × (1 + 0.1 × min(loginStreak, 6)))). The 7-cell strip is lenient: each
// missed day costs one cell instead of a reset. Day keys are 'YYYY-MM-DD' (UTC), injected by the shell.
import { basketCoins } from './Economy';
import { STRIP_GIFTS } from '../data/dailyStrip';
import type { TrailId } from '../data/ids';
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

/** C2: the strip gift for a streak day (days 3 and 7), if any */
export function stripGift(streakDay: number): TrailId | null { return STRIP_GIFTS[streakDay] ?? null; }

/** claim today's basket (mul 1 or 2 after a finished rewarded ad); 0 if already claimed today. On a gift day (C2) the
 *  trail is unlocked too: `gift` says which (null when there is none or it was owned already). */
export function claimBasket(s: SaveV1, day: string, mul: 1 | 2): number { return claimBasketGift(s, day, mul).coins; }
export function claimBasketGift(s: SaveV1, day: string, mul: 1 | 2): { coins: number; gift: TrailId | null } {
  if (!basketClaimable(s.daily, day)) return { coins: 0, gift: null };
  const c = basketCoins(s.upgrades, s.daily.loginStreak) * mul;
  s.coins += c; s.daily.lastBasketDay = day;
  const g = stripGift(s.daily.loginStreak);
  const gift = g && !s.trails.owned.includes(g) ? g : null;
  if (gift) s.trails.owned.push(gift);
  return { coins: c, gift };
}

/** C2: what tomorrow's visit brings, for the summary line — shown on the first day (no basket claimed yet) and the day
 *  before a strip gift; null otherwise. Coins use today's upgrade levels (an estimate: buying changes the price base). */
export function tomorrowPreview(s: Pick<SaveV1, 'daily' | 'upgrades' | 'trails'>): { coins: number; day: number; gift: TrailId | null } | null {
  const day = Math.min(STRIP_DAYS, s.daily.loginStreak + 1);
  const g = stripGift(day), gift = g && !s.trails.owned.includes(g) ? g : null;
  if (s.daily.lastBasketDay !== null && !gift) return null;
  return { coins: basketCoins(s.upgrades, day), day, gift };
}
