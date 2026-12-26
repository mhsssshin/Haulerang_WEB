// E4 (IMPROVEMENTS 2026-12-26): Pip's live reaction cam — a round window at the bottom right, drawn on the canvas every
// frame (no video files: cold load A3, zero-frame reactions). The painted head (atlas) with procedural eyes and extras
// on top, one of six moods: fly (blink + eyes follow the blade), boost (heart eyes, bob, sparkles), combo (sparkly
// eyes, big grin), heavy (panting, sweat, shiver), cheer (star eyes: PERFECT / relic / smash) and miss (X eyes, sigh).
import { frame } from './Art';
import { FRAMES } from './atlas';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';

type Ctx = CanvasRenderingContext2D;
export type PipMood = 'fly' | 'boost' | 'combo' | 'heavy' | 'cheer' | 'miss';

/** window centre and radius (logical px): left of the pause / sound buttons, above the bottom edge (e2e E40) */
export const PIP_CAM = { x: W - 370, y: H - 92, r: 60 } as const; // clear of the round buttons at every size (portrait scales them up)
/** head frame size and where its eyes and mouth are (frame px, from the painted sprite) */
const HEAD_W = FRAMES.pip_head_smile[2], HEAD_H = FRAMES.pip_head_smile[3];
const EYES: ReadonlyArray<readonly [number, number, number]> = [[127, 120, 19], [189, 100, 16]];
const MOUTH: readonly [number, number] = [167, 154];
/** the head drawn this much of the frame per logical px */
const HEAD_SCALE = 0.62;

export interface PipCamInput { mood: PipMood; t: number; /** −1..1: where the blade is, left to right of Pip's look */ gaze: number; /** seconds in this mood */ age: number }

export function drawPipCam(c: Ctx, p: PipCamInput): void {
  const { x, y, r } = PIP_CAM, pop = Math.min(1, p.age * 8), k = 0.85 + 0.15 * pop;
  c.save();
  c.translate(x, y); c.scale(k, k);
  // frame and mood backdrop
  c.fillStyle = 'rgba(30,20,40,0.35)'; c.beginPath(); c.arc(3, 5, r + 5, 0, Math.PI * 2); c.fill();
  c.fillStyle = BACK[p.mood]; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, r - 2, 0, Math.PI * 2); c.clip();
  // the head, with a mood motion
  let dx = 0, dy = 6;
  if (p.mood === 'boost') dy += Math.sin(p.t * 14) * 4;
  if (p.mood === 'heavy') { dx += Math.sin(p.t * 47) * 1.6; dy += Math.sin(p.t * 9) * 2; }
  if (p.mood === 'cheer') dy -= Math.abs(Math.sin(p.t * 10)) * 6;
  if (p.mood === 'miss') dy += 6;
  const s = HEAD_SCALE, hw = HEAD_W * s, hh = HEAD_H * s, ox = -hw * 0.52 + dx, oy = -hh * 0.5 + dy;
  const head = p.mood === 'miss' ? 'pip_head_sad' : p.mood === 'heavy' ? (Math.sin(p.t * 16) > 0 ? 'pip_head_open' : 'pip_head_smile')
    : p.mood === 'cheer' || p.mood === 'combo' || p.mood === 'boost' ? 'pip_head_open' : p.t % 2.8 < 0.12 ? 'pip_head_blink' : 'pip_head_smile';
  frame(c, head, ox, oy, hw, hh);
  const blink = head === 'pip_head_blink';
  for (const [ex, ey, er] of EYES) eye(c, p, ox + ex * s, oy + ey * s, er * s, blink);
  extras(c, p, ox, oy, s);
  c.restore();
  c.strokeStyle = RIM[p.mood]; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
  c.restore();
}

const BACK: Record<PipMood, string> = { fly: '#bfe6ff', boost: '#ffd6ec', combo: '#fff1b8', heavy: '#ffd9c7', cheer: '#fff1b8', miss: '#d9d4e0' };
const RIM: Record<PipMood, string> = { fly: '#ffffff', boost: '#ff7fb8', combo: '#ffd23f', heavy: '#ff7a5c', cheer: '#ffd23f', miss: '#9a92a8' };

