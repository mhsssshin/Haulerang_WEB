// Biome backdrops (PRD §9/§14): sky gradient, a cached far layer per biome (rebuilt after context loss / resize /
// visibility), a mid layer and near props with parallax, the ground with distance posts, the PB flag and misty fog.
// Procedural and deterministic by position (hash); no image assets.
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { hash32 } from '../core/rng';
import { biomeAtM, BIOMES } from '../game/data/biomes';
import { isMistyBiome } from '../game/sim/ChunkSpawner';
import type { BiomeCore } from '../game/data/types';
import type { Camera } from './Camera';

const OUTLINE = '#3a2a3f';
const FAR_TILE_W = 1280;

type Ctx = CanvasRenderingContext2D;
export type CanvasFactory = (w: number, h: number) => { canvas: CanvasImageSource; ctx: Ctx } | null;

export class WorldRenderer {
  private sky: CanvasGradient | null = null;
  private skyKey = '';
  private farTiles = new Map<number, CanvasImageSource>();
  /** cache rebuilds (test hook: proves rebuild after context loss) */
  rebuilds = 0;
  /** distance numbers and sign text (off only for store covers: title is the only text allowed, T19) */
  labels = true;

  constructor(private readonly makeCanvas: CanvasFactory = defaultFactory) {}

  /** drop cached gradients and offscreen tiles (context loss / resize / visibility) */
  invalidate(): void { this.sky = null; this.skyKey = ''; this.farTiles.clear(); }

