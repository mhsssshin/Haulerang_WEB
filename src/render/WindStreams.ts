// The wind in the world (read-only): thin translucent streams that flow the way the air moves — sideways in the Cliffs'
// sea bands, upwards in the Canyon's columns. They replace the heavy <<< >>> and ^ marks (owner feedback: "too messy").
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { windAxAt, SEA_BAND_PX } from '../game/sim/Wind';
import type { Camera } from './Camera';

type Ctx = CanvasRenderingContext2D;

/** what the last frame drew (test hook): sideways ribbons (of them tailwind / headwind), vertical columns, and chevron
 *  marks in the world */
export const windStats = { ribbons: 0, tail: 0, head: 0, columns: 0, chevrons: 0 };
export function resetWindStats(): void { Object.assign(windStats, { ribbons: 0, tail: 0, head: 0, columns: 0, chevrons: 0 }); }

const LANES = 5;
const SEGMENTS = 12;
/** stream speed (logical px/s) per unit of sim wind (px/s²): the coast's 40 flows at 240 */
const FLOW_PER_AX = 6;
/** a stream fades out over this much before the edge of its band */
const EDGE_FADE = 60;
const TAIL = ['#ffffff', '#c9f6ff'] as const, HEAD = ['#ffc9b8', '#ffd9a8'] as const;

/** the sea-wind bands on screen: a few long, soft, gently waving lines each, never outside the band */
export function drawSeaStreams(c: Ctx, cam: Camera, seed: number, t: number): void {
  const left = cam.x - W / 2 / cam.z, right = cam.x + W / 2 / cam.z;
  c.save(); c.lineCap = 'butt';
  for (let b = Math.max(0, Math.floor(left / SEA_BAND_PX)); b * SEA_BAND_PX <= right; b++) {
    const ax = windAxAt(seed, b * SEA_BAND_PX);
    if (ax === 0) continue;
    const x0 = cam.sx(b * SEA_BAND_PX), x1 = cam.sx((b + 1) * SEA_BAND_PX), bw = x1 - x0;
    if (x1 < 0 || x0 > W) continue;
    const dir = ax > 0 ? 1 : -1, speed = Math.abs(ax) * FLOW_PER_AX, colors = ax > 0 ? TAIL : HEAD;
    for (let lane = 0; lane < LANES; lane++) {
      const len = Math.min(160 + ((lane * 97 + b * 53) % 260), bw * 0.85), span = bw + len;
      const run = (lane * 0.37 * span + b * 71 + t * speed * (1 + (lane % 3) * 0.12)) % span;
      const start = dir > 0 ? x0 + run - len : x1 - run;
      const y = H * (0.24 + lane * 0.105) + ((b * 29) % 24);
      const wave = (x: number): number => y + Math.sin((x - x0) * 0.018 + lane * 1.7 + t * 1.5 * dir) * 11;
      c.strokeStyle = colors[lane % 2] ?? colors[0]; c.lineWidth = 2 + (lane % 3) * 1.5;
      let drawn = false;
      for (let s = 0; s < SEGMENTS; s++) {
        const a = Math.max(x0, start + (len * s) / SEGMENTS), z = Math.min(x1, start + (len * (s + 1)) / SEGMENTS);
        if (z <= a || z < 0 || a > W) continue;
        const m = (a + z) / 2, edge = Math.max(0, Math.min(1, Math.min(m - x0, x1 - m) / EDGE_FADE));
        const alpha = (ax > 0 ? 0.35 : 0.32) * Math.sqrt(Math.sin((Math.PI * (s + 0.5)) / SEGMENTS)) * edge; // long body, soft ends
        if (alpha < 0.02) continue;
        c.globalAlpha = alpha;
        c.beginPath(); c.moveTo(a, wave(a)); c.lineTo(m, wave(m)); c.lineTo(z, wave(z)); c.stroke();
        drawn = true;
      }
      if (drawn) { windStats.ribbons++; if (ax > 0) windStats.tail++; else windStats.head++; }
    }
    if (ax > 0) { // a tailwind carries a few specks of dust
      c.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i++) {
        const run = (i * 0.31 * bw + t * speed * 1.3) % bw, edge = Math.max(0, Math.min(1, Math.min(run, bw - run) / EDGE_FADE));
        c.globalAlpha = 0.35 * edge;
        c.beginPath(); c.arc(x0 + run, H * (0.3 + i * 0.13) + Math.sin(t * 2 + i) * 8, 2.5, 0, Math.PI * 2); c.fill();
      }
    }
  }
  c.restore();
}

/** thin streams flowing up (dir 1) or down (-1) inside a column of half-width `half`, fading at both ends */
export function drawColumnStreams(c: Ctx, x: number, half: number, dir: 1 | -1, t: number, color: string, alpha: number): void {
  if (x < -half || x > W + half) return;
  c.save(); c.strokeStyle = color; c.lineCap = 'butt';
  const top = H * 0.08, bottom = H * 0.86, height = bottom - top;
  for (let i = 0; i < 4; i++) {
    const len = 180 + ((i * 89) % 160), span = height + len, run = (i * 173 + t * (230 + i * 25)) % span;
    const start = dir > 0 ? bottom - run : top + run - len, lx = x + (i / 3 - 0.5) * half * 1.3;
    const wave = (y: number): number => lx + Math.sin(y * 0.022 + i * 1.9 - t * 2 * dir) * 7;
    c.lineWidth = 2 + (i % 2) * 1.5;
    for (let s = 0; s < SEGMENTS; s++) {
      const a = Math.max(top, start + (len * s) / SEGMENTS), z = Math.min(bottom, start + (len * (s + 1)) / SEGMENTS);
      if (z <= a) continue;
      c.globalAlpha = alpha * Math.sin((Math.PI * (s + 0.5)) / SEGMENTS);
      c.beginPath(); c.moveTo(wave(a), a); c.lineTo(wave((a + z) / 2), (a + z) / 2); c.lineTo(wave(z), z); c.stroke();
    }
  }
  c.restore();
  windStats.columns++;
}
