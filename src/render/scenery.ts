// Near props and sky pieces for the biome backdrops (PRD §9/§14 art pass): lit, outlined vector shapes with
// gradients and highlights. Deterministic by hash (no Math.random). Drawn by WorldRenderer; never reads sim state.
import type { BiomeCore } from '../game/data/types';
import { shade, sphere, vgrad, gloss } from './paint';

type Ctx = CanvasRenderingContext2D;
export const OUTLINE = '#3a2a3f';

/** a lit tree: shaded trunk with bark lines, three-lobe canopy with leaf highlights and fruit */
export function tree(c: Ctx, sx: number, base: number, size: number, h: number, b: BiomeCore): void {
  const tw = 14 * size / 70, th = size * 1.15;
  c.fillStyle = vgrad(c, base - th, base, '#8a5a35', 0.12, -0.2);
  c.beginPath(); c.roundRect(sx - tw / 2, base - th, tw, th, tw * 0.3); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(70,40,20,0.45)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(sx - tw * 0.15, base - th * 0.8); c.lineTo(sx - tw * 0.1, base - th * 0.3); c.stroke();
  c.strokeStyle = OUTLINE; c.lineWidth = 4;
  const leaf = (h & 1) ? '#5daa4c' : b.palette.near;
  const cy = base - size * 1.45, r = size * 0.72;
  // canopy silhouette: outline once around three lobes, then lit fills on top
  const lobes: Array<[number, number, number]> = [[-0.42, 0.16, 0.6], [0.42, 0.18, 0.58], [0, -0.18, 0.78]];
  c.beginPath(); for (const [dx, dy, k] of lobes) { c.moveTo(sx + dx * r + k * r, cy + dy * r); c.arc(sx + dx * r, cy + dy * r, k * r, 0, Math.PI * 2); }
  c.lineWidth = 8; c.stroke(); c.lineWidth = 4;
  for (const [dx, dy, k] of lobes) { c.fillStyle = sphere(c, sx + dx * r, cy + dy * r, k * r, leaf, 0.32, -0.3); c.beginPath(); c.arc(sx + dx * r, cy + dy * r, k * r, 0, Math.PI * 2); c.fill(); }
  // leaf highlights: small light crescents on the upper left of the crown
  c.fillStyle = shade(leaf, 0.42);
  for (let k = 0; k < 4; k++) {
    const a = -2.3 + k * 0.42, rr = r * 0.55;
    c.beginPath(); c.ellipse(sx + Math.cos(a) * rr * 0.9, cy - r * 0.12 + Math.sin(a) * rr * 0.75, r * 0.13, r * 0.07, a + 1.2, 0, Math.PI * 2); c.fill();
  }
  // fruit dots, each with a tiny shine
  for (let k = 0; k < 4; k++) {
    const a = ((h >>> (k * 5)) % 628) / 100, rr = r * 0.48, fx = sx + Math.cos(a) * rr, fy = cy + Math.sin(a) * rr * 0.8, fr = size * 0.085;
    c.fillStyle = sphere(c, fx, fy, fr, b.palette.accent); c.beginPath(); c.arc(fx, fy, fr, 0, Math.PI * 2); c.fill();
  }
}

