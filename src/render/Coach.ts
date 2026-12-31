// First-throws coaching on the canvas (PRD §3.1, §6.1): the three steps with the current one lit, the power gauge, the
// closing catch ring and the "catch it to keep" bubble. Reads game state only; what is shown never changes the sim.
import { LOGICAL_W as W } from '../config';
import { FONT } from '../core/fonts';
import { TUNING } from '../game/data/tuning';

type Ctx = CanvasRenderingContext2D;
const INK = '#2f2338', WOOD = '#4a2c16';
export interface CoachView {
  /** 0 hold · 1 release · 2 catch; done = steps already ticked */
  steps: readonly [string, string, string]; active: number; done: number;
  title: string; sub: string;
  /** the words are in a tooltip beside Pip (drawTip): only the steps here */
  stepsOnly?: boolean;
}

function chip(c: Ctx, x: number, y: number, w: number, h: number, fill: string, line = WOOD, lw = 4): void {
  c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = lw; c.stroke();
}

/** returns the box it used (HUD overlap check) */
export function drawCoach(c: Ctx, v: CoachView, t: number): { x: number; y: number; w: number; h: number } {
  const cw = 190, gap = 14, x0 = W / 2 - (cw * 3 + gap * 2) / 2, y = 92, h = 50;
  c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(74,44,22,0.75)'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(x0 + 40, y + h / 2); c.lineTo(x0 + cw * 3 + gap * 2 - 40, y + h / 2); c.stroke();
  v.steps.forEach((label, i) => {
    const on = i === v.active, done = i < v.done, x = x0 + i * (cw + gap);
    const g = on ? 2 + Math.sin(t * 7) * 2 : 0;
    chip(c, x - g, y - g, cw + g * 2, h + g * 2, on ? '#ffd23f' : done ? '#a9e37f' : '#fff3d6');
    c.beginPath(); c.arc(x + 27, y + h / 2, 17, 0, Math.PI * 2); c.fillStyle = on ? '#f08a1c' : done ? '#4f9a2c' : '#b79a78'; c.fill();
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = `700 24px ${FONT}`;
    if (done) { c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + 19, y + 26); c.lineTo(x + 25, y + 32); c.lineTo(x + 36, y + 19); c.stroke(); } else c.fillText(`${i + 1}`, x + 27, y + h / 2 + 2);
    c.fillStyle = on || done ? INK : '#7a5c42'; c.font = `700 26px ${FONT}`; c.fillText(label, x + 27 + (cw - 27) / 2, y + h / 2 + 2, cw - 60);
  });
  if (v.stepsOnly) return { x: x0 - 4, y: y - 4, w: cw * 3 + gap * 2 + 8, h: h + 8 };
  c.font = `700 34px ${FONT}`; const tw = c.measureText(v.title).width;
  c.font = `600 24px ${FONT}`; const w = Math.max(tw, c.measureText(v.sub).width) + 64, py = y + h + 12;
  c.beginPath(); c.roundRect(W / 2 - w / 2, py, w, 78, 24); c.fillStyle = 'rgba(47,35,56,0.86)'; c.fill();
  c.textAlign = 'center'; c.font = `700 34px ${FONT}`; c.fillStyle = '#ffe27a'; c.fillText(v.title, W / 2, py + 27);
  c.font = `600 24px ${FONT}`; c.fillStyle = '#fff'; c.fillText(v.sub, W / 2, py + 58);
  const bw = Math.max(w, cw * 3 + gap * 2 + 8);
  return { x: W / 2 - bw / 2, y: y - 4, w: bw, h: h + 94 };
}