  draw(c: Ctx, cam: Camera, bestM: number, relicsRetrieved = 5, t = 0): void {
    const biome = biomeAtM(Math.max(0, cam.x) / 10);
    const pal = biome.palette;
    const key = `${biome.id}`;
    if (!this.sky || this.skyKey !== key) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.skyTop); g.addColorStop(1, pal.skyBottom);
      this.sky = g; this.skyKey = key;
    }
    c.fillStyle = this.sky; c.fillRect(0, 0, W, H);
    this.sun(c, biome);
    const groundY = cam.sy(0);
    this.far(c, cam, biome, groundY);
    this.mid(c, cam, biome, groundY, t);
    this.near(c, cam, groundY, t);
    this.ground(c, cam, biome, groundY, bestM);
    this.mist(c, cam, relicsRetrieved);
  }

  private sun(c: Ctx, b: BiomeCore): void {
    if (b.id === 6) { // Jet Stream: high-altitude stars instead of the sun
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 40; i++) { const h = hash32(99, i); c.fillRect(h % W, (h >>> 12) % (H * 0.5), 2, 2); }
      return;
    }
    const x = W * 0.8, y = H * (b.id === 4 ? 0.3 : 0.2);
    c.fillStyle = b.id === 4 ? 'rgba(255,190,120,0.55)' : 'rgba(255,236,170,0.55)'; c.beginPath(); c.arc(x, y, 92, 0, Math.PI * 2); c.fill();
    c.fillStyle = b.id === 4 ? '#ffd9a0' : '#fff3c4'; c.beginPath(); c.arc(x, y, 58, 0, Math.PI * 2); c.fill();
  }

  /** far silhouette, cached per biome as a repeating tile */
  private far(c: Ctx, cam: Camera, b: BiomeCore, groundY: number): void {
    let tile = this.farTiles.get(b.id);
    if (!tile) {
      const made = this.makeCanvas(FAR_TILE_W, 360);
      if (made) { paintFar(made.ctx, b); tile = made.canvas; this.farTiles.set(b.id, tile); this.rebuilds++; }
    }
    const baseY = Math.min(groundY, H + 40) - 360 + 40;
    const off = ((cam.x * cam.z * 0.08) % FAR_TILE_W + FAR_TILE_W) % FAR_TILE_W;
    if (tile) { c.drawImage(tile, -off, baseY); c.drawImage(tile, FAR_TILE_W - off, baseY); }
  }

  private mid(c: Ctx, cam: Camera, b: BiomeCore, groundY: number, t: number): void {
    const off = cam.x * cam.z * 0.22, baseY = Math.min(groundY, H + 40) - 20;
    c.fillStyle = b.palette.mid;
    c.beginPath(); c.moveTo(0, H);
    for (let sx = 0; sx <= W + 20; sx += 20) {
      const u = (sx + off) / 190;
      const amp = b.id >= 5 ? 14 : b.id === 4 ? 46 : 30;
      c.lineTo(sx, baseY - 40 - Math.sin(u + 2) * amp - Math.sin(u * 0.53) * amp * 0.9 + (b.id >= 5 ? Math.sin(t + u) * 3 : 0));
    }
    c.lineTo(W, H); c.closePath(); c.fill();
  }

  /** near props at parallax 0.45; each prop belongs to the biome at its own approximate world x */
  private near(c: Ctx, cam: Camera, groundY: number, t: number): void {
    const par = 0.45, spacing = 230, scale = 0.55 + 0.45 * cam.z;
    const off = cam.x * cam.z * par;
    const first = Math.floor((off - 260) / spacing), last = Math.ceil((off + W + 260) / spacing);
    for (let i = first; i <= last; i++) {
      const h = hash32(7, i);
      if (h % 5 === 0) continue;
      const sx = i * spacing - off + ((h >>> 8) % 90) - 45;
      const wx = cam.x + (sx - W / 2) / Math.max(0.2, cam.z * par * 2.2);
      const b = biomeAtM(Math.max(0, wx) / 10);
      const size = (58 + ((h >>> 16) % 30)) * scale;
      const base = groundY - 6;
      c.lineWidth = 4; c.strokeStyle = OUTLINE;
      switch (b.id) {
        case 1: tree(c, sx, base, size, h, b); break;
        case 2: if (h & 2) windmill(c, sx, base, size, t + (h % 7)); else hay(c, sx, base, size); break;
        case 3: if (h % 7 === 1) lighthouse(c, sx, base, size); else rock(c, sx, base, size, '#8f8a7a'); break;
        case 4: mesa(c, sx, base, size, h); break;
        default: island(c, sx, base - size * (1.4 + ((h >>> 4) % 10) / 10), size, b);
      }
    }
  }

  private ground(c: Ctx, cam: Camera, b: BiomeCore, groundY: number, bestM: number): void {
    if (groundY > H + 10) return;
    c.fillStyle = b.palette.ground; c.fillRect(0, groundY, W, H - groundY);
    if (b.id < 5) { c.fillStyle = b.id === 4 ? '#b7774a' : '#c9915a'; c.fillRect(0, groundY + 26 * Math.max(0.5, cam.z), W, H); }
    c.strokeStyle = OUTLINE; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, groundY); c.lineTo(W, groundY); c.stroke();
    const stepM = cam.z < 0.5 ? 50 : 10;
    const leftM = Math.floor((cam.x - W / 2 / cam.z) / 10 / stepM) * stepM;
    const rightM = (cam.x + W / 2 / cam.z) / 10;
    c.textAlign = 'center'; c.textBaseline = 'top';
    c.font = '700 26px system-ui, sans-serif';
    for (let m = Math.max(stepM, leftM); m <= rightM; m += stepM) {
      const x = cam.sx(m * 10), big = m % 50 === 0;
      c.fillStyle = big ? '#fff8e8' : 'rgba(255,248,232,0.6)';
      c.fillRect(x - 2, groundY - (big ? 22 : 12), 4, big ? 22 : 12);
      if (big && this.labels) { c.fillStyle = 'rgba(58,42,63,0.75)'; c.fillText(`${m}`, x, groundY + 8); }
    }
    // biome boundary arches with a sign post
    for (const bb of BIOMES) {
      if (bb.startM === 0) continue;
      const x = cam.sx(bb.startM * 10);
      if (x < -60 || x > W + 60) continue;
      c.strokeStyle = OUTLINE; c.lineWidth = 5; c.beginPath(); c.moveTo(x, groundY); c.lineTo(x, groundY - 90); c.stroke();
      c.fillStyle = bb.palette.accent; c.beginPath(); c.roundRect(x - 34, groundY - 110, 68, 26, 8); c.fill(); c.stroke();
      c.fillStyle = OUTLINE; c.font = '800 18px system-ui, sans-serif'; c.textBaseline = 'middle'; if (this.labels) c.fillText(`${bb.startM}`, x, groundY - 97);
      c.textBaseline = 'top';
    }
    if (bestM > 0) {
      const x = cam.sx(bestM * 10);
      if (x > -40 && x < W + 40) {
        c.strokeStyle = OUTLINE; c.lineWidth = 4;
        c.beginPath(); c.moveTo(x, groundY); c.lineTo(x, groundY - 70); c.stroke();
        c.fillStyle = '#ffcf3f';
        c.beginPath(); c.moveTo(x, groundY - 70); c.lineTo(x + 34, groundY - 60); c.lineTo(x, groundY - 50); c.closePath(); c.fill(); c.stroke();
      }
    }
  }

  /** misty zones (PRD §9): fog from the first locked biome onwards */
  private mist(c: Ctx, cam: Camera, relicsRetrieved: number): void {
    const first = BIOMES.find((b) => isMistyBiome(b.id, relicsRetrieved));
    if (!first) return;
    const x = cam.sx(first.startM * 10);
    if (x >= W) return;
    const x0 = Math.max(0, x);
    const g = c.createLinearGradient(x0, 0, x0 + 220, 0);
    g.addColorStop(0, 'rgba(240,244,250,0)'); g.addColorStop(1, 'rgba(240,244,250,0.55)');
    c.fillStyle = g; c.fillRect(x0, 0, W - x0, H);
  }
}

