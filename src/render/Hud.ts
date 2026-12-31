// Canvas HUD (PRD §11): distance, haul (grey + lock, unbanked) vs wallet (gold + check), spin ring, streak badge,
// the arrival ghost + reach band at the hand, one-shot hints and catch/miss callouts. Numbers ≥ 24 px on screen at
// 821×462 (scale 0.64 → ≥ 38 logical px; we use 46), body text ≥ 18 px (→ 30 logical).
import { FONT } from '../core/fonts';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import type { Camera } from './Camera';
import { drawFooterArrow } from './Forecast';
import type { DayWind } from '../game/sim/Forecast';

export const HUD_NUMBER_PX = 46;
export const HUD_BODY_PX = 30;
const OUT = '#2f2338';

export interface HudData {
  distanceM: number; bestM: number; bestLabel: string; coins: number; haulCoins: number;
  spin: number | null;
  /** catch combo: what the next catch pays (1 = no badge) */
  combo: number;
  hint: string | null; callout: { text: string; color: string; age: number; sub?: string } | null;
  paused: string | null;
  /** ribbon banner across the top third (relic retrieved) */
  banner?: { text: string; sub: string; age: number } | null;
  /** IMPROVEMENTS E17 ③: a short top toast when the blade enters a new altitude tier (tag = "NEW HEIGHT!" on a record) */
  tierToast?: { text: string; tag: string | null; color: string; age: number } | null;
  /** E17 ⑤: the best altitude tier, after the best distance ("· Moon") */
  bestTail?: string | null;
  /** small line bottom-left (wind of the day on READY) */
  footer: string | null;
  /** the arrow after that line: which way today's wind helps */
  footerWind?: DayWind | null;
  /** B2: the free save is still there — a small shield chip at the top centre */
  save?: string | null;
  /** E28: this run's event on READY — the top banner under the free-save chip */
  event?: { title: string; sub: string } | null;
  /** B3: the next session milestone, or what was just paid (done = gold with a check) */
  session?: { text: string; done: boolean } | null;
  /** level, XP fill (0–1) and gems: a small pill between the haul and the goal card */
  growth?: { label: string; frac: number; gems: number } | null;
  /** A2: READY goal card under the wallet — two lines with a progress bar each (frac 0–1, done = gold) */
  goals?: readonly { text: string; frac: number; done: boolean }[] | null;
}

/** logical-px boxes of the persistent HUD elements drawn last frame (T15 pairwise overlap check; transient callouts excluded) */
export interface HudRect { id: string; x: number; y: number; w: number; h: number }
export const hudRects: HudRect[] = [];
const box = (id: string, x: number, y: number, w: number, h: number): void => { hudRects.push({ id, x, y, w, h }); };

export function pill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill();
  // glossy top half (arcade capsule)
  c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.roundRect(x + h * 0.2, y + 3, w - h * 0.4, h * 0.38, h * 0.19); c.fill();
}
/** padlock icon (haul not banked yet) — shape + colour, never colour alone */
function lockIcon(c: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  c.lineWidth = 4 * k; c.strokeStyle = OUT;
  c.beginPath(); c.arc(x, y - 6 * k, 8 * k, Math.PI, 0); c.stroke();
  const g = c.createLinearGradient(0, y - 6 * k, 0, y + 14 * k);
  g.addColorStop(0, '#e4e1ea'); g.addColorStop(1, '#8f8a9c');
  c.fillStyle = g; c.beginPath(); c.roundRect(x - 12 * k, y - 6 * k, 24 * k, 20 * k, 4 * k); c.fill(); c.stroke();
  c.fillStyle = OUT; c.beginPath(); c.arc(x, y + 3 * k, 2.6 * k, 0, Math.PI * 2); c.fill(); c.fillRect(x - 1.2 * k, y + 3 * k, 2.4 * k, 6 * k);
}
/** gold coin icon (banked) */
function coinIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, '#fff6b8'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#d99400');
  c.lineWidth = 4; c.strokeStyle = OUT; c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = '#c98a00'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * 0.6, 0, Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.12, -0.7, 0, Math.PI * 2); c.fill();
}
export function outlined(c: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, lw = 7): void {
  c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = OUT; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y);
}

