// E8: the break walls (data/walls.ts) drawn as full-height columns, so they read as a barrier at any flight height
// (E1 lifts the blade far above the ground). Intact walls ahead, a heap of rubble where this throw smashed one.
// Only the visible slice is drawn (segments anchored to the world, so they scroll with the camera).
import { WALLS } from '../game/data/walls';
import type { WallDef } from '../game/data/types';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import type { Camera } from './Camera';

type Ctx = CanvasRenderingContext2D;
/** column width and pattern period at zoom 1 (logical px) */
const WALL_W = 46;
const SEG = 64;

export const WALL_COLORS: Record<WallDef['id'], string> = { fence: '#b07a45', clouds: '#ffffff', glass: '#9fe8ff' };

/** draw every wall on screen: `broken` = walls this throw has smashed (rubble), the rest stand */
export function drawWalls(c: Ctx, cam: Camera, broken: number, t: number): void {
  const groundY = cam.sy(0);
  WALLS.forEach((w, i) => {
    const x = cam.sx(w.atM * 10), hw = WALL_W * Math.max(0.5, cam.z) / 2;
    if (x < -hw - 60 || x > W + hw + 60) return;
    if (i < broken) { rubble(c, w.id, x, Math.min(groundY, H + 40), cam.z); return; }
    const top = 0, bottom = Math.min(groundY, H + 10), p = SEG * Math.max(0.5, cam.z);
    if (bottom <= top) return;
    const k0 = Math.floor((groundY - bottom) / p), k1 = Math.ceil((groundY - top) / p);
    c.save();
    if (w.id === 'fence') {
      c.fillStyle = '#8a5a2e'; c.fillRect(x - hw, top, hw * 2, bottom - top);
      c.fillStyle = '#b07a45'; c.fillRect(x - hw + 4, top, hw - 6, bottom - top); c.fillRect(x + 2, top, hw - 6, bottom - top);
      c.fillStyle = '#6e4423';
      for (let k = k0; k <= k1; k++) { const y = groundY - k * p; c.fillRect(x - hw - 6, y - 10, hw * 2 + 12, 12); }
    } else if (w.id === 'clouds') {
      c.fillStyle = 'rgba(255,255,255,0.92)';
      for (let k = k0; k <= k1; k++) {
        const y = groundY - k * p, o = (k % 2 ? 1 : -1) * hw * 0.35 + Math.sin(t * 1.5 + k) * 3;
        c.beginPath(); c.arc(x + o, y, hw * 0.95, 0, Math.PI * 2); c.arc(x - o * 0.6, y - p * 0.5, hw * 0.8, 0, Math.PI * 2); c.fill();
      }
      c.strokeStyle = 'rgba(160,190,220,0.6)'; c.lineWidth = 2; c.strokeRect(x - hw * 0.15, top, hw * 0.3, bottom - top);
    } else {
      c.fillStyle = 'rgba(159,232,255,0.42)'; c.fillRect(x - hw, top, hw * 2, bottom - top);
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 3; c.strokeRect(x - hw, top - 4, hw * 2, bottom - top + 4);
      c.lineWidth = 2;
      for (let k = k0; k <= k1; k++) { const y = groundY - k * p; c.beginPath(); c.moveTo(x - hw + 6, y); c.lineTo(x + hw - 6, y - p * 0.6); c.stroke(); }
    }
    c.restore();
  });
}

function rubble(c: Ctx, id: WallDef['id'], x: number, groundY: number, z: number): void {
  const s = Math.max(0.5, z);
  c.save();
  for (let i = 0; i < 7; i++) {
    const dx = (i - 3) * 13 * s, h = (8 + ((i * 37) % 11)) * s;
    c.fillStyle = id === 'fence' ? (i % 2 ? '#8a5a2e' : '#b07a45') : id === 'clouds' ? 'rgba(255,255,255,0.85)' : 'rgba(190,240,255,0.8)';
    c.save(); c.translate(x + dx, groundY - h / 2); c.rotate((i - 3) * 0.4);
    if (id === 'clouds') { c.beginPath(); c.arc(0, 0, h * 0.7, 0, Math.PI * 2); c.fill(); } else c.fillRect(-h * 0.8, -h / 2, h * 1.6, h);
    c.restore();
  }
  c.restore();
}