function defaultFactory(w: number, h: number): { canvas: CanvasImageSource; ctx: Ctx } | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  return ctx ? { canvas: cv, ctx } : null;
}

function paintFar(c: Ctx, b: BiomeCore): void {
  const Hh = 360, p = b.palette;
  c.clearRect(0, 0, FAR_TILE_W, Hh);
  c.fillStyle = p.far;
  c.beginPath(); c.moveTo(0, Hh);
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * FAR_TILE_W, u = (i / N) * Math.PI * 2; // periodic: the tile repeats seamlessly
    let y: number;
    switch (b.id) {
      case 3: y = 250 - (Math.sin(u * 2) > 0.6 ? 70 : 0) - Math.sin(u * 3) * 12; break;               // distant cliffs + sea line
      case 4: y = 200 - (Math.sin(u * 3) > 0.2 ? 110 : 30) - Math.sin(u * 7) * 6; break;               // flat-topped mesas
      case 5: case 6: y = 250 - Math.abs(Math.sin(u * 4)) * 70 - Math.sin(u * 9) * 10; break;            // cloud banks
      default: y = 230 - Math.sin(u * 2) * 50 - Math.sin(u * 3 + 1.3) * 40;                              // hills
    }
    c.lineTo(x, y);
  }
  c.lineTo(FAR_TILE_W, Hh); c.closePath(); c.fill();
  if (b.id === 3) { c.fillStyle = 'rgba(90,150,200,0.55)'; c.fillRect(0, 280, FAR_TILE_W, 80); }
}