export function drawGhost(c: CanvasRenderingContext2D, cam: Camera, handY: number, reachPx: number, arrivalY: number, willReach: boolean): void {
  const x = cam.sx(0) + 46;
  const top = cam.sy(handY + reachPx), bot = cam.sy(handY - reachPx);
  c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(x - 10, top, 20, bot - top);
  c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 3; c.setLineDash([8, 6]);
  c.strokeRect(x - 10, top, 20, bot - top); c.setLineDash([]);
  const gy = Math.max(-20, Math.min(H + 20, cam.sy(arrivalY)));
  c.fillStyle = willReach ? '#ffe066' : '#ff6b5a';
  c.strokeStyle = OUT; c.lineWidth = 4;
  c.beginPath(); c.arc(x, gy, 11, 0, Math.PI * 2); c.fill(); c.stroke();
  if (!willReach) { // not colour only: an X marks "out of reach"
    c.beginPath(); c.moveTo(x - 6, gy - 6); c.lineTo(x + 6, gy + 6); c.moveTo(x + 6, gy - 6); c.lineTo(x - 6, gy + 6); c.stroke();
  }
}

export function drawHud(c: CanvasRenderingContext2D, d: HudData): void {
  c.textBaseline = 'middle';
  hudRects.length = 0;
  // distance + best (top-left), spin ring
  const rx = 62, ry = 60;
  box('spinRing', rx - 35, ry - 35, 70, 70);
  if (d.spin !== null) {
    c.lineWidth = 10; c.strokeStyle = 'rgba(47,35,56,0.35)';
    c.beginPath(); c.arc(rx, ry, 30, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = d.spin > 0.4 ? '#7ee0ff' : d.spin > 0.2 ? '#ffd166' : '#ff6b5a';
    c.beginPath(); c.arc(rx, ry, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, d.spin))); c.stroke();
  } else {
    c.fillStyle = 'rgba(47,35,56,0.35)'; c.beginPath(); c.arc(rx, ry, 30, 0, Math.PI * 2); c.fill();
  }
  c.font = `800 ${HUD_NUMBER_PX}px ${FONT}`; c.textAlign = 'left';
  outlined(c, `${d.distanceM.toFixed(1)} m`, 108, ry, '#ffffff');
  box('distance', 108, ry - HUD_NUMBER_PX / 2, c.measureText(`${d.distanceM.toFixed(1)} m`).width, HUD_NUMBER_PX);
  c.font = `700 ${HUD_BODY_PX}px ${FONT}`;
  // from the first READY frame, even at 0 m: the number to beat is always on screen
  { const bt = `${d.bestLabel} ${d.bestM.toFixed(0)} m${d.bestTail ? ` · ${d.bestTail}` : ''}`; outlined(c, bt, 108, ry + 46, '#fff3c4', 6); box('best', 108, ry + 46 - HUD_BODY_PX / 2, c.measureText(bt).width, HUD_BODY_PX); }
  if (d.combo > 1) {
    const label = `×${d.combo}`;
    c.font = `800 ${HUD_BODY_PX}px ${FONT}`;
    const w = c.measureText(label).width + 28;
    pill(c, rx - w / 2, ry + 36, w, 40, '#ff8a3d'); c.textAlign = 'center'; box('combo', rx - w / 2, ry + 36, w, 40);
    c.fillStyle = '#fff'; c.fillText(label, rx, ry + 57);
  }
  // wallet (gold + check) and haul (grey + lock), top-right
  c.textAlign = 'right';
  c.font = `800 ${HUD_NUMBER_PX}px ${FONT}`;
  outlined(c, `${d.coins}`, W - 40, ry, '#ffd23f');
  const cw = c.measureText(`${d.coins}`).width;
  coinIcon(c, W - 40 - cw - 30, ry, 18);
  box('wallet', W - 40 - cw - 50, ry - HUD_NUMBER_PX / 2, cw + 50, HUD_NUMBER_PX);
  c.font = `800 ${HUD_BODY_PX + 8}px ${FONT}`;
  outlined(c, `${d.haulCoins}`, W - 40, ry + 52, '#d0cdd6', 6);
  const hw = c.measureText(`${d.haulCoins}`).width;
  lockIcon(c, W - 40 - hw - 26, ry + 50, 1);
  box('haul', W - 40 - hw - 40, ry + 52 - (HUD_BODY_PX + 8) / 2, hw + 40, HUD_BODY_PX + 8);
  if (d.growth) drawGrowth(c, d.growth);
  if (d.goals && d.goals.length > 0) drawGoals(c, d.goals);
  // hint
  if (d.hint) {
    c.font = `800 ${HUD_BODY_PX + 6}px ${FONT}`; c.textAlign = 'center';
    const w = c.measureText(d.hint).width + 60, y = H * 0.2; // top centre: never over the flight path near the hand
    pill(c, W / 2 - w / 2, y - 30, w, 60, 'rgba(47,35,56,0.78)'); box('hint', W / 2 - w / 2, y - 30, w, 60);
    c.fillStyle = '#fff'; c.fillText(d.hint, W / 2, y + 2);
  }
  if (d.tierToast) drawTierToast(c, d.tierToast);
  if (d.footer) {
    c.font = `700 ${HUD_BODY_PX}px ${FONT}`; c.textAlign = 'left';
    const tw = c.measureText(d.footer).width, w = tw + 40 + (d.footerWind ? 58 : 0);
    pill(c, 24, H - 66, w, 46, 'rgba(47,35,56,0.6)'); box('footer', 24, H - 66, w, 46);
    c.fillStyle = '#e8f6ff'; c.fillText(d.footer, 44, H - 42);
    if (d.footerWind) drawFooterArrow(c, d.footerWind, 44 + tw + 34, H - 43);
  }
  if (d.save) drawSaveChip(c, d.save);
  if (d.event && !d.hint) drawEventBanner(c, d.event);
  if (d.session) drawSessionChip(c, d.session, d.goals?.length ?? 0);
  if (d.callout) {
    const a = d.callout.age, s = 1 + Math.max(0, 0.25 - a) * 1.6;
    c.save(); c.translate(W / 2, H * 0.36); c.scale(s, s);
    c.globalAlpha = Math.max(0, Math.min(1, 2.2 - a));
    c.font = `900 64px ${FONT}`; c.textAlign = 'center';
    outlined(c, d.callout.text, 0, 0, d.callout.color, 10);
    if (d.callout.sub) { // the catch combo badge under the call
      c.font = `900 40px ${FONT}`;
      const w = c.measureText(d.callout.sub).width + 48;
      pill(c, -w / 2, 42, w, 58, '#e8572a'); c.fillStyle = '#ffffff'; c.fillText(d.callout.sub, 0, 73);
    }
    c.restore();
  }
  if (d.banner) {
    const a = d.banner.age, k = Math.min(1, a * 4), fade = Math.max(0, Math.min(1, (3.6 - a) * 2));
    c.save(); c.globalAlpha = fade;
    c.font = `900 56px ${FONT}`; c.textAlign = 'center';
    const w = Math.min(W - 80, c.measureText(d.banner.text).width + 120) * k, y = H * 0.36;
    c.fillStyle = '#e85d4a'; c.beginPath(); c.moveTo(W / 2 - w / 2 - 30, y - 44); c.lineTo(W / 2 + w / 2 + 30, y - 44); c.lineTo(W / 2 + w / 2, y); c.lineTo(W / 2 + w / 2 + 30, y + 44); c.lineTo(W / 2 - w / 2 - 30, y + 44); c.lineTo(W / 2 - w / 2, y); c.closePath(); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 6; c.stroke();
    if (k >= 1) outlined(c, d.banner.text, W / 2, y + 2, '#ffe066', 8);
    if (a > 0.45) { // the permanent bonus this relic brings
      const j = Math.min(1, (a - 0.45) * 5); c.font = `700 36px ${FONT}`;
      const sw = c.measureText(d.banner.sub).width + 70;
      c.globalAlpha = fade * j; c.fillStyle = '#fff6d6'; c.strokeStyle = '#4a2c16'; c.lineWidth = 5;
      c.beginPath(); c.roundRect(W / 2 - sw / 2, y + 62, sw, 62, 31); c.fill(); c.stroke();
      c.fillStyle = '#b3470e'; c.textBaseline = 'middle'; c.fillText(d.banner.sub, W / 2, y + 95);
    }
    c.restore();
  }
  if (d.paused) {
    c.fillStyle = 'rgba(20,14,28,0.5)'; c.fillRect(0, 0, W, H);
    c.font = `900 72px ${FONT}`; c.textAlign = 'center';
    outlined(c, d.paused, W / 2, H / 2, '#fff', 10);
  }
}