/** tooltip bubble pointing down at (tx, ty): pops in over `age` seconds, then bobs. Returns its box. */
export function drawTip(c: Ctx, tx: number, ty: number, title: string, sub: string, t: number, age: number, hot = false): { x: number; y: number; w: number; h: number } {
  c.font = `700 36px ${FONT}`; const tw = c.measureText(title).width;
  c.font = `600 23px ${FONT}`; const w = Math.max(tw, c.measureText(sub).width) + 60, h = 98;
  const x = Math.max(20, Math.min(W - 20 - w, tx - 90)), y = ty - 26 - h;
  const a = Math.min(1, age / 0.28), k = a < 1 ? a * (1.9 - 0.9 * a) : 1 + (hot ? 0.035 * Math.sin(t * 14) : 0); // small overshoot
  c.save();
  c.translate(tx, ty + Math.sin(t * 4) * 5); c.scale(k, k); c.translate(-tx, -ty);
  c.lineJoin = 'round'; c.strokeStyle = WOOD; c.lineWidth = 10;
  const px = Math.max(x + 40, Math.min(x + w - 40, tx));
  const body = new Path2D(); body.roundRect(x, y, w, h, 26);
  const tail = new Path2D(); tail.moveTo(px - 20, y + h - 3); tail.lineTo(tx, ty); tail.lineTo(px + 20, y + h - 3); tail.closePath();
  c.shadowColor = 'rgba(30,20,40,0.35)'; c.shadowBlur = 16; c.shadowOffsetY = 6;
  c.stroke(body); c.stroke(tail);
  c.shadowColor = 'transparent';
  c.fillStyle = hot ? '#ffd83f' : '#fffaf0'; c.fill(body); c.fill(tail);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = hot ? '#8a2f00' : '#e2571a'; c.font = `700 36px ${FONT}`; c.fillText(title, x + w / 2, y + 38);
  c.fillStyle = INK; c.font = `600 23px ${FONT}`; c.fillText(sub, x + w / 2, y + 74);
  c.restore();
  return { x, y, w, h: h + 26 };
}

/** a hand beside Pip acting out the control: press, pull back, let go (a plain hold works the same) */
export function drawPressHand(c: Ctx, x0: number, y: number, t: number): void {
  const f = (t % 2.2) / 2.2, pull = f < 0.2 ? 0 : f < 0.65 ? (f - 0.2) / 0.45 : f < 0.75 ? 1 : Math.max(0, 1 - (f - 0.75) / 0.1);
  const p = f < 0.12 ? f / 0.12 : f < 0.75 ? 1 : 0; // 0 up … 1 pressed
  const ease = pull * pull * (3 - 2 * pull), x = x0 - 80 * ease;
  if (p > 0 && ease > 0.02) { // the pull, drawn as a dashed line back from where it was pressed
    c.save(); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 7; c.lineCap = 'round'; c.setLineDash([2, 15]);
    c.beginPath(); c.moveTo(x0, y - 36); c.lineTo(x, y - 36); c.stroke(); c.restore();
  }
  c.save(); c.translate(x, y);
  c.strokeStyle = `rgba(255,255,255,${0.9 * p})`; c.lineWidth = 6; c.beginPath(); c.arc(0, -36, 18 + p * 16, 0, Math.PI * 2); c.stroke();
  c.translate(0, -8 * (1 - p)); c.rotate(-0.16);
  c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 5; c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-9, 14); c.lineTo(-9, -32); c.arc(0, -32, 9, Math.PI, 0); c.lineTo(9, -6);
  c.quadraticCurveTo(19, -11, 23, -1); c.quadraticCurveTo(33, -5, 36, 5); c.quadraticCurveTo(46, 3, 46, 14);
  c.lineTo(43, 38); c.quadraticCurveTo(40, 54, 24, 54); c.lineTo(8, 54); c.quadraticCurveTo(-4, 52, -12, 38); c.lineTo(-25, 18); c.quadraticCurveTo(-26, 6, -14, 10);
  c.closePath(); c.fill(); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.moveTo(9, -6); c.lineTo(9, 14); c.moveTo(23, -1); c.lineTo(23, 15); c.moveTo(36, 5); c.lineTo(36, 17); c.stroke();
  c.restore();
}

/** wind-up power (PRD §3.1 파워 게이지): fills and empties with the hold; the gold end is a PERFECT throw */
export function drawPowerGauge(c: Ctx, cx: number, y: number, p: number): void {
  const w = 220, h = 30, x = Math.max(16, cx - w / 2), gold = TUNING.perfectThreshold, hot = p >= gold;
  c.save();
  if (hot) { c.shadowColor = '#ffe066'; c.shadowBlur = 24; }
  chip(c, x, y, w, h, '#3b2a48', hot ? '#fff3a0' : WOOD, 5);
  c.shadowBlur = 0;
  c.beginPath(); c.roundRect(x + 4, y + 4, w - 8, h - 8, (h - 8) / 2); c.clip();
  c.fillStyle = 'rgba(255,210,63,0.45)'; c.fillRect(x + w * gold - 8, y, w, h);
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#6fd3ff'); g.addColorStop(0.6, '#8ee06a'); g.addColorStop(gold - 0.02, '#ffc23a'); g.addColorStop(1, '#ffe34d');
  c.fillStyle = hot ? '#ffd21f' : g; c.fillRect(x, y, 4 + (w - 8) * p, h);
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x, y + 5, w, 6);
  c.restore();
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + w * gold - 8, y + 4); c.lineTo(x + w * gold - 8, y + h - 4); c.stroke();
}