function tree(c: Ctx, sx: number, base: number, size: number, h: number, b: BiomeCore): void {
  c.fillStyle = '#8a5a35';
  c.fillRect(sx - 7 * size / 70, base - size * 1.15, 14 * size / 70, size * 1.15);
  c.strokeRect(sx - 7 * size / 70, base - size * 1.15, 14 * size / 70, size * 1.15);
  c.fillStyle = (h & 1) ? '#5daa4c' : b.palette.near;
  c.beginPath(); c.arc(sx, base - size * 1.45, size * 0.72, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = b.palette.accent;
  for (let k = 0; k < 4; k++) { const a = ((h >>> (k * 5)) % 628) / 100, r = size * 0.45; c.beginPath(); c.arc(sx + Math.cos(a) * r, base - size * 1.45 + Math.sin(a) * r, size * 0.08, 0, Math.PI * 2); c.fill(); }
}
function windmill(c: Ctx, sx: number, base: number, size: number, t: number): void {
  c.fillStyle = '#f2e6cf';
  c.beginPath(); c.moveTo(sx - size * 0.3, base); c.lineTo(sx - size * 0.18, base - size * 1.6); c.lineTo(sx + size * 0.18, base - size * 1.6); c.lineTo(sx + size * 0.3, base); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#c0533f'; c.beginPath(); c.moveTo(sx - size * 0.26, base - size * 1.6); c.lineTo(sx, base - size * 1.95); c.lineTo(sx + size * 0.26, base - size * 1.6); c.closePath(); c.fill(); c.stroke();
  c.save(); c.translate(sx, base - size * 1.55); c.rotate(t * 0.8);
  c.fillStyle = '#fffaf0';
  for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.rect(0, -size * 0.1, size * 0.9, size * 0.2); c.fill(); c.stroke(); }
  c.restore();
}
function hay(c: Ctx, sx: number, base: number, size: number): void {
  c.fillStyle = '#e8c05a'; c.beginPath(); c.ellipse(sx, base - size * 0.35, size * 0.5, size * 0.36, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = '#c99a32'; c.beginPath(); c.arc(sx, base - size * 0.35, size * 0.2, 0, Math.PI * 2); c.stroke(); c.strokeStyle = OUTLINE;
}
function lighthouse(c: Ctx, sx: number, base: number, size: number): void {
  for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#e85d4a' : '#fdf6ec'; c.fillRect(sx - size * (0.32 - i * 0.03), base - size * (0.6 + i * 0.6), size * (0.64 - i * 0.06), size * 0.6); c.strokeRect(sx - size * (0.32 - i * 0.03), base - size * (0.6 + i * 0.6), size * (0.64 - i * 0.06), size * 0.6); }
  c.fillStyle = '#ffe680'; c.beginPath(); c.arc(sx, base - size * 2.7, size * 0.2, 0, Math.PI * 2); c.fill(); c.stroke();
}
function rock(c: Ctx, sx: number, base: number, size: number, color: string): void {
  c.fillStyle = color; c.beginPath(); c.moveTo(sx - size * 0.7, base); c.lineTo(sx - size * 0.4, base - size * 0.8); c.lineTo(sx + size * 0.2, base - size); c.lineTo(sx + size * 0.7, base); c.closePath(); c.fill(); c.stroke();
}
function mesa(c: Ctx, sx: number, base: number, size: number, h: number): void {
  const hh = size * (1.2 + (h % 5) / 5);
  c.fillStyle = '#c8774a'; c.beginPath(); c.moveTo(sx - size * 0.6, base); c.lineTo(sx - size * 0.45, base - hh); c.lineTo(sx + size * 0.45, base - hh); c.lineTo(sx + size * 0.6, base); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(120,60,30,0.5)'; c.lineWidth = 3;
  for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(sx - size * 0.5, base - hh * k / 4); c.lineTo(sx + size * 0.5, base - hh * k / 4); c.stroke(); }
  c.strokeStyle = OUTLINE; c.lineWidth = 4;
}
function island(c: Ctx, sx: number, y: number, size: number, b: BiomeCore): void {
  c.fillStyle = b.palette.near; c.beginPath(); c.moveTo(sx - size * 0.8, y); c.lineTo(sx + size * 0.8, y); c.lineTo(sx + size * 0.2, y + size * 0.6); c.lineTo(sx - size * 0.1, y + size * 0.7); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(sx, y, size * 0.85, size * 0.22, 0, Math.PI, 0); c.fill(); c.stroke();
}
