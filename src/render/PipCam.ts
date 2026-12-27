// IMPROVEMENTS E19 (2026-12-27 MH): the reaction cam grows into a big comic cut-in — no round window: Pip's bust is
// stuck to the bottom-right corner like a sticker (white border, ink line), tilted, over a spiky mood burst with speed
// lines and halftone dots, and a short slanted speech bubble pops out beside it ("WOOHOO!", "SO HEAVY!", "NOOO!"). It
// shrinks and fades on the way home and when the catch window opens, so it never covers the hand, the ring, the ghost
// or the blade on its way in. Canvas paths + atlas frames only (no new images; render only — sim and balance untouched).
// E4 underneath: six moods — fly (blink + eyes follow the blade), boost (heart eyes, bob, sparkles), combo (sparkly
// eyes, big grin), heavy (panting, sweat, shiver), cheer (star eyes) and miss (X eyes, sigh).
import { frame } from './Art';
import { FRAMES } from './atlas';
import { FONT } from '../core/fonts';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';

type Ctx = CanvasRenderingContext2D;
export type PipMood = 'fly' | 'boost' | 'combo' | 'heavy' | 'cheer' | 'miss';
export interface PipRect { x: number; y: number; w: number; h: number }
export type PipCamMode = 'desktop' | 'land' | 'portrait';

/** cut-in size per screen (logical px, the 16:9 canvas): desktop ~34 % of H, touch landscape ~38 %, portrait small and
 *  translucent (the canvas is a thin band there) with no bubble */
const SIZE: Record<PipCamMode, { w: number; h: number; alpha: number; label: boolean }> = {
  desktop: { w: 340, h: 242, alpha: 1, label: true },
  land: { w: 380, h: 272, alpha: 1, label: true },
  portrait: { w: 176, h: 126, alpha: 0.8, label: false },
};
/** gap to the round pause / sound buttons (logical px) */
const BUTTON_GAP = 12;
/** the bubble's top never rises above this (clear of the relic ribbon's sub line, the pocket and the callout) */
const BUBBLE_TOP_MIN = 390;
/** reference design size: everything is drawn at this size and scaled to the box */
const REF_W = 340, REF_H = 242, TILT = -0.12;
/** head frame size and where its eyes and mouth are (frame px, from the painted sprite) */
const HEAD_W = FRAMES.pip_head_smile[2], HEAD_H = FRAMES.pip_head_smile[3];
const BODY_W = FRAMES.pip_body[2], BODY_H = FRAMES.pip_body[3];
const EYES: ReadonlyArray<readonly [number, number, number]> = [[127, 120, 19], [189, 100, 16]];
const MOUTH: readonly [number, number] = [167, 154];
/** the E4 head scale the eye / extras maths was made for; the cut-in scales the whole head up from there */
const HEAD_SCALE = 0.62, HEAD_UP = 1.5;

/** the cut-in's box: bottom edge on the canvas bottom, right edge BUTTON_GAP left of the buttons (or above them in
 *  portrait, where they fill the corner) */
export function pipCamBox(mode: PipCamMode, buttons: PipRect | null): PipRect & { alpha: number; label: boolean } {
  const z = SIZE[mode];
  if (mode === 'portrait') {
    const bottom = buttons ? Math.min(H, buttons.y - BUTTON_GAP) : H;
    return { x: W - BUTTON_GAP - z.w, y: bottom - z.h, w: z.w, h: z.h, alpha: z.alpha, label: z.label };
  }
  const right = buttons ? Math.min(W, buttons.x - BUTTON_GAP) : W - 140;
  return { x: right - z.w, y: H - z.h, w: z.w, h: z.h, alpha: z.alpha, label: z.label };
}

export interface PipCamInput {
  mood: PipMood; t: number; /** −1..1: where the blade is, left to right of Pip's look */ gaze: number;
  /** seconds in this mood, seconds since the cut-in appeared */ age: number; shown: number;
  box: PipRect; /** auto shrink (anchored at the bottom-right corner) and fade */ scale: number; alpha: number;
  /** the speech bubble and its age (null: none) */ label: { text: string; age: number } | null;
}