export function windmill(c: Ctx, sx: number, base: number, size: number, t: number): void {
  c.fillStyle = vgrad(c, base - size * 1.6, base, '#f2e6cf', 0.2, -0.15);
  c.beginPath(); c.moveTo(sx - size * 0.3, base); c.lineTo(sx - size * 0.18, base - size * 1.6); c.lineTo(sx + size * 0.18, base - size * 1.6); c.lineTo(sx + size * 0.3, base); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(120,90,60,0.18)'; c.beginPath(); c.moveTo(sx + size * 0.05, base); c.lineTo(sx + size * 0.08, base - size * 1.6); c.lineTo(sx + size * 0.18, base - size * 1.6); c.lineTo(sx + size * 0.3, base); c.closePath(); c.fill();
  c.fillStyle = '#7a4a2a'; c.beginPath(); c.roundRect(sx - size * 0.08, base - size * 0.36, size * 0.16, size * 0.36, size * 0.08); c.fill(); c.stroke();
  c.fillStyle = vgrad(c, base - size * 1.95, base - size * 1.6, '#c0533f', 0.25, -0.2);
  c.beginPath(); c.moveTo(sx - size * 0.26, base - size * 1.6); c.lineTo(sx, base - size * 1.95); c.lineTo(sx + size * 0.26, base - size * 1.6); c.closePath(); c.fill(); c.stroke();
  c.save(); c.translate(sx, base - size * 1.55); c.rotate(t * 0.8);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.fillStyle = '#fffaf0'; c.beginPath(); c.rect(size * 0.08, -size * 0.1, size * 0.82, size * 0.2); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(150,120,90,0.55)'; c.lineWidth = 2;
    for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(size * (0.08 + k * 0.2), -size * 0.1); c.lineTo(size * (0.08 + k * 0.2), size * 0.1); c.stroke(); }
    c.strokeStyle = OUTLINE; c.lineWidth = 4;
  }
  c.fillStyle = '#c0533f'; c.beginPath(); c.arc(0, 0, size * 0.09, 0, Math.PI * 2); c.fill(); c.stroke();
  c.restore();
}

export function hay(c: Ctx, sx: number, base: number, size: number): void {
  const y = base - size * 0.35;
  c.fillStyle = sphere(c, sx, y, size * 0.5, '#e8c05a', 0.35, -0.25);
  c.beginPath(); c.ellipse(sx, y, size * 0.5, size * 0.36, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = '#c99a32'; c.lineWidth = 3;
  for (const k of [0.2, 0.34]) { c.beginPath(); c.ellipse(sx, y, size * k * 1.2, size * k, 0, 0, Math.PI * 2); c.stroke(); }
  c.strokeStyle = 'rgba(255,240,190,0.8)'; c.lineWidth = 2;
  for (let k = 0; k < 5; k++) { const a = -2.6 + k * 0.3; c.beginPath(); c.moveTo(sx + Math.cos(a) * size * 0.4, y + Math.sin(a) * size * 0.28); c.lineTo(sx + Math.cos(a) * size * 0.47, y + Math.sin(a) * size * 0.34); c.stroke(); }
  c.strokeStyle = OUTLINE; c.lineWidth = 4;
}

export function lighthouse(c: Ctx, sx: number, base: number, size: number): void {
  // beam: a soft cone behind the lamp
  const ly = base - size * 2.7;
  const beam = c.createLinearGradient(sx, ly, sx - size * 3, ly);
  beam.addColorStop(0, 'rgba(255,240,160,0.55)'); beam.addColorStop(1, 'rgba(255,240,160,0)');
  c.fillStyle = beam; c.beginPath(); c.moveTo(sx, ly); c.lineTo(sx - size * 3, ly - size * 0.5); c.lineTo(sx - size * 3, ly + size * 0.5); c.closePath(); c.fill();
  for (let i = 0; i < 4; i++) {
    const x = sx - size * (0.32 - i * 0.03), y = base - size * (0.6 + i * 0.6), w = size * (0.64 - i * 0.06);
    const g = c.createLinearGradient(x, 0, x + w, 0);
    const col = i % 2 ? '#e85d4a' : '#fdf6ec';
    g.addColorStop(0, shade(col, -0.12)); g.addColorStop(0.35, shade(col, 0.2)); g.addColorStop(1, shade(col, -0.3));
    c.fillStyle = g; c.fillRect(x, y, w, size * 0.6); c.strokeRect(x, y, w, size * 0.6);
  }
  c.fillStyle = sphere(c, sx, ly, size * 0.2, '#ffe680', 0.5, -0.1); c.beginPath(); c.arc(sx, ly, size * 0.2, 0, Math.PI * 2); c.fill(); c.stroke();
}

export function rock(c: Ctx, sx: number, base: number, size: number, color: string): void {
  c.fillStyle = vgrad(c, base - size, base, color, 0.25, -0.3);
  c.beginPath(); c.moveTo(sx - size * 0.7, base); c.lineTo(sx - size * 0.4, base - size * 0.8); c.lineTo(sx + size * 0.2, base - size); c.lineTo(sx + size * 0.7, base); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.beginPath(); c.moveTo(sx - size * 0.4, base - size * 0.8); c.lineTo(sx + size * 0.2, base - size); c.lineTo(sx - size * 0.05, base - size * 0.55); c.closePath(); c.fill();
  c.fillStyle = 'rgba(40,30,40,0.18)';
  c.beginPath(); c.moveTo(sx + size * 0.2, base - size); c.lineTo(sx + size * 0.7, base); c.lineTo(sx + size * 0.15, base); c.closePath(); c.fill();
}

export function mesa(c: Ctx, sx: number, base: number, size: number, h: number): void {
  const hh = size * (1.2 + (h % 5) / 5);
  const g = c.createLinearGradient(sx - size * 0.6, 0, sx + size * 0.6, 0);
  g.addColorStop(0, '#e0915e'); g.addColorStop(0.5, '#c8774a'); g.addColorStop(1, '#9a5634');
  c.fillStyle = g; c.beginPath(); c.moveTo(sx - size * 0.6, base); c.lineTo(sx - size * 0.45, base - hh); c.lineTo(sx + size * 0.45, base - hh); c.lineTo(sx + size * 0.6, base); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#f0b27a'; c.fillRect(sx - size * 0.45, base - hh, size * 0.9, size * 0.08);
  c.strokeStyle = 'rgba(120,60,30,0.45)'; c.lineWidth = 3;
  for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(sx - size * 0.5, base - hh * k / 4); c.lineTo(sx + size * 0.5, base - hh * k / 4); c.stroke(); }
  c.strokeStyle = OUTLINE; c.lineWidth = 4;
}

