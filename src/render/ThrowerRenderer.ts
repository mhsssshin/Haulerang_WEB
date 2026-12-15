// Pip, the goggled raccoon (PRD §14): round silhouette, big eyes behind goggles, a glove on the throwing hand.
// Drawn in world units around the feet (0, 0) so the glove sits exactly on HAND (0, 120).
import { TUNING } from '../game/data/tuning';
import type { Camera } from './Camera';
import { shade, sphere } from './paint';

export type Pose = 'idle' | 'windup' | 'throw' | 'catch' | 'whiff' | 'miss';
const OUT = '#2f2338';
/** Pip's body sits this far behind the hand (world px) */
const BODY_DX = -44;
const SHOULDER_X = BODY_DX + 2;

export interface PoseInput { pose: Pose; p: number; t: number }

/** glove offset from HAND for a pose (world px, y up) */
export function gloveOffset(pi: PoseInput): [number, number] {
  switch (pi.pose) {
    case 'windup': return [-24 - 96 * pi.p, -36 * pi.p]; // pulls back past the head, not across the face
    case 'throw': return [34, -6];
    case 'catch': return [6, 8];
    case 'whiff': return [26, -34];
    case 'miss': return [-14, -58];
    default: return [0, 0];
  }
}

export function drawThrower(c: CanvasRenderingContext2D, cam: Camera, pi: PoseInput): void {
  const z = cam.z, fx = cam.sx(0), fy = cam.sy(0);
  c.save();
  c.translate(fx, fy); c.scale(z, z);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const bob = pi.pose === 'idle' ? Math.sin(pi.t * 3) * 2 : 0;
  const slump = pi.pose === 'miss' ? 10 : 0;
  // the body stands behind the hand so the glove (at HAND) is in front of Pip, not over the face
  c.save(); c.translate(BODY_DX, 0);
  // shadow
  c.fillStyle = 'rgba(40,30,40,0.22)'; c.beginPath(); c.ellipse(-6, 0, 50, 10, 0, 0, Math.PI * 2); c.fill();
  c.lineWidth = 5; c.strokeStyle = OUT;
  // striped tail: lit rings, dark bands shaded, a soft tip
  for (let i = 0; i < 5; i++) {
    const tx = -58 - i * 11, ty = -34 - i * 13 + bob, rx = 17 - i;
    c.fillStyle = sphere(c, tx, ty, rx, i % 2 ? '#3d3943' : '#a8a6ae', 0.3, -0.3);
    c.beginPath(); c.ellipse(tx, ty, rx, 13, -0.7, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-104, -90 + bob, 6, 3, -0.7, 0, Math.PI * 2); c.fill();
  // legs + feet
  for (const lx of [-34, -2]) {
    c.fillStyle = sphere(c, lx + 10, -14, 18, '#4a4552', 0.25, -0.25);
    c.beginPath(); c.roundRect(lx, -26, 20, 26, 8); c.fill(); c.stroke();
    c.fillStyle = '#3d3943'; c.beginPath(); c.ellipse(lx + 12, -3, 13, 6, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // body: rim-lit fur, fluffy belly, fur tufts
  const by0 = -62 + bob + slump * 0.5;
  c.fillStyle = sphere(c, -8, by0, 44, '#8f8c99', 0.32, -0.3);
  c.beginPath(); c.ellipse(-8, by0, 40, 46, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = sphere(c, -2, by0 + 8, 30, '#e3ddd5', 0.4, -0.12);
  c.beginPath(); c.ellipse(-2, by0 + 8, 24, 30, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(160,150,140,0.7)'; c.lineWidth = 2.5;
  for (const [fx, fy] of [[-10, by0 + 2], [4, by0 + 14], [-6, by0 + 24]] as const) { c.beginPath(); c.moveTo(fx - 4, fy); c.quadraticCurveTo(fx, fy - 4, fx + 4, fy); c.stroke(); }
  c.strokeStyle = OUT; c.lineWidth = 5;
  // head
  const hy = -124 + bob + slump, hx = -24;
  for (const ear of [[hx - 30, hy - 18, hx - 24, hy - 50, hx - 4, hy - 30], [hx + 4, hy - 30, hx + 22, hy - 50, hx + 30, hy - 16]] as const) {
    c.fillStyle = '#8f8c99';
    c.beginPath(); c.moveTo(ear[0], ear[1]); c.lineTo(ear[2], ear[3]); c.lineTo(ear[4], ear[5]); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e7a3a8'; c.beginPath(); c.moveTo((ear[0] * 2 + ear[2]) / 3 + 2, (ear[1] * 2 + ear[3]) / 3 + 4); c.lineTo((ear[2] * 3 + ear[0]) / 4, (ear[3] * 3 + ear[1]) / 4 + 6); c.lineTo((ear[4] * 2 + ear[2]) / 3 - 2, (ear[5] * 2 + ear[3]) / 3 + 4); c.closePath(); c.fill();
  }
  c.fillStyle = sphere(c, hx, hy, 40, '#8f8c99', 0.34, -0.3);
  c.beginPath(); c.ellipse(hx, hy, 38, 33, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = sphere(c, hx + 16, hy + 12, 18, '#efe9e3', 0.3, -0.12);
  c.beginPath(); c.ellipse(hx + 16, hy + 12, 18, 13, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = OUT; c.beginPath(); c.arc(hx + 30, hy + 8, 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.arc(hx + 28, hy + 6, 2, 0, Math.PI * 2); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 2.5; c.beginPath(); c.moveTo(hx + 22, hy + 17); c.quadraticCurveTo(hx + 27, hy + 21, hx + 32, hy + 16); c.stroke(); c.lineWidth = 5;
  // mask band + leather strap with a buckle
  c.fillStyle = '#3d3943';
  c.beginPath(); c.ellipse(hx + 4, hy - 4, 36, 12, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#7a4a1c'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(hx - 36, hy - 6); c.lineTo(hx + 36, hy - 6); c.stroke();
  c.strokeStyle = '#b07a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - 36, hy - 8); c.lineTo(hx - 18, hy - 8); c.stroke();
  c.fillStyle = '#e6c25a'; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.rect(hx - 32, hy - 11, 7, 10); c.fill(); c.stroke();
  c.lineWidth = 5;
  for (const gx of [hx - 4, hx + 20]) {
    // brass rim, tinted glass with a reflection streak, eye behind it
    const rim = c.createLinearGradient(gx - 14, hy - 20, gx + 14, hy + 8);
    rim.addColorStop(0, '#ffd27a'); rim.addColorStop(0.5, '#ffb347'); rim.addColorStop(1, '#c97a1c');
    c.fillStyle = rim; c.strokeStyle = OUT;
    c.beginPath(); c.arc(gx, hy - 6, 14, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fffdf6'; c.beginPath(); c.arc(gx, hy - 6, 9.5, 0, Math.PI * 2); c.fill();
    const look = pi.pose === 'windup' ? -2 : 3;
    c.fillStyle = OUT; c.beginPath(); c.arc(gx + look, hy - 6, 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(gx + look + 2, hy - 8, 1.8, 0, Math.PI * 2); c.fill();
    const glass = c.createLinearGradient(gx - 9, hy - 15, gx + 9, hy + 3);
    glass.addColorStop(0, 'rgba(160,220,255,0.45)'); glass.addColorStop(0.5, 'rgba(160,220,255,0.1)'); glass.addColorStop(1, 'rgba(90,160,220,0.35)');
    c.fillStyle = glass; c.beginPath(); c.arc(gx, hy - 6, 9.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2.2;
    c.beginPath(); c.arc(gx, hy - 6, 7, Math.PI * 1.08, Math.PI * 1.42); c.stroke();
    c.beginPath(); c.moveTo(gx + 3, hy - 1); c.lineTo(gx + 6, hy - 4); c.stroke();
    c.strokeStyle = OUT; c.lineWidth = 5;
  }
  c.restore();
  // arm + glove at HAND (+ pose offset)
  const [ox, oy] = gloveOffset(pi);
  const gx = TUNING.hand.x + ox, gy = -(TUNING.hand.y + oy);
  c.strokeStyle = OUT; c.lineWidth = 15;
  c.beginPath(); c.moveTo(SHOULDER_X, -86 + bob + slump); c.quadraticCurveTo((gx + SHOULDER_X) / 2 - 6, (gy - 86) / 2 + 10, gx, gy); c.stroke();
  c.strokeStyle = '#8f8c99'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(SHOULDER_X, -86 + bob + slump); c.quadraticCurveTo((gx + SHOULDER_X) / 2 - 6, (gy - 86) / 2 + 10, gx, gy); c.stroke();
  c.strokeStyle = shade('#8f8c99', 0.3); c.lineWidth = 3;
  c.beginPath(); c.moveTo(SHOULDER_X + 1, -88 + bob + slump); c.quadraticCurveTo((gx + SHOULDER_X) / 2 - 7, (gy - 86) / 2 + 7, gx - 2, gy - 3); c.stroke();
  // leather glove: lit palm, finger seams, stitching, red cuff with a highlight
  const gr = pi.pose === 'catch' ? 17 : 15;
  c.lineWidth = 5; c.strokeStyle = OUT;
  c.fillStyle = sphere(c, gx, gy, gr, '#f3e2c4', 0.5, -0.28);
  c.beginPath(); c.arc(gx, gy, gr, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(140,100,60,0.7)'; c.lineWidth = 2;
  for (const k of [-0.35, 0.05, 0.45]) { c.beginPath(); c.moveTo(gx + k * gr, gy - gr * 0.85); c.lineTo(gx + k * gr * 0.8, gy - gr * 0.25); c.stroke(); }
  c.setLineDash([2.5, 3]); c.beginPath(); c.arc(gx, gy, gr * 0.68, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); c.setLineDash([]);
  c.fillStyle = 'rgba(255,255,255,0.65)'; c.beginPath(); c.ellipse(gx - gr * 0.4, gy - gr * 0.42, gr * 0.24, gr * 0.13, -0.6, 0, Math.PI * 2); c.fill();
  const cuff = c.createLinearGradient(0, gy + 7, 0, gy + 15);
  cuff.addColorStop(0, '#ff7a63'); cuff.addColorStop(1, '#b8382a');
  c.fillStyle = cuff; c.strokeStyle = OUT; c.lineWidth = 2.5;
  c.beginPath(); c.roundRect(gx - 13, gy + 7, 26, 8, 3); c.fill(); c.stroke();
  c.restore();
}