/** draw the cut-in; returns its drawn bounds (bust + bubble) for the HUD overlap boxes */
export function drawPipCam(c: Ctx, p: PipCamInput): PipRect {
  const { box } = p, a = p.shown, pop = a < 0.15 ? 1.9 - 0.9 * (a / 0.15) : a < 0.3 ? 1 - 0.05 * Math.sin(((a - 0.15) / 0.15) * Math.PI) : 1;
  const k = (box.h / REF_H) * p.scale, ax = box.x + box.w, ay = box.y + box.h; // anchor: bottom-right corner
  const bump = Math.max(0, 1 - p.age * 6) * 10;
  c.save();
  c.globalAlpha = p.alpha;
  // drawn live, straight from the sprite atlas: an offscreen cache of these layers measured ~6 ms a frame in the E24
  // soak (the extra texture forced a sync flush mid-frame), the direct paths ~0.3 ms
  c.translate(ax, ay); c.scale(k * pop, k * pop); c.translate(-REF_W / 2, -REF_H / 2 - bump); c.rotate(TILT); c.translate(-REF_W / 2, -REF_H / 2);
  burst(c, p.mood); sticker(c, p.mood);
  bust(c, p);
  c.restore();
  const bw = box.w * p.scale, bh = box.h * p.scale;
  let out: PipRect = { x: ax - bw, y: ay - bh, w: bw, h: bh };
  if (p.label) {
    const b = bubble(c, p, out);
    if (b) out = union(out, b);
  }
  return out;
}