/** UPU 2: the nine-stage journey along the very top edge (y 4–28, above every other top-centre element). `fill` and
 *  `now` are 0–1 of the bar: the best ever, and where the blade in the air is */
export const JOURNEY_BOX = { x: W / 2 - 230, y: 4, w: 460, h: 24 } as const;
export function drawJourney(c: CanvasRenderingContext2D, d: { fill: number; now: number | null; label: string }): void {
  const { x, y, w, h } = JOURNEY_BOX, bx = x + 12, bw = w - 148, by = y + 8, gap = 3, seg = (bw - gap * 8) / 9;
  pill(c, x, y, w, h, 'rgba(47,35,56,0.78)');
  for (let i = 0; i < 9; i++) {
    const sx = bx + i * (seg + gap), k = Math.max(0, Math.min(1, d.fill * 9 - i));
    c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(sx, by, seg, 8);
    if (k > 0) { c.fillStyle = '#ffd23f'; c.fillRect(sx, by, Math.max(2, seg * k), 8); }
  }
  if (d.now !== null) {
    const i = Math.min(8, Math.floor(d.now * 9)), nx = bx + i * (seg + gap) + seg * Math.max(0, Math.min(1, d.now * 9 - i));
    c.fillStyle = '#7ee0ff'; c.strokeStyle = OUT; c.lineWidth = 2;
    c.beginPath(); c.arc(nx, by + 4, 6, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  c.font = `800 19px ${FONT}`; c.textAlign = 'right'; c.textBaseline = 'middle';
  c.fillStyle = '#fff'; c.fillText(d.label, x + w - 12, y + h / 2 + 1);
}

/** B2: shield + label at the top centre — the one free row on READY (the DOM button bar fills the bottom; the coach and
 *  the hint pill start lower; the tier toast is in flight only) */
function drawSaveChip(c: CanvasRenderingContext2D, text: string): void {
  c.font = `800 ${HUD_BODY_PX}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 66, x = W / 2 - w / 2, y = 37;
  pill(c, x, y, w, 46, 'rgba(47,35,56,0.6)'); box('freeSave', x, y, w, 46);
  const sx = x + 28, sy = y + 23;
  c.beginPath(); c.moveTo(sx, sy - 14); c.lineTo(sx + 12, sy - 9); c.quadraticCurveTo(sx + 11, sy + 8, sx, sy + 15); c.quadraticCurveTo(sx - 11, sy + 8, sx - 12, sy - 9); c.closePath();
  c.fillStyle = '#9cf08a'; c.strokeStyle = OUT; c.lineWidth = 3; c.lineJoin = 'round'; c.fill(); c.stroke();
  c.fillStyle = '#eaffe4'; c.fillText(text, x + 48, y + 24);
}

/** E28: two centred lines between the free-save chip and the goal card (y 92–166), narrow enough to clear both corners */
function drawEventBanner(c: CanvasRenderingContext2D, d: { title: string; sub: string }): void {
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `800 ${HUD_BODY_PX}px ${FONT}`;
  const tw = c.measureText(d.title).width;
  c.font = `700 ${HUD_BODY_PX - 4}px ${FONT}`;
  const w = Math.min(400, Math.max(tw, c.measureText(d.sub).width) + 40), x = W / 2 - w / 2, y = 92;
  c.fillStyle = 'rgba(47,35,56,0.82)'; c.beginPath(); c.roundRect(x, y, w, 74, 22); c.fill();
  c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.stroke(); box('event', x, y, w, 74);
  c.fillStyle = '#e8f6ff'; c.fillText(d.sub, W / 2, y + 53, w - 28);
  c.font = `800 ${HUD_BODY_PX}px ${FONT}`;
  c.fillStyle = '#ffe066'; c.fillText(d.title, W / 2, y + 22, w - 28);
}

/** B3: right column, right under the goal card (or in its place) — the left one has the Daily Run button and Pip's tip */
function drawSessionChip(c: CanvasRenderingContext2D, d: { text: string; done: boolean }, goalRows: number): void {
  c.font = `700 ${HUD_BODY_PX}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const w = c.measureText(d.text).width + (d.done ? 72 : 40), x = W - 24 - w, y = goalRows > 0 ? GOALS_TOP + goalsHeight(goalRows) + 10 : GOALS_TOP;
  pill(c, x, y, w, 46, 'rgba(47,35,56,0.6)'); box('session', x, y, w, 46);
  if (d.done) { // check mark, drawn: the font subsets have no such glyph
    c.strokeStyle = '#ffd23f'; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x + 20, y + 24); c.lineTo(x + 29, y + 33); c.lineTo(x + 45, y + 14); c.stroke(); c.lineCap = 'butt';
  }
  c.fillStyle = d.done ? '#ffe066' : '#ffffff'; c.fillText(d.text, x + (d.done ? 54 : 20), y + 24);
}

/** "Lv 3 ▮▮▯ ◆ 5", right-aligned in the gap under the haul (y 140–180; the goal card starts at 184) */
function drawGrowth(c: CanvasRenderingContext2D, d: { label: string; frac: number; gems: number }): void {
  c.font = `800 ${HUD_BODY_PX}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const lw = c.measureText(d.label).width, gw = c.measureText(`${d.gems}`).width, barW = 96;
  const w = 18 + lw + 12 + barW + 16 + 26 + 8 + gw + 18, h = 40, x = W - 24 - w, y = 140, cy = y + h / 2 + 1;
  pill(c, x, y, w, h, 'rgba(47,35,56,0.66)'); box('growth', x, y, w, h);
  c.fillStyle = '#ffffff'; c.fillText(d.label, x + 18, cy);
  const bx = x + 18 + lw + 12;
  c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.roundRect(bx, cy - 6, barW, 12, 6); c.fill();
  c.fillStyle = '#9cf08a'; c.beginPath(); c.roundRect(bx, cy - 6, Math.max(12, barW * Math.max(0, Math.min(1, d.frac))), 12, 6); c.fill();
  const gx = bx + barW + 16 + 13;
  c.beginPath(); c.moveTo(gx - 8, cy - 11); c.lineTo(gx + 8, cy - 11); c.lineTo(gx + 13, cy - 3); c.lineTo(gx, cy + 12); c.lineTo(gx - 13, cy - 3); c.closePath();
  c.fillStyle = '#5cd6ff'; c.strokeStyle = OUT; c.lineWidth = 3; c.lineJoin = 'round'; c.fill(); c.stroke();
  c.fillStyle = '#ffffff'; c.fillText(`${d.gems}`, gx + 21, cy);
}

const GOALS_TOP = 184;
const goalsHeight = (rows: number): number => rows * (HUD_BODY_PX + 26) + 18;
/** A2: right-aligned card below the haul (y ≥ 184: clear of the coach chips and the top-centre hint pill) */
function drawGoals(c: CanvasRenderingContext2D, goals: readonly { text: string; frac: number; done: boolean }[]): void {
  const fs = HUD_BODY_PX, padX = 22, rowH = fs + 26, top = GOALS_TOP;
  c.font = `700 ${fs}px ${FONT}`;
  const w = Math.min(560, Math.max(260, ...goals.map((g) => c.measureText(g.text).width)) + padX * 2);
  const x = W - 24 - w, h = goalsHeight(goals.length);
  c.fillStyle = 'rgba(47,35,56,0.66)'; c.beginPath(); c.roundRect(x, top, w, h, 22); c.fill();
  box('goals', x, top, w, h);
  c.textAlign = 'left'; c.textBaseline = 'middle';
  goals.forEach((g, i) => {
    const y = top + 12 + i * rowH;
    c.fillStyle = g.done ? '#ffe066' : '#ffffff'; c.fillText(g.text, x + padX, y + fs / 2 + 2, w - padX * 2);
    const by = y + fs + 6, bw = w - padX * 2;
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.roundRect(x + padX, by, bw, 9, 4.5); c.fill();
    c.fillStyle = g.done ? '#ffd23f' : '#7ee0ff'; c.beginPath(); c.roundRect(x + padX, by, Math.max(9, bw * Math.max(0, Math.min(1, g.frac))), 9, 4.5); c.fill();
  });
}

/** IMPROVEMENTS E17 ③: the tier toast — drops in at the top centre, holds, fades (2.2 s); above the hint pill's row */
export const TIER_TOAST_SEC = 2.2;
function drawTierToast(c: CanvasRenderingContext2D, d: { text: string; tag: string | null; color: string; age: number }): void {
  const a = d.age, drop = Math.min(1, a * 6), fade = Math.max(0, Math.min(1, (TIER_TOAST_SEC - a) * 3));
  if (fade <= 0) return;
  c.save(); c.globalAlpha = fade;
  c.font = `900 ${HUD_BODY_PX + 8}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(d.text).width;
  c.font = `900 ${HUD_BODY_PX - 4}px ${FONT}`;
  const gw = d.tag ? c.measureText(d.tag).width + 28 : 0;
  const w = tw + 56 + (gw ? gw + 12 : 0), h = 54, x = W / 2 - w / 2, y = 36 - (1 - drop) * 6;
  pill(c, x, y, w, h, 'rgba(26,20,52,0.86)');
  c.strokeStyle = d.color; c.lineWidth = 3; c.beginPath(); c.roundRect(x + 2, y + 2, w - 4, h - 4, (h - 4) / 2); c.stroke();
  box('tier', x, y, w, h);
  c.font = `900 ${HUD_BODY_PX + 8}px ${FONT}`;
  c.fillStyle = d.color; c.fillText(d.text, x + 28 + tw / 2, y + h / 2 + 1);
  if (d.tag) {
    const gx = x + 28 + tw + 12;
    c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(gx, y + 11, gw, h - 22, (h - 22) / 2); c.fill();
    c.font = `900 ${HUD_BODY_PX - 4}px ${FONT}`; c.fillStyle = '#3b2a10'; c.fillText(d.tag, gx + gw / 2, y + h / 2 + 1);
  }
  c.restore();
}
