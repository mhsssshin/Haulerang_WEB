// Balance bots entry (bundled by tests/balance.mjs, run in worker threads): careers per (profile, seed), plus the
// "safe throw" sweep of BALANCE §7.
import { runCareer, type Career } from './bots/career';
import { casual } from './bots/casual';
import { reasonable, ads } from './bots/reasonable';
import { skilled } from './bots/skilled';
import { createThrow, stepThrow, isOver, throwResult } from '../src/game/sim/Flight';
import { ticksToHand } from '../src/game/sim/Catch';
import type { Policy } from './bots/policy';
import type { TickInput } from '../src/game/data/types';

export const PROFILES: Readonly<Record<string, Policy>> = {
  casual, reasonable, skilled, ads, noAds: { ...reasonable, name: 'noAds' },
};
export function career(profile: string, seed: number): Career {
  const p = PROFILES[profile];
  if (!p) throw new Error(`unknown profile ${profile}`);
  return runCareer(p, seed);
}

/** BALANCE §7 "safe throw": each Arm level with Twist ≥ round(arm × 10/12), no haul, no stretch, the strongest slot line
 *  (E13: 7 7 7, × 1.35 — stricter than the old full pull × 1.15) → caught GOOD */
export function safeThrows(): Array<{ arm: number; twist: number; caught: boolean; quality: string | null }> {
  const IDLE: TickInput = { pressed: false, released: false, down: false };
  const out: Array<{ arm: number; twist: number; caught: boolean; quality: string | null }> = [];
  for (let arm = 0; arm <= 16; arm++) {
    const twist = Math.round(arm * 10 / 12);
    const st = createThrow(1, { levels: { arm, twist, aerofoil: 0, grip: 0, snag: 0, counterweight: 0 }, model: 'woodie', streak: 0, tailwind: false, windOfDay: 'calm', relics: [], bestM: 0, throwIndex: 50, assistSetting: false }, { world: false, reels: ['seven', 'seven', 'seven'] });
    stepThrow(st, { pressed: true, released: true, down: false });
    while (st.phase === 'WINDUP') stepThrow(st, IDLE);
    let pressed = false, n = 0;
    while (!isOver(st) && n++ < 6000) {
      const tth = st.phase === 'RETURN' ? ticksToHand(st) : Infinity;
      if (!pressed && tth <= 0.5) { pressed = true; stepThrow(st, { pressed: true, released: true, down: false }); } else stepThrow(st, IDLE);
    }
    const r = throwResult(st);
    out.push({ arm, twist, caught: r.caught, quality: r.quality ?? null });
  }
  return out;
}