/** what the sim would judge a press by (sim/Catch catchWindow), in played ticks to hand */
export interface CatchZone { goodTicks: number; perfectTicks: number; perfectAllowed: boolean; passTicks: number; reach: boolean }
export const CATCH_RING_PX = 36;
/** ring radius at `ticks` to hand: the whole window is drawn at one px-per-tick, so "the ring is inside a band" and
 *  "a press now is judged that way" are the same thing; beyond the window the ring closes in from further out */
export function catchRadius(ticks: number, goodTicks: number): number {
  const k = Math.min(6, 90 / Math.max(1, goodTicks));
  return CATCH_RING_PX + Math.min(ticks, goodTicks) * k + Math.max(0, ticks - goodTicks) * 1.7;
}
/** judge of a press `ticks` from the hand, as the ring shows it */
export function catchZoneAt(ticks: number, z: CatchZone): 'perfect' | 'good' | 'none' {
  if (!z.reach || ticks > z.goodTicks || ticks < -z.passTicks) return 'none';
  return z.perfectAllowed && Math.abs(ticks) <= z.perfectTicks ? 'perfect' : 'good';
}

function band(c: Ctx, x: number, y: number, r0: number, r1: number, fill: string, line: string, lw: number): void {
  c.beginPath(); c.arc(x, y, r1, 0, Math.PI * 2); c.arc(x, y, r0, 0, Math.PI * 2, true);
  c.fillStyle = fill; c.fill();
  c.strokeStyle = line; c.lineWidth = lw;
  for (const r of [r0, r1]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); }
}

/** on the way home: the GOOD band on the glove, the gold PERFECT core inside it (pulsing) and the ring closing on them */
export function drawCatchRing(c: Ctx, x: number, y: number, ticks: number, z: CatchZone, label: string, t: number): void {
  if (ticks > 75 || ticks < -6) return;
  const at = (n: number): number => catchRadius(n, z.goodTicks), now = catchZoneAt(ticks, z), pulse = 0.5 + 0.5 * Math.sin(t * 9);
  const outer = at(z.goodTicks);
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  band(c, x, y, at(-z.passTicks), outer, now === 'none' ? 'rgba(255,255,255,0.14)' : 'rgba(140,240,120,0.3)', 'rgba(255,255,255,0.8)', 3);
  if (z.perfectAllowed) {
    const inner = at(-Math.min(z.perfectTicks, z.passTicks)), core = at(z.perfectTicks);
    band(c, x, y, inner, core, `rgba(255,205,40,${(0.5 + 0.3 * pulse).toFixed(3)})`, '#ffe066', 2 + pulse * 2);
    c.font = `800 22px ${FONT}`; c.lineWidth = 6; c.strokeStyle = 'rgba(47,35,56,0.85)';
    c.strokeText(label, x, y - outer - 18); c.fillStyle = '#ffe066'; c.fillText(label, x, y - outer - 18);
  }
  const col = now === 'none' ? '#ffffff' : now === 'perfect' ? '#ffd23f' : '#b9ff9c', lw = now === 'none' ? 5 : now === 'perfect' ? 10 : 8;
  c.beginPath(); c.arc(x, y, at(ticks), 0, Math.PI * 2);
  c.strokeStyle = 'rgba(47,35,56,0.65)'; c.lineWidth = lw + 4; c.stroke();
  c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  c.restore();
}

/** speech bubble under the locked haul, top right */
export function drawKeepBubble(c: Ctx, text: string, t: number): void {
  c.font = `700 24px ${FONT}`;
  const w = c.measureText(text).width + 40, x = W - 24 - w, y = 148 + Math.sin(t * 4) * 3;
  c.fillStyle = '#fff3d6'; c.strokeStyle = WOOD; c.lineWidth = 4; c.lineJoin = 'round';
  c.beginPath(); c.roundRect(x, y, w, 46, 16); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(W - 72, y + 1); c.lineTo(W - 58, y - 15); c.lineTo(W - 44, y + 1); c.fill(); c.stroke();
  c.fillRect(W - 70, y, 24, 5);
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x + w / 2, y + 24);
}
