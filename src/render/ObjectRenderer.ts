// World objects (art pass: the same lit item icons as the haul stack). Draws the sim's active pool (read-only).
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import type { Spawn } from '../game/sim/ChunkSpawner';
import type { Camera } from './Camera';
import { drawItem, relicStar } from './Items';

const OUT = '#2f2338';
const FILL: Record<Spawn['kind'], string> = {
  apple: '#e2493c', pear: '#b9d44a', melon: '#4fae5a', gem: '#56d6f0', goldenAcorn: '#f2b730',
  whirlFeather: '#ffffff', updraftRing: '#7ec8ff', dandelionCloud: '#f4f1e8', kiteString: '#ff8fb1', gustZone: 'rgba(200,230,255,0.25)', relic: '#ffd23f',
};

export function drawObjects(c: CanvasRenderingContext2D, cam: Camera, objs: readonly Spawn[], t: number): void {
  const k = Math.max(0.55, cam.z);
  for (const o of objs) {
    const x = cam.sx(o.x);
    if (x < -120 || x > W + 120) continue;
    if (o.kind === 'relic') {
      // a post with the relic on top, glowing so it reads at any zoom
      const gy = cam.sy(0), y = cam.sy(o.y), r = Math.max(18, o.r * cam.z * 1.2);
      c.strokeStyle = '#5a3d2b'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, y); c.stroke();
      c.fillStyle = `rgba(255,225,120,${0.35 + 0.15 * Math.sin(t * 4)})`; c.beginPath(); c.arc(x, y, r * 1.9, 0, Math.PI * 2); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 4;
      relicStar(c, x, y, r);
      continue;
    }
    if (o.band) {
      c.fillStyle = FILL.gustZone; c.fillRect(x - o.r * cam.z, 0, o.r * 2 * cam.z, H);
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3;
      for (let i = 0; i < 4; i++) { // drifting arrows show the impulse direction
        const yy = ((i * 180 + t * 90 * o.gustSign) % H + H) % H, d = -o.gustSign * 12;
        c.beginPath(); c.moveTo(x - 10, yy - d); c.lineTo(x, yy + d); c.lineTo(x + 10, yy - d); c.stroke();
      }
      continue;
    }
    const y = cam.sy(o.y), r = o.r * k;
    if (o.kind === 'apple' || o.kind === 'pear' || o.kind === 'melon' || o.kind === 'gem' || o.kind === 'goldenAcorn') {
      // a soft drop shadow lifts the pickup off the sky, then the lit icon
      c.fillStyle = 'rgba(40,30,60,0.16)'; c.beginPath(); c.ellipse(x + r * 0.15, y + r * 1.05, r * 0.8, r * 0.22, 0, 0, Math.PI * 2); c.fill();
      drawItem(c, o.kind, x, y, r);
      continue;
    }
    c.lineWidth = 3; c.strokeStyle = OUT; c.fillStyle = FILL[o.kind];
    c.beginPath();
    switch (o.kind) {
      case 'updraftRing':
        c.lineWidth = 12; c.strokeStyle = 'rgba(126,200,255,0.3)'; c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.lineWidth = 5; c.strokeStyle = FILL.updraftRing; c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
        break;
      case 'kiteString': c.lineWidth = 3; c.strokeStyle = FILL.kiteString; c.moveTo(x - r, y + r * 2); c.quadraticCurveTo(x, y, x + r, y - r * 2); c.stroke(); break;
      case 'dandelionCloud':
        c.globalAlpha = 0.85; for (let i = 0; i < 5; i++) { c.moveTo(x + Math.cos(i * 1.26) * r * 0.5 + r * 0.5, y + Math.sin(i * 1.26) * r * 0.5); c.arc(x + Math.cos(i * 1.26) * r * 0.5, y + Math.sin(i * 1.26) * r * 0.5, r * 0.5, 0, Math.PI * 2); }
        c.fill(); c.globalAlpha = 1; break;
      case 'whirlFeather': c.ellipse(x, y, r * 0.45, r, 0.6 + Math.sin(t * 3) * 0.2, 0, Math.PI * 2); c.fill(); c.stroke(); break;
      default: c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }
}
