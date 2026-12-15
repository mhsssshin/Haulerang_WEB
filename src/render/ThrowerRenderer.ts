// Pip, the goggled raccoon (PRD §14): round silhouette, big eyes behind goggles, a glove on the throwing hand.
// Drawn in world units around the feet (0, 0) so the glove sits exactly on HAND (0, 120).
import { TUNING } from '../game/data/tuning';
import type { Camera } from './Camera';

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
  // striped tail
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i % 2 ? '#3d3943' : '#a8a6ae';
    c.beginPath(); c.ellipse(-58 - i * 11, -34 - i * 13 + bob, 17 - i, 13, -0.7, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // legs
  c.fillStyle = '#4a4552';
  c.beginPath(); c.roundRect(-34, -26, 20, 26, 8); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(-2, -26, 20, 26, 8); c.fill(); c.stroke();
  // body
  c.fillStyle = '#8f8c99';
  c.beginPath(); c.ellipse(-8, -62 + bob + slump * 0.5, 40, 46, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#d9d3cc';
  c.beginPath(); c.ellipse(-2, -54 + bob + slump * 0.5, 24, 30, 0, 0, Math.PI * 2); c.fill();
  // head
  const hy = -124 + bob + slump, hx = -24;
  c.fillStyle = '#8f8c99';
  c.beginPath(); c.moveTo(hx - 30, hy - 18); c.lineTo(hx - 24, hy - 50); c.lineTo(hx - 4, hy - 30); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(hx + 4, hy - 30); c.lineTo(hx + 22, hy - 50); c.lineTo(hx + 30, hy - 16); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(hx, hy, 38, 33, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#e9e4de';
  c.beginPath(); c.ellipse(hx + 16, hy + 12, 18, 13, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = OUT; c.beginPath(); c.arc(hx + 30, hy + 8, 6, 0, Math.PI * 2); c.fill();
  // mask band + goggles
  c.fillStyle = '#3d3943';
  c.beginPath(); c.ellipse(hx + 4, hy - 4, 36, 12, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#7a4a1c'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(hx - 36, hy - 6); c.lineTo(hx + 36, hy - 6); c.stroke();
  c.lineWidth = 5;
  for (const gx of [hx - 4, hx + 20]) {
    c.fillStyle = '#ffb347'; c.strokeStyle = OUT;
    c.beginPath(); c.arc(gx, hy - 6, 14, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fffdf6'; c.beginPath(); c.arc(gx, hy - 6, 9, 0, Math.PI * 2); c.fill();
    const look = pi.pose === 'windup' ? -2 : 3;
    c.fillStyle = OUT; c.beginPath(); c.arc(gx + look, hy - 6, 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(gx + look + 2, hy - 8, 1.8, 0, Math.PI * 2); c.fill();
  }
  c.restore();
  // arm + glove at HAND (+ pose offset)
  const [ox, oy] = gloveOffset(pi);
  const gx = TUNING.hand.x + ox, gy = -(TUNING.hand.y + oy);
  c.strokeStyle = OUT; c.lineWidth = 15;
  c.beginPath(); c.moveTo(SHOULDER_X, -86 + bob + slump); c.quadraticCurveTo((gx + SHOULDER_X) / 2 - 6, (gy - 86) / 2 + 10, gx, gy); c.stroke();
  c.strokeStyle = '#8f8c99'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(SHOULDER_X, -86 + bob + slump); c.quadraticCurveTo((gx + SHOULDER_X) / 2 - 6, (gy - 86) / 2 + 10, gx, gy); c.stroke();
  c.lineWidth = 5; c.strokeStyle = OUT;
  c.fillStyle = '#fff6e6';
  c.beginPath(); c.arc(gx, gy, pi.pose === 'catch' ? 17 : 15, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#e94f3d'; c.fillRect(gx - 12, gy + 8, 24, 6);
  c.restore();
}