function eye(c: Ctx, p: PipCamInput, x: number, y: number, r: number, blink: boolean): void {
  if (blink) return; // the blink frame has its lids shut
  if (p.mood === 'boost') { heart(c, x, y + r * 0.1, r * 1.25 * (1 + 0.12 * Math.sin(p.t * 12)), '#ff3f7f'); return; }
  if (p.mood === 'cheer') { star(c, x, y, r * 1.35, p.t * 3, '#ffd23f'); return; }
  if (p.mood === 'miss') {
    c.fillStyle = '#3a3340'; c.beginPath(); c.ellipse(x, y, r * 1.05, r * 0.95, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(2, r * 0.28); c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r * 0.55, y - r * 0.55); c.lineTo(x + r * 0.55, y + r * 0.55); c.moveTo(x + r * 0.55, y - r * 0.55); c.lineTo(x - r * 0.55, y + r * 0.55); c.stroke(); c.lineCap = 'butt';
    return;
  }
  // fly / combo / heavy: a fresh eye whose pupil follows the blade
  c.fillStyle = '#ffffff'; c.strokeStyle = '#2b2328'; c.lineWidth = 1.5;
  c.beginPath(); c.ellipse(x, y, r, r * (p.mood === 'heavy' ? 0.8 : 1), 0, 0, Math.PI * 2); c.fill(); c.stroke();
  const px = x + p.gaze * r * 0.38, py = y + (p.mood === 'heavy' ? r * 0.15 : -r * 0.05);
  c.fillStyle = '#7a4a1e'; c.beginPath(); c.arc(px, py, r * 0.58, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#17110f'; c.beginPath(); c.arc(px, py, r * 0.32, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(px - r * 0.2, py - r * 0.22, r * (p.mood === 'combo' ? 0.26 : 0.16), 0, Math.PI * 2); c.fill();
  if (p.mood === 'combo') { c.beginPath(); c.arc(px + r * 0.18, py + r * 0.16, r * 0.12, 0, Math.PI * 2); c.fill(); }
}

function extras(c: Ctx, p: PipCamInput, ox: number, oy: number, s: number): void {
  const mx = ox + MOUTH[0] * s, my = oy + MOUTH[1] * s;
  if (p.mood === 'boost' || p.mood === 'combo' || p.mood === 'cheer') { // sparkles round the head
    for (let i = 0; i < 3; i++) {
      const a = p.t * 2 + i * 2.1, rr = 44 + 6 * Math.sin(p.t * 5 + i);
      star(c, Math.cos(a) * rr, Math.sin(a) * rr * 0.8 - 6, 5 + 2 * Math.sin(p.t * 9 + i), a, p.mood === 'boost' ? '#ff9fcb' : '#fff7c2');
    }
  }
  if (p.mood === 'combo' || p.mood === 'cheer') { // a big open grin
    c.fillStyle = '#5a1e22'; c.beginPath(); c.ellipse(mx, my + 2, 11, 7 + 2 * Math.abs(Math.sin(p.t * 8)), 0, 0, Math.PI); c.fill();
  }
  if (p.mood === 'heavy') { // sweat drops sliding down, a puff of breath
    for (let i = 0; i < 2; i++) {
      const f = (p.t * 1.4 + i * 0.5) % 1, sx = ox + (60 + i * 120) * s, sy = oy + 40 * s + f * 26;
      c.globalAlpha = 1 - f * 0.7; c.fillStyle = '#7fd0ff'; c.strokeStyle = '#1f6fa8'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(sx, sy - 11); c.quadraticCurveTo(sx + 8, sy + 3, sx, sy + 8); c.quadraticCurveTo(sx - 8, sy + 3, sx, sy - 11); c.fill(); c.stroke();
    }
    const f = (p.t * 2.2) % 1; c.globalAlpha = 0.7 * (1 - f); c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(mx + 18 + f * 16, my + 4 - f * 6, 4 + f * 5, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  }
  if (p.mood === 'miss') { // a comic sigh cloud drifting up
    const f = (p.t * 0.9) % 1; c.globalAlpha = 0.8 * (1 - f); c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(mx + 14, my - 6 - f * 26, 5 + f * 6, 0, Math.PI * 2); c.arc(mx + 22, my - 12 - f * 26, 4 + f * 5, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  }
}

function heart(c: Ctx, x: number, y: number, r: number, col: string): void {
  c.fillStyle = col; c.beginPath();
  c.moveTo(x, y + r * 0.8);
  c.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.6, y - r * 1.1, x, y - r * 0.35);
  c.bezierCurveTo(x + r * 0.6, y - r * 1.1, x + r * 1.3, y - r * 0.1, x, y + r * 0.8);
  c.fill(); c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.3, r * 0.18, 0, Math.PI * 2); c.fill();
}
function star(c: Ctx, x: number, y: number, r: number, a: number, col: string): void {
  c.fillStyle = col; c.strokeStyle = 'rgba(120,80,0,0.6)'; c.lineWidth = 1.2; c.beginPath();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, t = a + i * Math.PI / 5 - Math.PI / 2; c.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
  c.closePath(); c.fill(); c.stroke();
}
