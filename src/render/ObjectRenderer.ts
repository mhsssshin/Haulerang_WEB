// World objects (the same painted sprites as the haul stack). Draws the sim's active pool (read-only).
import { drawCapsule } from './ItemIcons';
import { FONT } from '../core/fonts';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import type { Spawn } from '../game/sim/ChunkSpawner';
import type { Camera } from './Camera';
import { drawItem, halo } from './Items';
import { OBJECTS } from '../game/data/objects';

const UPDRAFT = '#7ec8ff', KITE = '#ff8fb1';
/** updrafts are light and cyan, downdrafts dark and violet */
export const WIND_UP = '#8fefff', WIND_DOWN = '#8a63e0';
const WIND_RGB = { up: '110,225,255', down: '84,52,170' } as const;

/** A column of moving air: soft-edged body, fast streaks and big arrows. `power` 1 = waiting, up to 2 while it fires. */
export function drawWindColumn(c: CanvasRenderingContext2D, x: number, halfPx: number, sign: 1 | -1, t: number, alpha = 1, power = 1): void {
  const up = sign > 0, rgb = up ? WIND_RGB.up : WIND_RGB.down, w = Math.max(38, halfPx) * (0.8 + 0.2 * power);
  if (x < -w || x > W + w) return;
  c.save();
  c.globalAlpha = alpha;
  const g = c.createLinearGradient(x - w, 0, x + w, 0), a = Math.min(0.75, (up ? 0.32 : 0.34) * power);
  g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.3, `rgba(${rgb},${a})`); g.addColorStop(0.7, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - w, 0, w * 2, H);
  c.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const len = 70 + (i * 37) % 90, span = H + len * 2, speed = (520 + (i * 97) % 380) * power;
    const run = (i * 211 + t * speed) % span, y = up ? H + len - run : run - len;
    const sx = x + (((i * 53) % 100) / 50 - 1) * w * 0.72;
    c.strokeStyle = up || i % 3 === 0 ? 'rgba(255,255,255,0.6)' : 'rgba(200,180,255,0.6)'; c.lineWidth = 2 + i % 3;
    c.beginPath(); c.moveTo(sx, y); c.lineTo(sx, y + (up ? len : -len)); c.stroke();
  }
  const aw = Math.min(30, w * 0.55), gap = 170;
  c.lineJoin = 'round';
  for (let i = -1; i <= H / gap + 1; i++) {
    const y = up ? H - ((i * gap + t * 260 * power) % (H + gap * 2)) + gap : ((i * gap + t * 260 * power) % (H + gap * 2)) - gap, d = up ? -aw * 0.6 : aw * 0.6;
    c.beginPath(); c.moveTo(x - aw, y - d); c.lineTo(x, y + d); c.lineTo(x + aw, y - d);
    c.strokeStyle = up ? 'rgba(20,90,140,0.55)' : 'rgba(40,18,90,0.75)'; c.lineWidth = 13; c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 7; c.stroke();
  }
  c.restore();
}

/** E25: the mark of sky lane loot — a dark disc (reads on a light sky) inside a gold ring (reads on dusk and space),
 *  with a twinkle going round */
function skyBadge(c: CanvasRenderingContext2D, x: number, y: number, r: number, t: number): void {
  c.beginPath(); c.arc(x, y, r * 1.55, 0, Math.PI * 2);
  c.fillStyle = 'rgba(23,17,61,0.32)'; c.fill();
  c.lineWidth = 3; c.strokeStyle = '#ffd23f'; c.stroke();
  const a = t * 2.4, sx = x + Math.cos(a) * r * 1.55, sy = y + Math.sin(a) * r * 1.55, s = 5 + 2 * Math.sin(t * 7);
  c.beginPath(); c.moveTo(sx, sy - s); c.lineTo(sx + s * 0.3, sy - s * 0.3); c.lineTo(sx + s, sy); c.lineTo(sx + s * 0.3, sy + s * 0.3);
  c.lineTo(sx, sy + s); c.lineTo(sx - s * 0.3, sy + s * 0.3); c.lineTo(sx - s, sy); c.lineTo(sx - s * 0.3, sy - s * 0.3); c.closePath();
  c.fillStyle = '#ffffff'; c.fill();
}

/** E28: golden fruit — a solid gold disc with a bright rim and a slow pulse, under the same fruit sprite */
function goldMark(c: CanvasRenderingContext2D, x: number, y: number, r: number, t: number): void {
  c.beginPath(); c.arc(x, y, r * (1.4 + 0.08 * Math.sin(t * 6)), 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,206,46,0.85)'; c.fill();
  c.lineWidth = 3; c.strokeStyle = '#fff6b8'; c.stroke();
}