function union(a: PipRect, b: PipRect): PipRect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** the spiky comic burst behind the bust: mood colour, a darker core, speed lines and a halftone corner */
function burst(c: Ctx, mood: PipMood): void {
  const cx = REF_W * 0.55, cy = REF_H * 0.55, n = 14, wob = 0;
  c.beginPath();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? 118 : 168 + wob, t = (i / (n * 2)) * Math.PI * 2; c.lineTo(cx + Math.cos(t) * r * 1.15, cy + Math.sin(t) * r * 0.82); }
  c.closePath(); c.fillStyle = BACK[mood]; c.fill(); c.strokeStyle = INK; c.lineWidth = 6; c.stroke();
  c.fillStyle = RIM[mood]; c.beginPath(); c.ellipse(cx, cy, 120, 84, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath();
  for (let i = 0; i < 12; i++) { const t = i * 0.52, r0 = 92, r1 = 150 + 12 * Math.sin(i * 2.3); c.moveTo(cx + Math.cos(t) * r0 * 1.15, cy + Math.sin(t) * r0 * 0.8); c.lineTo(cx + Math.cos(t) * r1 * 1.15, cy + Math.sin(t) * r1 * 0.8); }
  c.stroke(); c.lineCap = 'butt';
  c.fillStyle = 'rgba(23,17,31,0.22)'; c.beginPath(); // halftone dots fading toward the centre (one path)
  for (let row = 0; row < 5; row++) for (let col = 0; col < 7; col++) { const r = 5.5 - (row + col) * 0.45; if (r <= 0.6) continue; const x = 12 + col * 16 + (row % 2) * 8, y = REF_H - 12 - row * 15; c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
  c.fill();
}

/** Pip's bust as a sticker: a white border and an ink line round the head + shoulders blob, the painted body and head */
function bust(c: Ctx, p: PipCamInput): void {
  let dx = 0, dy = 0;
  if (p.mood === 'boost') dy += Math.sin(p.t * 14) * 5;
  if (p.mood === 'heavy') { dx += Math.sin(p.t * 47) * 2.5; dy += Math.sin(p.t * 9) * 3; }
  if (p.mood === 'cheer') dy -= Math.abs(Math.sin(p.t * 10)) * 8;
  if (p.mood === 'miss') dy += 8;
  const hx = REF_W * 0.56 + dx, hy = REF_H * 0.42 + dy;
  c.save(); c.translate(hx, hy); c.scale(HEAD_UP, HEAD_UP);
  const s = HEAD_SCALE, hw = HEAD_W * s, hh = HEAD_H * s, ox = -hw * 0.52, oy = -hh * 0.5;
  const head = p.mood === 'miss' ? 'pip_head_sad' : p.mood === 'heavy' ? (Math.sin(p.t * 16) > 0 ? 'pip_head_open' : 'pip_head_smile')
    : p.mood === 'cheer' || p.mood === 'combo' || p.mood === 'boost' ? 'pip_head_open' : p.t % 2.8 < 0.12 ? 'pip_head_blink' : 'pip_head_smile';
  frame(c, head, ox, oy, hw, hh);
  const blink = head === 'pip_head_blink';
  for (const [ex, ey, er] of EYES) eye(c, p, ox + ex * s, oy + ey * s, er * s * 1.25, blink); // E19 ②: bigger cartoon eyes
  extras(c, p, ox, oy, s);
  c.restore();
}

/** the sticker: a white border and an ink line round the head + shoulders blob, filled, with the painted body */
function sticker(c: Ctx, mood: PipMood): void {
  const hx = REF_W * 0.56, hy = REF_H * 0.42, bodyW = 176, bodyH = (bodyW * BODY_H) / BODY_W;
  const blob = (): void => { c.beginPath(); c.ellipse(hx, hy, 112, 92, 0, 0, Math.PI * 2); c.roundRect(hx - 92, hy + 30, 184, 140, 40); };
  c.lineJoin = 'round';
  blob(); c.strokeStyle = '#ffffff'; c.lineWidth = 34; c.stroke();
  blob(); c.strokeStyle = INK; c.lineWidth = 14; c.stroke();
  blob(); c.fillStyle = BACK[mood]; c.fill();
  frame(c, 'pip_body', hx - bodyW / 2, hy + 18, bodyW, bodyH);
}

/** the slanted spiky speech bubble: pops in (0.15 s), holds, fades out over the last 0.2 s of LABEL_SEC */
export const LABEL_SEC = 1.0;
function bubble(c: Ctx, p: PipCamInput, bust: PipRect): PipRect | null {
  const l = p.label;
  if (!l || l.age >= LABEL_SEC) return null;
  const popK = l.age < 0.15 ? 0.4 + 0.6 * (l.age / 0.15) + 0.15 * Math.sin((l.age / 0.15) * Math.PI) : 1;
  const fade = Math.min(1, (LABEL_SEC - l.age) / 0.2);
  const fs = Math.round(40 * Math.max(0.7, p.scale));
  c.save();
  c.font = `900 ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(l.text).width, w = tw + 56, h = fs + 34;
  const cx = bust.x + bust.w * 0.3 - w * 0.3, cy = Math.max(BUBBLE_TOP_MIN + h / 2, bust.y - h * 0.15);
  c.globalAlpha = p.alpha * fade;
  c.translate(cx, cy); c.rotate(-0.12); c.scale(popK, popK);
  c.beginPath(); // a jagged rim, a tail down-right toward Pip
  const n = 18;
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, r = i % 2 ? 1 : 1.12; c.lineTo(Math.cos(t) * (w / 2) * r, Math.sin(t) * (h / 2) * r); }
  c.closePath();
  c.moveTo(w * 0.22, h * 0.36); c.lineTo(w * 0.42, h * 0.86); c.lineTo(w * 0.36, h * 0.3);
  c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 6; c.lineJoin = 'round'; c.stroke(); c.fill();
  c.fillStyle = INK; c.fillText(l.text, 0, 2);
  c.restore();
  return { x: cx - w * 0.62, y: cy - h * 0.7, w: w * 1.24, h: h * 1.4 + h * 0.4 };
}

const INK = '#17111f';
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
  const A = c.globalAlpha; // the cut-in's own alpha (portrait 0.8, shrunk on the return)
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
      c.globalAlpha = A * (1 - f * 0.7); c.fillStyle = '#7fd0ff'; c.strokeStyle = '#1f6fa8'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(sx, sy - 11); c.quadraticCurveTo(sx + 8, sy + 3, sx, sy + 8); c.quadraticCurveTo(sx - 8, sy + 3, sx, sy - 11); c.fill(); c.stroke();
    }
    const f = (p.t * 2.2) % 1; c.globalAlpha = A * 0.7 * (1 - f); c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(mx + 18 + f * 16, my + 4 - f * 6, 4 + f * 5, 0, Math.PI * 2); c.fill(); c.globalAlpha = A;
  }
  if (p.mood === 'miss') { // a comic sigh cloud drifting up
    const f = (p.t * 0.9) % 1; c.globalAlpha = A * 0.8 * (1 - f); c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(mx + 14, my - 6 - f * 26, 5 + f * 6, 0, Math.PI * 2); c.arc(mx + 22, my - 12 - f * 26, 4 + f * 5, 0, Math.PI * 2); c.fill(); c.globalAlpha = A;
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
