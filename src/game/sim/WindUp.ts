// Wind-up (PRD §5.3, BALANCE §2): power is a triangle wave over windPeriodTicks (0 → 1 in half a period → 0).
import { TUNING } from '../data/tuning';
import type { ResolvedStats } from './types';

/** Power after `windTicks` ticks of holding. */
export function power(windTicks: number): number {
  const period = TUNING.windPeriodTicks, half = period / 2;
  const k = ((Math.floor(windTicks) % period) + period) % period;
  return k <= half ? k / half : (period - k) / half;
}
export function isPerfect(p: number): boolean { return p >= TUNING.perfectThreshold; }
export function spinAtLaunch(p: number): number { return TUNING.s0Base + TUNING.s0PerPower * p; }
/** v0 = armSpeed × (0.45 + 0.55·p) × perfect × streak × model.armMul × tailwind × windOfDay.v0Mul */
export function launchSpeed(st: ResolvedStats, p: number): number {
  return st.armSpeed * (TUNING.minPowerFrac + (1 - TUNING.minPowerFrac) * p) * (isPerfect(p) ? TUNING.perfectMul : 1)
    * st.streakMul * st.armMul * st.v0Mul;
}
