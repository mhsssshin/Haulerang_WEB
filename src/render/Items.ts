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
  if (kind === 'star') { goldStar(c, x, y, r * 1.25); return; }
  if (kind === 'comet') { comet(c, x, y, r); return; }
  if (kind === 'planetGem') { planetGem(c, x, y, r); return; }
  const s = SPRITE[kind];
  if (s) sprite(c, s, x, y, r * (TALL[kind] ?? 2));
}

/** E5: a fat gold star with a shine (procedural: no atlas change) */
function goldStar(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.48 : r, a = i * Math.PI / 5 - Math.PI / 2; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = Math.max(2, r * 0.14); c.strokeStyle = '#b8770f'; c.lineJoin = 'round'; c.stroke(); c.lineJoin = 'miter';
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(x - r * 0.22, y - r * 0.25, r * 0.18, r * 0.1, -0.6, 0, Math.PI * 2); c.fill();
}
/** E5: an icy comet with a streaming tail (points back along −x) */
function comet(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const g = c.createLinearGradient(x, y, x - r * 4.5, y + r * 1.2);
  g.addColorStop(0, 'rgba(170,230,255,0.9)'); g.addColorStop(1, 'rgba(120,160,255,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(x, y - r * 0.8); c.lineTo(x - r * 4.5, y + r * 1.2); c.lineTo(x, y + r * 0.8); c.closePath(); c.fill();
  c.fillStyle = '#dff6ff'; c.strokeStyle = '#4a8ad8'; c.lineWidth = Math.max(2, r * 0.12);
  c.beginPath(); c.arc(x, y, r * 0.85, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.25, 0, Math.PI * 2); c.fill();
}

/** IMPROVEMENTS E17: a planet gem — a faceted violet jewel with a little ring (procedural: no atlas change) */
function planetGem(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.save(); c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,220,150,0.9)'; c.lineWidth = Math.max(2, r * 0.16);
  c.beginPath(); c.ellipse(x, y, r * 1.35, r * 0.42, -0.35, Math.PI * 0.95, Math.PI * 2.05); c.stroke(); // the ring behind
  c.fillStyle = '#a66bff'; c.strokeStyle = '#4a2390'; c.lineWidth = Math.max(2, r * 0.13);
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.82, y - r * 0.2); c.lineTo(x + r * 0.5, y + r * 0.85); c.lineTo(x - r * 0.5, y + r * 0.85); c.lineTo(x - r * 0.82, y - r * 0.2); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#d9b8ff'; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.32, y - r * 0.2); c.lineTo(x - r * 0.32, y - r * 0.2); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.35, r * 0.16, r * 0.08, -0.6, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,220,150,0.9)'; c.lineWidth = Math.max(2, r * 0.16);
  c.beginPath(); c.ellipse(x, y, r * 1.35, r * 0.42, -0.35, Math.PI * 0.05, Math.PI * 0.95); c.stroke(); // the ring in front
  c.restore();
}

/** soft warm light behind pickups: lifts them off leaves and grass */
export function halo(c: CanvasRenderingContext2D, x: number, y: number, r: number, a = 1): void {
  c.globalAlpha = a; sprite(c, 'glow', x, y, r * 2); c.globalAlpha = 1;
}
