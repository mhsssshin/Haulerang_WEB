// Pip, the goggled raccoon (PRD §14), as a painted cut-out rig: tail, body, head (four faces), stretching sleeve and
// leather glove. Parts and their offsets come from scripts/art/pip.py; `compose` there is the same maths.
// Drawn in world units around the feet (0, 0) so the glove's palm sits exactly on HAND (0, 120).
import { TUNING } from '../game/data/tuning';
import { frame } from './Art';
import { FRAMES, PIP_K, type SpriteName } from './atlas';
import type { Camera } from './Camera';

export type Pose = 'idle' | 'windup' | 'throw' | 'catch' | 'whiff' | 'miss';
export interface PoseInput { pose: Pose; p: number; t: number }

type Ctx = CanvasRenderingContext2D;
type Part = Extract<SpriteName, `pip_${string}`>;

/** world units per reference pixel */
const U = 0.24;
// anchors on the reference canvas (pip.py)
const PALM: readonly [number, number] = [690, 640];
const CUFF: readonly [number, number] = [522, 716];
const SHOULDER: readonly [number, number] = [330, 752];
const TAIL_ROOT: readonly [number, number] = [205, 850];
const NECK: readonly [number, number] = [380, 690];
const FEET_Y = 1128;
/** sleeve sprite: pivot and the length (reference px) from pivot to cuff at scale 1 */
const SLEEVE = { px: 24, py: 59, len: 214 };

/** glove offset from HAND for a pose (world px, y up) */
export function gloveOffset(pi: PoseInput): [number, number] {
  switch (pi.pose) {
    case 'windup': return [-12 - 122 * pi.p, -74 * pi.p]; // pulls back below the chin, never across the face
    case 'throw': return [30, 4];
    case 'catch': return [4, 8];
    case 'whiff': return [26, -30];
    case 'miss': return [-22, -54];
    default: return [0, 0];
  }
}
function gloveTurn(pi: PoseInput): number {
  switch (pi.pose) {
    case 'windup': return -1.7 * pi.p;
    case 'throw': return 0.35;
    case 'catch': return -0.12;
    case 'whiff': return 0.6;
    case 'miss': return 1.0;
    default: return 0;
  }
}
function face(pi: PoseInput): Part {
  if (pi.pose === 'throw' || pi.pose === 'catch' || pi.pose === 'whiff') return 'pip_head_open';
  if (pi.pose === 'miss') return 'pip_head_sad';
  return pi.pose === 'idle' && pi.t % 3.4 < 0.13 ? 'pip_head_blink' : 'pip_head_smile';
}

/** draw a part at its place on the reference canvas (context is already in reference px, origin at the feet line) */
function part(c: Ctx, name: Part): void {
  const f = FRAMES[name];
  frame(c, name, f[4], f[5], f[2] / PIP_K, f[3] / PIP_K);
}
function turned(c: Ctx, name: Part, at: readonly [number, number], a: number, dx = 0, dy = 0): void {
  c.save();
  c.translate(at[0] + dx, at[1] + dy); c.rotate(a); c.translate(-at[0], -at[1]);
  part(c, name);
  c.restore();
}

export function drawThrower(c: Ctx, cam: Camera, pi: PoseInput): void {
  const z = cam.z;
  c.save();
  c.translate(cam.sx(0), cam.sy(0)); c.scale(z * U, z * U);
  c.translate(-PALM[0], -FEET_Y); // from here on: reference px
  const breath = Math.sin(pi.t * 2.6), idle = pi.pose === 'idle' ? 1 : 0.3;
  c.fillStyle = 'rgba(30,40,20,0.28)';
  c.beginPath(); c.ellipse(350, FEET_Y - 4, 240, 30, 0, 0, Math.PI * 2); c.fill();

  const lean = pi.pose === 'windup' ? -0.05 * pi.p : pi.pose === 'throw' ? 0.06 : pi.pose === 'miss' ? 0.03 : 0;
  c.translate(350, FEET_Y); c.rotate(lean); c.scale(1 - breath * 0.004 * idle, 1 + breath * 0.008 * idle); c.translate(-350, -FEET_Y);
  turned(c, 'pip_tail', TAIL_ROOT, Math.sin(pi.t * 2.1) * 0.07 + (pi.pose === 'miss' ? -0.35 : pi.pose === 'catch' ? 0.12 : 0));
  part(c, 'pip_body');
  const nod = pi.pose === 'windup' ? -0.07 * pi.p : pi.pose === 'miss' ? 0.13 : pi.pose === 'catch' ? -0.05 : Math.sin(pi.t * 1.3) * 0.012;
  turned(c, face(pi), NECK, nod, 0, breath * 3 * idle + (pi.pose === 'miss' ? 16 : 0));

  // glove: its palm is pinned to HAND + offset (world), whatever the body does
  const [ox, oy] = gloveOffset(pi), a = gloveTurn(pi), ca = Math.cos(a), sa = Math.sin(a);
  const gx = PALM[0] + (TUNING.hand.x + ox) / U, gy = FEET_Y - (TUNING.hand.y + oy) / U;
  const vx = CUFF[0] - PALM[0], vy = CUFF[1] - PALM[1];
  const wx = gx + vx * ca - vy * sa, wy = gy + vx * sa + vy * ca;
  const dx = wx - SHOULDER[0], dy = wy - SHOULDER[1], len = Math.hypot(dx, dy) + 26;
  const sl = FRAMES.pip_sleeve;
  c.save();
  c.translate(SHOULDER[0], SHOULDER[1]); c.rotate(Math.atan2(dy, dx)); c.scale(len / SLEEVE.len, 1);
  frame(c, 'pip_sleeve', sl[4] - SLEEVE.px, sl[5] - SLEEVE.py, sl[2] / PIP_K, sl[3] / PIP_K);
  c.restore();
  turned(c, 'pip_glove', PALM, a, gx - PALM[0], gy - PALM[1]);
  c.restore();
}
