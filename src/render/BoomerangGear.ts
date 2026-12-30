// The parts and evolution effects of data/gear, drawn as flat vector shapes on the painted blade. Coordinates are
// relative to the blade centre and turn with it: `under` goes behind the sprite, `over` on top.
import type { GearLook } from '../game/data/gear';
import type { ModelId } from '../game/data/ids';

type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];
const OUT = '#2f2338';
/** tips and elbow of each painted shape, as fractions of the sprite's width / height */
interface Shape { tips: readonly Pt[]; hub: Pt }
const CHEVRON: Shape = { tips: [[-0.4, 0.34], [0.4, 0.34]], hub: [0, -0.3] };
const STAR3: Shape = { tips: [[0, -0.42], [-0.42, 0.3], [0.42, 0.3]], hub: [0, 0.06] };
const SHAPES: Partial<Record<ModelId, Shape>> = {
  woodie: { tips: [[-0.4, 0.34], [0.4, 0.34]], hub: [0.18, -0.3] },
  triWing: STAR3,
  snowball: STAR3,
};
/** part colour by stage: the first install, then silver-blue, then gold */
const TIER = ['#ff7a45', '#8fe3ff', '#ffd23f'] as const;
const tierColor = (n: number): string => TIER[Math.max(0, Math.min(2, n - 1))] as string;
/** evolution stage 2..5 glow; from stage 4 it cycles through the last three */
const GLOW = ['255,210,63', '255,210,63', '126,224,255', '214,140,255', '255,120,200'] as const;

function dot(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.fillStyle = fill; c.strokeStyle = OUT; c.lineWidth = Math.max(1.5, r * 0.22);
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
}

/** glow (stage 2+) and the aerofoil's feather winglets */
export function drawGearUnder(c: Ctx, look: GearLook, model: ModelId, r: number, w: number, h: number, t: number): void {
  if (look.stage >= 2) {
    const R = r * (1.2 + 0.12 * look.stage);
    const rgb = look.stage >= 4 ? GLOW[(Math.floor(t * 4) % 3) + 2] : GLOW[look.stage - 1];
    const g = c.createRadialGradient(0, 0, r * 0.4, 0, 0, R);
    g.addColorStop(0, `rgba(${rgb},${(0.18 + 0.07 * look.stage).toFixed(2)})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
  }
  const n = look.parts.aerofoil;
  if (n === 0) return;
  for (const [fx, fy] of (SHAPES[model] ?? CHEVRON).tips) {
    const x = fx * w, y = fy * h, a = Math.atan2(y, x), len = r * (0.45 + 0.15 * n);
    for (let k = 0; k < n + 1; k++) {
      c.save(); c.translate(x, y); c.rotate(a - 0.55 + k * 0.38);
      c.fillStyle = n === 3 ? '#fff1a0' : '#ffffff'; c.strokeStyle = OUT; c.lineWidth = Math.max(1.5, r * 0.05);
      c.beginPath(); c.ellipse(len * 0.5, 0, len * 0.5, len * 0.14, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.restore();
    }
  }
}

/** arm bands, twist rings, snag hooks, grip wrap, counterweight, and the top stage's sparks */
export function drawGearOver(c: Ctx, look: GearLook, model: ModelId, r: number, w: number, h: number, t: number): void {
  const shape = SHAPES[model] ?? CHEVRON, p = look.parts;
  const hx = shape.hub[0] * w, hy = shape.hub[1] * h;
  c.lineCap = 'round';
  for (const [fx, fy] of shape.tips) {
    const x = fx * w, y = fy * h, a = Math.atan2(y - hy, x - hx);
    for (let k = 0; k < p.arm; k++) { // coloured bands round the arm, one per stage
      const bx = x - Math.cos(a) * r * (0.18 + 0.2 * k), by = y - Math.sin(a) * r * (0.18 + 0.2 * k), px = -Math.sin(a) * r * 0.22, py = Math.cos(a) * r * 0.22;
      c.strokeStyle = OUT; c.lineWidth = r * 0.17; c.beginPath(); c.moveTo(bx - px, by - py); c.lineTo(bx + px, by + py); c.stroke();
      c.strokeStyle = tierColor(p.arm); c.lineWidth = r * 0.1; c.stroke();
    }
    if (p.snag > 0) { // a hook under each tip
      c.strokeStyle = OUT; c.lineWidth = r * (0.12 + 0.02 * p.snag);
      c.beginPath(); c.arc(x, y + r * 0.2, r * (0.14 + 0.04 * p.snag), -Math.PI / 2, Math.PI); c.stroke();
      c.strokeStyle = p.snag === 3 ? '#ffd23f' : '#dfe6ee'; c.lineWidth *= 0.5; c.stroke();
    }
    if (p.twist > 0) { // spinning ring on the tip
      const rr = r * (0.13 + 0.045 * p.twist), s = t * 8;
      c.strokeStyle = tierColor(p.twist); c.lineWidth = r * 0.08;
      c.beginPath(); c.arc(x, y, rr, s, s + Math.PI * 1.4); c.stroke();
    }
  }
  const first = shape.tips[0] ?? [0, 0];
  for (let k = 0; k < (p.grip > 0 ? p.grip + 1 : 0); k++) { // leather wrap beside the elbow
    const q = 0.2 + 0.1 * k;
    dot(c, hx + (first[0] * w - hx) * q, hy + (first[1] * h - hy) * q, r * 0.1, p.grip === 3 ? '#d99400' : '#8a4b24');
  }
  if (p.counterweight > 0) {
    dot(c, hx, hy, r * (0.14 + 0.05 * p.counterweight), p.counterweight === 3 ? '#ffd23f' : '#9aa7b8');
    dot(c, hx, hy, r * 0.06, '#ffffff');
  }
  if (look.stage >= 5) for (let k = 0; k < 3; k++) {
    const a = t * 3 + (k * Math.PI * 2) / 3;
    dot(c, Math.cos(a) * r * 1.45, Math.sin(a) * r * 1.45, r * 0.11, '#fff6b8');
  }
  c.lineCap = 'butt';
}
