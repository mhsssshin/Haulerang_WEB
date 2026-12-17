// World objects (the same painted sprites as the haul stack). Draws the sim's active pool (read-only).
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import type { Spawn } from '../game/sim/ChunkSpawner';
import type { Camera } from './Camera';
import { drawItem, halo } from './Items';

const UPDRAFT = '#7ec8ff', KITE = '#ff8fb1', GUST = 'rgba(200,230,255,0.25)';

export function drawObjects(c: CanvasRenderingContext2D, cam: Camera, objs: readonly Spawn[], t: number): void {
  const k = Math.max(0.55, cam.z);
  for (const o of objs) {
    const x = cam.sx(o.x);
    if (x < -120 || x > W + 120) continue;
    if (o.kind === 'relic') {
      // a post with the relic on top, glowing so it reads at any zoom
      const gy = cam.sy(0), y = cam.sy(o.y), r = Math.max(18, o.r * cam.z * 1.2);
      c.lineCap = 'round';
      c.strokeStyle = '#6e4423'; c.lineWidth = 9; c.beginPath(); c.moveTo(x, gy + 2); c.lineTo(x, y); c.stroke();
      c.strokeStyle = '#b57b45'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 2, gy + 1); c.lineTo(x - 2, y); c.stroke();
      c.lineCap = 'butt';
      halo(c, x, y, r * (2.5 + 0.2 * Math.sin(t * 4)));
      drawItem(c, 'relic', x, y, r);
      continue;
    }
    if (o.band) {
      c.fillStyle = GUST; c.fillRect(x - o.r * cam.z, 0, o.r * 2 * cam.z, H);
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3;
      for (let i = 0; i < 4; i++) { // drifting arrows show the impulse direction
        const yy = ((i * 180 + t * 90 * o.gustSign) % H + H) % H, d = -o.gustSign * 12;
        c.beginPath(); c.moveTo(x - 10, yy - d); c.lineTo(x, yy + d); c.lineTo(x + 10, yy - d); c.stroke();
      }
      continue;
    }
    const y = cam.sy(o.y), r = o.r * k;
    if (o.kind === 'apple' || o.kind === 'pear' || o.kind === 'melon' || o.kind === 'gem' || o.kind === 'goldenAcorn') {
      halo(c, x, y, r * 1.9, 0.8);
      drawItem(c, o.kind, x, y, r);
      continue;
    }
    if (o.kind === 'dandelionCloud') { drawItem(c, o.kind, x, y, r * 1.5); continue; }
    if (o.kind === 'whirlFeather') { c.save(); c.translate(x, y); c.rotate(0.6 + Math.sin(t * 3) * 0.2); drawItem(c, o.kind, 0, 0, r); c.restore(); continue; }
    c.beginPath();
    switch (o.kind) {
      case 'updraftRing':
        c.lineWidth = 12; c.strokeStyle = 'rgba(126,200,255,0.3)'; c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.lineWidth = 5; c.strokeStyle = UPDRAFT; c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
        break;
      case 'kiteString': c.lineWidth = 3; c.strokeStyle = KITE; c.moveTo(x - r, y + r * 2); c.quadraticCurveTo(x, y, x + r, y - r * 2); c.stroke(); break;
      default: break;
    }
  }
}
