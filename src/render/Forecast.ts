// Drawing of the forecast (read-only): the wind streams, the bird and the branch in the world with their warnings, and
// the little icons of the forecast popover (ui/WindBadge). Canvas only, no new images (bundle budget).
import { FONT } from '../core/fonts';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { TUNING } from '../game/data/tuning';
import { updraftColumnX, UPDRAFT_COLUMN_HALF_PX } from '../game/sim/Wind';
import { drawSeaStreams, drawColumnStreams, windStats } from './WindStreams';
import { obstacleY, type Obstacle } from '../game/sim/Obstacles';
import { OBSTACLE } from '../game/data/obstacles';
import type { DayWind, RouteMark } from '../game/sim/Forecast';
import { altY } from './Altitude';
import type { Camera } from './Camera';

type Ctx = CanvasRenderingContext2D;
type Dir = 'right' | 'left' | 'up';
const OUT = '#2f2338';
/** `n` chevrons in a row pointing `dir`, centred at (x, y), each of half-size s: dark edge under a bright core */
export function chevrons(c: Ctx, x: number, y: number, dir: Dir, n: number, s: number, color = '#fff'): void {
  windStats.chevrons++;
  c.save(); c.translate(x, y);
  if (dir === 'left') c.rotate(Math.PI); else if (dir === 'up') c.rotate(-Math.PI / 2);
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [col, lw] of [[OUT, s * 0.75], [color, s * 0.38]] as const) {
    c.strokeStyle = col; c.lineWidth = lw;
    for (let i = 0; i < n; i++) {
      const ox = (i - (n - 1) / 2) * s * 1.15;
      c.beginPath(); c.moveTo(ox - s * 0.45, -s * 0.8); c.lineTo(ox + s * 0.35, 0); c.lineTo(ox - s * 0.45, s * 0.8); c.stroke();
    }
  }
  c.restore();
}

