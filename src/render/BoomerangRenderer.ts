// The boomerang (PRD §14): a painted blade per model, spin blur by s, wobble by sag. Size never drops below a readable
// screen size when the camera zooms out.
import { FONT } from '../core/fonts';
import type { ModelId } from '../game/data/ids';
import type { ObjectKind } from '../game/data/types';
import { drawItem } from './Items';
import { sprite } from './Art';
import { FRAMES } from './atlas';
import { drawGearUnder, drawGearOver } from './BoomerangGear';
import type { GearLook } from '../game/data/gear';

/** items drawn on the blade; beyond this a "+N" tag (PRD §14) */
export const STACK_MAX = 12;

/** IMPROVEMENTS E16: blade radius = max(MIN, BASE × zoom) (was max(24, 36 × zoom)): with the haul in the E12 pocket the
 *  blade itself carries the flight, so it reads big at 844×390 and 1280×720 even fully zoomed out */
export const BLADE_BASE_PX = 56, BLADE_MIN_PX = 40;

/** `mul` scales after the readable floor (mega ×2, the twin 0.85, the glove), so it shows even fully zoomed out */
export function bladeRadius(z: number, mul = 1): number { return Math.max(BLADE_MIN_PX, BLADE_BASE_PX * z) * mul; }

export function drawBoomerang(c: CanvasRenderingContext2D, x: number, y: number, angle: number, opts: { z: number; s: number; sagPx: number; model: ModelId; t: number; haul?: readonly ObjectKind[]; aura?: number; mul?: number; gear?: GearLook }): void {
  const r = bladeRadius(opts.z, opts.mul);
  const wob = Math.min(14, opts.sagPx * 0.08) * Math.sin(opts.t * 9);
  c.save();
  c.translate(x, y + wob);
  c.lineJoin = 'round';
  if (opts.aura !== undefined && opts.aura > 0.02) { // E12: the pocket dimension's glow deepens with the load, flaring orange once it sags
    const a = Math.min(1.2, opts.aura), hot = a >= 1, R = r * (1.25 + 0.55 * a + (hot ? 0.08 * Math.sin(opts.t * 20) : 0));
    const g = c.createRadialGradient(0, 0, r * 0.3, 0, 0, R);
    g.addColorStop(0, hot ? 'rgba(255,170,60,0.55)' : `rgba(190,120,255,${(0.2 + 0.35 * a).toFixed(3)})`);
    g.addColorStop(1, hot ? 'rgba(255,80,40,0)' : 'rgba(120,60,220,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
  }
  const f = FRAMES[opts.model], bladeH = opts.model === 'triWing' ? r * 2.2 : r * 2.4 * f[3] / f[2];
  if (opts.gear) { c.save(); c.rotate(angle); drawGearUnder(c, opts.gear, opts.model, r, r * 2.4, bladeH, opts.t); c.restore(); }
  // spin blur: trailing ghosts, more and stronger when spinning fast
  const ghosts = opts.s > 0.6 ? 3 : opts.s > 0.3 ? 2 : 1;
  for (let i = ghosts; i >= 1; i--) {
    c.save(); c.rotate(angle - i * 0.42 * opts.s); c.globalAlpha = 0.2 * opts.s;
    sprite(c, opts.model, 0, 0, bladeH); c.restore();
  }
  // speed swoosh: a glowing arc trailing the spin, longer and brighter the faster it turns
  if (opts.s > 0.12) {
    c.lineCap = 'butt'; // segments abut: round caps would overlap into visible beads
    const span = 0.6 + 1.6 * opts.s, segs = 8;
    for (let k = 0; k < segs; k++) {
      const a0 = angle - span * (k + 1) / segs, a1 = angle - span * k / segs;
      c.strokeStyle = `rgba(255,240,190,${(0.5 * opts.s * (1 - k / segs)).toFixed(3)})`;
      c.lineWidth = r * (0.34 - k * 0.035);
      c.beginPath(); c.arc(0, 0, r * 0.98, a0 - 0.6, a1 - 0.6); c.stroke();
      c.beginPath(); c.arc(0, 0, r * 0.98, a0 + Math.PI - 0.6, a1 + Math.PI - 0.6); c.stroke();
    }
  }
  c.rotate(angle);
  sprite(c, opts.model, 0, 0, bladeH);
  if (opts.gear) drawGearOver(c, opts.gear, opts.model, r, r * 2.4, bladeH, opts.t);
  c.restore();
  // the haul stack (PRD §14): skewered along both arms — 3 per arm on the blade, a second layer above — positions turn
  // with the blade, the items stay upright so they read at 821×462; the relic is drawn larger
  const haul = opts.haul ?? [];
  const ir = Math.max(16, r * 0.42);
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let i = 0; i < Math.min(STACK_MAX, haul.length); i++) {
    const kind = haul[i] as ObjectKind;
    const side = i % 2 ? 1 : -1, j = Math.floor(i / 2) % 3, layer = Math.floor(i / 6);
    const lx = side * (r * 0.3 + j * ir * 1.45), ly = -ir * 0.6 - layer * ir * 1.5 - j * r * 0.05;
    drawItem(c, kind, x + lx * ca - ly * sa, y + wob + lx * sa + ly * ca, kind === 'relic' ? ir * 1.5 : ir);
  }
  if (haul.length > STACK_MAX) {
    // upright tag, never rotated, so the number stays readable
    const label = `+${haul.length - STACK_MAX}`;
    c.font = `800 ${Math.max(22, r * 0.7)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(label).width + 16, tx = x + r * 2.3, ty = y + wob - r * 1.7;
    c.fillStyle = '#2f2338'; c.beginPath(); c.roundRect(tx - w / 2, ty - 16, w, 32, 16); c.fill();
    c.fillStyle = '#fff'; c.fillText(label, tx, ty + 1);
  }
}
