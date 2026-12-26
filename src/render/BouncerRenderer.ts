// E10: the ground bouncers of this throw (sim/Bouncers, keyed to the throw seed) — a cloud cushion or a fruit cart.
// A pad that just caught the blade squashes flat and springs back.
import { bouncerIn } from '../game/sim/Bouncers';
import { BOUNCER } from '../game/data/bouncers';
import { LOGICAL_W as W } from '../config';
import type { Camera } from './Camera';

type Ctx = CanvasRenderingContext2D;
/** seconds a pad squash-and-stretch lasts */
export const PAD_SQUASH_SEC = 0.45;

/** draw the pads on screen; `hit` = the pad that bounced the blade and how long ago (squash) */
export function drawBouncers(c: Ctx, cam: Camera, seed: number, hit: { x: number; age: number } | null): void {
  const groundY = cam.sy(0);
  if (groundY < -40) return;
  const c0 = Math.max(0, Math.floor(cam.x / 1000) - 2), c1 = Math.min(BOUNCER.lastChunk, c0 + 5);
  for (let k = c0; k <= c1; k++) {
    const b = bouncerIn(seed, k);
    if (!b) continue;
    const x = cam.sx(b.x), z = Math.max(0.45, cam.z), w = BOUNCER.widthPx * z;
    if (x < -w || x > W + w) continue;
    let sq = 1;
    if (hit && Math.abs(hit.x - b.x) < 1 && hit.age < PAD_SQUASH_SEC) { const f = hit.age / PAD_SQUASH_SEC; sq = 1 - 0.45 * Math.sin(f * Math.PI) * (1 - f) + 0.25 * Math.sin(f * Math.PI * 2) * (1 - f); }
    c.save(); c.translate(x, groundY); c.scale(1 + (1 - sq) * 0.5, sq);
    if (b.kind === 'cushion') {
      c.fillStyle = 'rgba(60,80,120,0.18)'; c.beginPath(); c.ellipse(0, 2, w * 0.55, 8 * z, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.strokeStyle = '#b9cbe6'; c.lineWidth = 3;
      c.beginPath(); c.arc(-w * 0.28, -22 * z, 24 * z, 0, Math.PI * 2); c.arc(0, -32 * z, 30 * z, 0, Math.PI * 2); c.arc(w * 0.28, -22 * z, 24 * z, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(0, -14 * z, w * 0.48, 16 * z, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    } else {
      c.fillStyle = '#3b2a1e'; for (const dx of [-w * 0.3, w * 0.3]) { c.beginPath(); c.arc(dx, -12 * z, 12 * z, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#b07a45'; c.strokeStyle = '#6e4423'; c.lineWidth = 3;
      c.beginPath(); c.rect(-w * 0.45, -44 * z, w * 0.9, 26 * z); c.fill(); c.stroke();
      const fruit = ['#e8473a', '#f2c13b', '#7ec850', '#e8473a', '#f28c28'];
      fruit.forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(-w * 0.32 + i * w * 0.16, -50 * z - (i % 2) * 8 * z, 11 * z, 0, Math.PI * 2); c.fill(); });
    }
    c.restore();
  }
}
