// E13: the power slot over Pip's head — three reels that blur, then thunk to a stop at ticks 8 / 16 / 24 (0.4 s);
// matching reels glow gold. Arcade "power slot" look only: no coins, chips or betting imagery.
import type { SlotSymbol } from '../game/data/slot';
import { SLOT, SLOT_SYMBOLS } from '../game/data/slot';
import { drawItemIcon } from './ItemIcons';
import { drawItem } from './Items';
import { FONT } from '../core/fonts';

type Ctx = CanvasRenderingContext2D;
const CELL = 74, GAP = 10, H = 88;
export const SLOT_W = CELL * 3 + GAP * 2 + 24;

/** one symbol centred at (x, y), radius r */
export function drawSymbol(c: Ctx, s: SlotSymbol, x: number, y: number, r: number): void {
  switch (s) {
    case 'seven':
      c.save(); c.font = `900 ${Math.round(r * 2.1)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineJoin = 'round'; c.lineWidth = r * 0.34; c.strokeStyle = '#2f2338'; c.strokeText('7', x, y + r * 0.08);
      c.fillStyle = '#ff4d4d'; c.fillText('7', x, y + r * 0.08);
      c.fillStyle = 'rgba(255,240,160,0.9)'; c.fillText('7', x - r * 0.06, y - r * 0.02); c.fillStyle = '#ff4d4d'; c.fillText('7', x + r * 0.02, y + r * 0.1);
      c.restore(); break;
    case 'fire':
      c.save(); c.lineJoin = 'round'; c.lineWidth = Math.max(2, r * 0.13); c.strokeStyle = '#2f2338';
      c.fillStyle = '#ff7a1a'; c.beginPath(); c.moveTo(x, y - r); c.bezierCurveTo(x + r * 0.9, y - r * 0.2, x + r * 0.85, y + r * 0.9, x, y + r * 0.9); c.bezierCurveTo(x - r * 0.85, y + r * 0.9, x - r * 0.9, y - r * 0.1, x - r * 0.2, y - r * 0.4); c.quadraticCurveTo(x - r * 0.1, y - r * 0.1, x, y - r); c.fill(); c.stroke();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(x, y - r * 0.2); c.bezierCurveTo(x + r * 0.45, y + r * 0.2, x + r * 0.4, y + r * 0.75, x, y + r * 0.75); c.bezierCurveTo(x - r * 0.4, y + r * 0.75, x - r * 0.45, y + r * 0.25, x, y - r * 0.2); c.fill();
      c.restore(); break;
    case 'rocket': drawItemIcon(c, 'rocket', x, y, r); break;
    case 'magnet': drawItemIcon(c, 'magnet', x, y, r); break;
    case 'star': drawItem(c, 'star', x, y, r * 0.8); break;
    case 'clover':
      c.save(); c.lineWidth = Math.max(2, r * 0.12); c.strokeStyle = '#2f2338'; c.fillStyle = '#4fc04a';
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42 - r * 0.08, r * 0.38, 0, Math.PI * 2); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(x, y + r * 0.2); c.quadraticCurveTo(x + r * 0.15, y + r * 0.7, x + r * 0.4, y + r * 0.95); c.stroke();
      c.restore(); break;
  }
}

export interface SlotView { reels: readonly SlotSymbol[]; ticks: number; t: number; alpha?: number }

/** the panel centred at cx with its top at y; returns its box */
export function drawSlotReels(c: Ctx, cx: number, y: number, v: SlotView): { x: number; y: number; w: number; h: number } {
  const x0 = Math.max(12, cx - SLOT_W / 2);
  const all = v.ticks >= SLOT.stopTicks[2];
  const [a, b, d] = v.reels;
  const hot = all ? [a === b || a === d, a === b || b === d, a === d || b === d] : [false, false, false];
  c.save(); c.globalAlpha = v.alpha ?? 1;
  // the cabinet: a candy-purple arcade frame with bulbs
  c.fillStyle = '#3b2a48'; c.strokeStyle = '#ffd23f'; c.lineWidth = 5;
  c.beginPath(); c.roundRect(x0, y, SLOT_W, H, 18); c.fill(); c.stroke();
  for (let k = 0; k < 9; k++) { c.fillStyle = (Math.floor(v.t * 10) + k) % 2 ? '#fff3a0' : '#ff8a3d'; c.beginPath(); c.arc(x0 + 18 + k * (SLOT_W - 36) / 8, y + 4, 4, 0, Math.PI * 2); c.fill(); }
  for (let i = 0; i < 3; i++) {
    const cx0 = x0 + 12 + i * (CELL + GAP), cy = y + H / 2 + 2, stop = SLOT.stopTicks[i] ?? 24;
    c.save();
    c.fillStyle = hot[i] ? '#fff3a0' : '#fff8e8'; c.beginPath(); c.roundRect(cx0, y + 12, CELL, H - 20, 10); c.fill();
    c.clip();
    const sym = v.reels[i];
    if (v.ticks < stop || !sym) { // blurred spin: symbols race down the window
      const sp = v.t * 22 + i * 1.7, k = Math.floor(sp), f = sp - k;
      for (let j = -1; j <= 1; j++) {
        const s = SLOT_SYMBOLS[((k - j) % SLOT_SYMBOLS.length + SLOT_SYMBOLS.length) % SLOT_SYMBOLS.length] ?? 'fire';
        c.globalAlpha = (v.alpha ?? 1) * 0.55; drawSymbol(c, s, cx0 + CELL / 2, cy + (j + f) * (H - 20), 24);
      }
      c.globalAlpha = v.alpha ?? 1;
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(cx0, y + 12, CELL, 8);
    } else { // stopped: a thunk (overshoot and settle)
      const age = (v.ticks - stop) / 60, bob = age < 0.15 ? Math.sin((age / 0.15) * Math.PI) * -6 : 0;
      drawSymbol(c, sym, cx0 + CELL / 2, cy + bob, hot[i] ? 28 + 2 * Math.sin(v.t * 14) : 26);
    }
    c.restore();
    if (hot[i]) { c.save(); c.shadowColor = '#ffd23f'; c.shadowBlur = 18; c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.beginPath(); c.roundRect(cx0, y + 12, CELL, H - 20, 10); c.stroke(); c.restore(); }
  }
  c.restore();
  return { x: x0, y, w: SLOT_W, h: H };
}
