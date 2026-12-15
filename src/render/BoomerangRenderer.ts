// The boomerang (PRD §14): a bold V in the model colours, spin blur by s, wobble by sag. Size never drops below a
// readable screen size when the camera zooms out.
import { MODELS } from '../game/data/models';
import type { ModelId } from '../game/data/ids';
import type { ObjectKind } from '../game/data/types';
import { drawItem } from './Items';

/** items drawn on the blade; beyond this a "+N" tag (PRD §14) */
export const STACK_MAX = 12;

const OUT = '#2f2338';

function vPath(c: CanvasRenderingContext2D, r: number): void {
  // two rounded arms meeting at the elbow (origin), ~100° apart
  c.beginPath();
  c.moveTo(-r * 0.18, -r * 0.22);
  c.quadraticCurveTo(-r * 0.62, -r * 0.62, -r * 1.02, -r * 0.18);
  c.quadraticCurveTo(-r * 1.08, r * 0.08, -r * 0.82, r * 0.02);
  c.quadraticCurveTo(-r * 0.48, -r * 0.18, r * 0.05, r * 0.2);
  c.quadraticCurveTo(r * 0.5, -r * 0.1, r * 0.84, r * 0.06);
  c.quadraticCurveTo(r * 1.1, r * 0.08, r * 1.02, -r * 0.18);
  c.quadraticCurveTo(r * 0.64, -r * 0.6, -r * 0.18, -r * 0.22);
  c.closePath();
}

export function drawBoomerang(c: CanvasRenderingContext2D, x: number, y: number, angle: number, opts: { z: number; s: number; sagPx: number; model: ModelId; t: number; haul?: readonly ObjectKind[] }): void {
  const pal = MODELS[opts.model].palette;
  const n = opts.haul?.length ?? 0;
  // never below a readable size; a loaded blade is drawn bigger so its stack reads at 821×462
  const r = Math.max(n > 0 ? 34 : 24, 36 * opts.z);
  const wob = Math.min(14, opts.sagPx * 0.08) * Math.sin(opts.t * 9);
  c.save();
  c.translate(x, y + wob);
  c.lineJoin = 'round';
  // spin blur: trailing ghosts, more and stronger when spinning fast
  const ghosts = opts.s > 0.6 ? 3 : opts.s > 0.3 ? 2 : 1;
  for (let i = ghosts; i >= 1; i--) {
    c.save(); c.rotate(angle - i * 0.42 * opts.s); c.globalAlpha = 0.16 * opts.s;
    vPath(c, r); c.fillStyle = pal.body; c.fill(); c.restore();
  }
  c.rotate(angle);
  vPath(c, r);
  c.fillStyle = pal.body; c.fill();
  c.lineWidth = Math.max(3, r * 0.14); c.strokeStyle = OUT; c.stroke();
  c.fillStyle = pal.edge; c.beginPath(); c.arc(0, -r * 0.02, r * 0.13, 0, Math.PI * 2); c.fill();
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
    c.font = `800 ${Math.max(22, r * 0.7)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(label).width + 16, tx = x + r * 2.3, ty = y + wob - r * 1.7;
    c.fillStyle = '#2f2338'; c.beginPath(); c.roundRect(tx - w / 2, ty - 16, w, 32, 16); c.fill();
    c.fillStyle = '#fff'; c.fillText(label, tx, ty + 1);
  }
}