/** a little bird seen side-on, flying left; it only passes by */
export function drawBird(c: Ctx, x: number, y: number, r: number, t: number): void {
  const flap = Math.sin(t * 12);
  c.save(); c.translate(x, y); c.lineWidth = Math.max(2, r * 0.12); c.strokeStyle = OUT; c.lineJoin = 'round';
  c.fillStyle = '#e8663c';
  c.beginPath(); c.moveTo(r * 0.6, 0); c.lineTo(r * 1.45, -r * 0.45); c.lineTo(r * 1.3, r * 0.25); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(0, 0, r, r * 0.68, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#ffd9b0'; c.beginPath(); c.ellipse(-r * 0.2, r * 0.26, r * 0.55, r * 0.3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffc12e'; c.beginPath(); c.moveTo(-r * 0.92, -r * 0.18); c.lineTo(-r * 1.45, 0); c.lineTo(-r * 0.9, r * 0.2); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(-r * 0.5, -r * 0.2, r * 0.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = OUT; c.beginPath(); c.arc(-r * 0.54, -r * 0.2, r * 0.1, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#b9442a'; c.beginPath(); c.moveTo(-r * 0.2, -r * 0.1); c.quadraticCurveTo(r * 0.2, -r * 1.3 * flap, r * 0.75, -r * 0.9 * flap); c.quadraticCurveTo(r * 0.45, -r * 0.1, r * 0.35, r * 0.05); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

/** a limb with leaves covering half-height `half`, on a thin trunk down to `groundY` */
export function drawBranch(c: Ctx, x: number, y: number, half: number, groundY: number): void {
  const w = Math.max(6, half * 0.18);
  c.save(); c.lineCap = 'round';
  for (const [col, lw] of [[OUT, w + 5], ['#8a5a2e', w]] as const) {
    c.strokeStyle = col; c.lineWidth = lw;
    c.beginPath(); c.moveTo(x + half * 0.9, groundY); c.quadraticCurveTo(x + half * 0.75, y + half, x + half * 0.7, y - half * 0.2); c.stroke();
    c.beginPath(); c.moveTo(x + half * 0.74, y + half * 0.2); c.quadraticCurveTo(x + half * 0.2, y + half * 0.1, x - half * 0.2, y); c.stroke();
    c.beginPath(); c.moveTo(x + half * 0.25, y + half * 0.1); c.lineTo(x, y - half * 0.65); c.moveTo(x + half * 0.2, y + half * 0.1); c.lineTo(x, y + half * 0.65); c.stroke();
  }
  c.strokeStyle = OUT; c.lineWidth = 2.5;
  // leaf tufts down the trunk: a tall tree, not a post (the crown may be above the screen)
  c.fillStyle = '#4f9c46';
  const step = Math.max(60, half * 1.6);
  for (let i = 1, ty = y + half + step; ty < groundY - 40 && i < 12; i++, ty += step) {
    c.beginPath(); c.ellipse(x + half * 0.75 + (i % 2 ? 1 : -1) * half * 0.22, ty, half * 0.24, half * 0.13, i % 2 ? -0.5 : 0.5, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  for (const [dx, dy, k] of [[0, -0.7, 0.34], [-0.28, 0, 0.32], [0.02, 0.68, 0.32], [0.3, -0.25, 0.24], [0.72, -0.35, 0.36]] as const) {
    c.fillStyle = dy < 0 ? '#6fbf4a' : '#4f9c46';
    c.beginPath(); c.arc(x + dx * half, y + dy * half, k * half, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  c.restore();
}

/** warning triangle with "!" */
function warnSign(c: Ctx, x: number, y: number, r: number): void {
  c.save(); c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = OUT; c.fillStyle = '#ffd23f';
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 1.1, y + r * 0.8); c.lineTo(x - r * 1.1, y + r * 0.8); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = OUT; c.fillRect(x - 2.5, y - r * 0.4, 5, r * 0.65); c.fillRect(x - 2.5, y + r * 0.4, 5, 5);
  c.restore();
}

function label(c: Ctx, text: string, x: number, y: number, fill = '#fff', px = 26): void {
  c.font = `800 ${px}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = 6; c.strokeStyle = OUT; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y);
}

/** the sea-wind streams on screen, and (before the throw) those of the updraft columns */
export function drawWindArrows(c: Ctx, cam: Camera, seed: number, columns: boolean, t: number): void {
  drawSeaStreams(c, cam, seed, t);
  if (!columns) return;
  const left = cam.x - W / 2 / cam.z, right = cam.x + W / 2 / cam.z;
  for (let i = Math.max(0, Math.floor(left / TUNING.chunkLengthPx)); i * TUNING.chunkLengthPx <= right; i++) {
    const col = updraftColumnX(seed, i);
    if (col !== null) drawColumnStreams(c, cam.sx(col), Math.max(38, UPDRAFT_COLUMN_HALF_PX * cam.z), 1, t, '#c9f6ff', 0.4);
  }
}

/** the obstacles themselves, each flagged while it is still ahead of the blade */
export function drawObstacles(c: Ctx, cam: Camera, obs: readonly Obstacle[], flightTicks: number, bladeX: number, t: number): void {
  for (const o of obs) {
    const x = cam.sx(o.x);
    if (x < -160 || x > W + 160) continue;
    const y = cam.sy(altY(o.x, obstacleY(o, flightTicks))), half = Math.max(22, o.halfPx * cam.z);
    const ahead = o.x > bladeX;
    if (ahead) { // where it is, or the stretch of sky the bird patrols
      const swing = o.kind === 'bird' ? OBSTACLE.bird.swingPx : 0;
      const top = cam.sy(altY(o.x, o.y + swing)) - half, bottom = cam.sy(altY(o.x, o.y - swing)) + half;
      c.save(); c.setLineDash([12, 9]); c.lineWidth = 4; c.strokeStyle = 'rgba(255,210,63,0.9)';
      c.beginPath(); c.moveTo(x, top); c.lineTo(x, bottom); c.stroke(); c.restore();
      const wy = Math.max(H * 0.64, Math.min(H * 0.72, top - 26)); // low in the sky, over the ground
      warnSign(c, x, wy, 18);
      label(c, `${Math.round(o.x / TUNING.pxPerM)} m`, x, wy + 34, '#ffe066');
    }
    if (o.kind === 'branch') drawBranch(c, x, y, half, cam.sy(0));
    else drawBird(c, x, y, half * 0.55, t);
  }
}

/** an obstacle just off the right edge: its icon and how far it still is */
export function drawEdgeWarning(c: Ctx, cam: Camera, o: Obstacle, bladeX: number, t: number): void {
  if (cam.sx(o.x) <= W + 20) return;
  const x = W - 86, y = H * 0.6;
  c.save(); c.fillStyle = 'rgba(47,35,56,0.82)'; c.beginPath(); c.roundRect(x - 68, y - 46, 136, 92, 20); c.fill(); c.restore();
  warnSign(c, x - 36, y - 16, 17);
  icon(c, o.kind, x + 26, y - 16, 20, t);
  label(c, `${Math.max(1, Math.round((o.x - bladeX) / TUNING.pxPerM))} m`, x, y + 24, '#ffe066');
}

/** a mark of the forecast popover */
export function icon(c: Ctx, type: RouteMark['type'], x: number, y: number, r: number, t: number, dir: 1 | -1 = 1): void {
  if (type === 'bird') drawBird(c, x, y, r * 0.75, t);
  else if (type === 'branch') drawBranch(c, x - r * 0.2, y, r, y + r * 1.1);
  else if (type === 'sea') chevrons(c, x, y, dir > 0 ? 'right' : 'left', 2, r * 0.7, dir > 0 ? '#c9f6ff' : '#ffc9b8');
  else chevrons(c, x, y, 'up', type === 'gust' ? 3 : 2, r * 0.65, '#c9f6ff');
}

/** today's wind arrow (a flat bar when it gives no push) */
function windArrow(c: Ctx, w: DayWind, x: number, y: number, s: number): void {
  if (w.dir === 'none') {
    c.save(); c.lineCap = 'round';
    for (const [col, lw] of [[OUT, 12], ['#cfd6e4', 6]] as const) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x - 18, y); c.lineTo(x + 18, y); c.stroke(); }
    c.restore();
  } else chevrons(c, x, y, w.dir === 'forward' ? 'right' : 'up', w.level, s, '#9ff0ff');
}

/** today's wind arrow, on the bottom-left wind badge (ui/WindBadge) */
export function drawFooterArrow(c: Ctx, w: DayWind, x: number, y: number): void { windArrow(c, w, x, y, 13); }
