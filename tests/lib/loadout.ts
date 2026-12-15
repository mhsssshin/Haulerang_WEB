// Loadout / input helpers for sim tests.
import type { Loadout, TickInput } from '../../src/game/data/types';
import type { UpgradeId } from '../../src/game/data/ids';

export function loadout(over: Partial<Omit<Loadout, 'levels'>> & { levels?: Partial<Record<UpgradeId, number>> } = {}): Loadout {
  const { levels, ...rest } = over;
  return {
    levels: { arm: 0, twist: 0, aerofoil: 0, grip: 0, snag: 0, counterweight: 0, ...levels },
    model: 'woodie', streak: 0, tailwind: false, windOfDay: 'calm', relics: [], bestM: 0,
    throwIndex: 50, assistSetting: false, ...rest,
  };
}
export const IDLE: TickInput = { pressed: false, released: false, down: false };
export const HOLD: TickInput = { pressed: false, released: false, down: true };
export const PRESS: TickInput = { pressed: true, released: false, down: true };
export const RELEASE: TickInput = { pressed: false, released: true, down: false };
export const TAP: TickInput = { pressed: true, released: true, down: false };
