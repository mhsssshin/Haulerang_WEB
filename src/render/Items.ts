// Item sprites shared by the world objects and the haul stack on the blade (PRD §14: recognisable at 120 px / 821×462).
import type { ObjectKind } from '../game/data/types';
import { sprite } from './Art';
import type { SpriteName } from './atlas';

const SPRITE: Partial<Record<ObjectKind, SpriteName>> = {
  apple: 'apple', pear: 'pear', melon: 'melon', gem: 'gem', goldenAcorn: 'acorn', relic: 'star', whirlFeather: 'feather', dandelionCloud: 'dandelion',
};
/** sprite height for radius 1 */
const TALL: Partial<Record<ObjectKind, number>> = { apple: 2.3, pear: 2.5, melon: 2.05, gem: 2.1, goldenAcorn: 2.3, relic: 2.4, whirlFeather: 2.4, dandelionCloud: 1.7 };

/** Draw a haul/relic item centred at (x, y) with radius r (screen px). */
export function drawItem(c: CanvasRenderingContext2D, kind: ObjectKind, x: number, y: number, r: number): void {
  const s = SPRITE[kind];
  if (s) sprite(c, s, x, y, r * (TALL[kind] ?? 2));
}

/** soft warm light behind pickups: lifts them off leaves and grass */
export function halo(c: CanvasRenderingContext2D, x: number, y: number, r: number, a = 1): void {
  c.globalAlpha = a; sprite(c, 'glow', x, y, r * 2); c.globalAlpha = 1;
}