export function island(c: Ctx, sx: number, y: number, size: number, b: BiomeCore): void {
  c.fillStyle = vgrad(c, y, y + size * 0.7, b.palette.near, 0.15, -0.35);
  c.beginPath(); c.moveTo(sx - size * 0.8, y); c.lineTo(sx + size * 0.8, y); c.lineTo(sx + size * 0.2, y + size * 0.6); c.lineTo(sx - size * 0.1, y + size * 0.7); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = sphere(c, sx, y - size * 0.1, size * 0.85, '#ffffff', 0, -0.12);
  c.beginPath(); c.ellipse(sx, y, size * 0.85, size * 0.22, 0, Math.PI, 0); c.fill(); c.stroke();
  gloss(c, sx - size * 0.3, y - size * 0.1, size * 0.22, size * 0.05, -0.1, 0.8);
}

/** a puffy cloud: shaded underside, bright crown, soft outline (sky layer, cached as sprites by WorldRenderer) */
export function cloud(c: Ctx, cx: number, cy: number, w: number, tint: string): void {
  const puffs: Array<[number, number, number]> = [[-0.32, 0.05, 0.3], [-0.08, -0.14, 0.36], [0.22, -0.05, 0.3], [0.4, 0.08, 0.22], [-0.48, 0.12, 0.2]];
  c.fillStyle = shade(tint, -0.16);
  c.beginPath(); c.roundRect(cx - w * 0.6, cy, w * 1.15, w * 0.2, w * 0.1); c.fill();
  for (const [dx, dy, r] of puffs) {
    const g = c.createRadialGradient(cx + dx * w - r * w * 0.3, cy + dy * w - r * w * 0.45, r * w * 0.1, cx + dx * w, cy + dy * w, r * w);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, tint); g.addColorStop(1, shade(tint, -0.14));
    c.fillStyle = g; c.beginPath(); c.arc(cx + dx * w, cy + dy * w, r * w, 0, Math.PI * 2); c.fill();
  }
}
