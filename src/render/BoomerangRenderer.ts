// The boomerang (PRD §14): a bold V in the model colours, spin blur by s, wobble by sag. Size never drops below a
// readable screen size when the camera zooms out.
import { MODELS } from '../game/data/models';
import type { ModelId } from '../game/data/ids';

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

export function drawBoomerang(c: CanvasRenderingContext2D, x: number, y: number, angle: number, opts: { z: number; s: number; sagPx: number; model: ModelId; t: number }): void {
  const pal = MODELS[opts.model].palette;
  const r = Math.max(24, 36 * opts.z);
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
}