export function drawObjects(c: CanvasRenderingContext2D, cam: Camera, objs: readonly Spawn[], t: number, magnet: { x: number; y: number; r: number; drawn?: boolean } | null, altY: (x: number, y: number) => number, treasureLabel = ''): void {
  const k = Math.max(0.55, cam.z);
  for (const o of objs) {
    let x = cam.sx(o.x), ky = 0;
    if (magnet && o.kind !== 'relic' && !o.band && !OBJECTS[o.kind].hazard) { // Magno: loot leans towards the blade before it snaps on
      const dx = magnet.x - o.x, dy = magnet.y - (magnet.drawn ? altY(o.x, o.y) : o.y); // E23: drawn heights on the way home
      const d = Math.hypot(dx, dy), f = Math.max(0, 1 - d / (magnet.r * 2.4));
      x += dx * f * 0.6 * cam.z; ky = -dy * f * 0.6 * cam.z;
    }
    if (x < -120 || x > W + 120) continue;
    if (o.kind === 'relic') {
      // a post with the relic on top, glowing so it reads at any zoom
      const gy = cam.sy(0), y = cam.sy(altY(o.x, o.y)), r = Math.max(18, o.r * cam.z * 1.2);
      c.lineCap = 'round';
      c.strokeStyle = '#6e4423'; c.lineWidth = 9; c.beginPath(); c.moveTo(x, gy + 2); c.lineTo(x, y); c.stroke();
      c.strokeStyle = '#b57b45'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 2, gy + 1); c.lineTo(x - 2, y); c.stroke();
      c.lineCap = 'butt';
      halo(c, x, y, r * (2.5 + 0.2 * Math.sin(t * 4)));
      drawItem(c, 'relic', x, y, r);
      continue;
    }
    if (o.treasure) { // the first treasure: a big golden acorn with turning rays and its name (band = any height snags it)
      const y = cam.sy(altY(o.x, o.y)), r = Math.max(26, o.r * cam.z * 1.8);
      halo(c, x, y, r * (2.6 + 0.3 * Math.sin(t * 5)), 1);
      c.strokeStyle = '#ffd23f'; c.lineWidth = 5; c.lineCap = 'round';
      for (let i = 0; i < 8; i++) { const a = t * 1.5 + i * Math.PI / 4; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3); c.lineTo(x + Math.cos(a) * r * 1.75, y + Math.sin(a) * r * 1.75); c.stroke(); }
      c.lineCap = 'butt';
      drawItem(c, 'goldenAcorn', x, y, r);
      c.font = `900 26px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#2f2338'; c.strokeText(treasureLabel, x, y - r * 2.1); c.fillStyle = '#ffe066'; c.fillText(treasureLabel, x, y - r * 2.1);
      continue;
    }
    if (o.band) {
      drawWindColumn(c, x, o.r * cam.z, o.gustSign, t);
      continue;
    }
    const y = cam.sy(altY(o.x, o.y)) + ky, r = o.r * k;
    if (o.sky) skyBadge(c, x, y, r, t + o.id);
    if (o.gold) goldMark(c, x, y, r, t + o.id); // E28
    if (o.kind === 'capsule') { halo(c, x, y, r * (2.2 + 0.3 * Math.sin(t * 6 + o.id)), 0.9); drawCapsule(c, x, y, r, t); continue; } // E7
    if (o.kind === 'star' || o.kind === 'comet' || o.kind === 'planetGem') { halo(c, x, y, r * (2.3 + 0.25 * Math.sin(t * 5 + o.id)), 0.9); drawItem(c, o.kind, x, y, r); continue; } // E5
    if (o.kind === 'apple' || o.kind === 'pear' || o.kind === 'melon' || o.kind === 'gem' || o.kind === 'goldenAcorn') {
      halo(c, x, y, r * 1.9, 0.8);
      drawItem(c, o.kind, x, y, r);
      continue;
    }
    if (o.kind === 'dandelionCloud') { drawItem(c, o.kind, x, y, r * 1.5); continue; }
    if (o.kind === 'whirlFeather') { c.save(); c.translate(x, y); c.rotate(0.6 + Math.sin(t * 3) * 0.2); drawItem(c, o.kind, 0, 0, r); c.restore(); continue; }
    c.beginPath();
    switch (o.kind) {
      case 'updraftRing':
        c.lineWidth = 12; c.strokeStyle = 'rgba(126,200,255,0.3)'; c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.lineWidth = 5; c.strokeStyle = UPDRAFT; c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
        for (let i = 0; i < 3; i++) { // arrows rising through the ring: it lifts
          const f = (t * 1.4 + i / 3) % 1, ay = y + r * (0.9 - 1.8 * f), aw = r * 0.34;
          c.globalAlpha = Math.sin(f * Math.PI); c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath(); c.moveTo(x - aw, ay + aw * 0.6); c.lineTo(x, ay); c.lineTo(x + aw, ay + aw * 0.6); c.stroke();
        }
        c.globalAlpha = 1; c.lineCap = 'butt';
        break;
      case 'kiteString': c.lineWidth = 3; c.strokeStyle = KITE; c.moveTo(x - r, y + r * 2); c.quadraticCurveTo(x, y, x + r, y - r * 2); c.stroke(); break;
      default: break;
    }
  }
}
