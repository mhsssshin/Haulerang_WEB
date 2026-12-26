// Biome backdrops (PRD §9/§14): baked sky, drifting clouds, painted far and mid tiles and near props with parallax,
// the ground strip with distance posts, the PB flag and misty fog. Tiles come from scripts/art/layers.py and are copied
// once per biome onto canvases at backing resolution (rebuilt after context loss / resize / visibility), so a frame is
// mostly 1:1 blits. Placement is deterministic by position (hash).
import { FONT } from '../core/fonts';
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { hash32 } from '../core/rng';
import { biomeAtM, BIOMES } from '../game/data/biomes';
import { isMistyBiome } from '../game/sim/ChunkSpawner';
import type { BiomeCore } from '../game/data/types';
import { aspect, image, restoreArt, sprite, stand } from './Art';
import type { SpriteName } from './atlas';
import type { Camera } from './Camera';

type Ctx = CanvasRenderingContext2D;
export type CanvasFactory = (w: number, h: number) => { canvas: CanvasImageSource; ctx: Ctx } | null;

/** tile sizes in logical px (layers.py) and where each sits relative to the ground line */
/** E1 sky deepening: one step per SKY_LEVEL_PX of climb above the ground line, SKY_LEVEL_ALPHA darker at the top each */
const SKY_LEVELS = 4, SKY_LEVEL_PX = 900, SKY_LEVEL_ALPHA = 0.11, HIGH_SKIES_KEPT = 6;
const TILE_W = 1280, FAR_H = 360, MID_H = 330, FAR_TOP = -414, MID_TOP = -295;
const GROUND_W = 1024, GROUND_H = 176, GROUND_TOP = 30;
/** below the strip, if the camera ever shows it: the deep soil colour per biome */
const DEEP: Record<number, string> = { 1: '#5c371f', 2: '#664023', 3: '#574b40', 4: '#93502f', 5: '#f2f2fb', 6: '#f2f2fb' };

interface Prop { s: SpriteName; h: number; sink?: number }
/** near props per biome; h = height in logical px at zoom 1. Windmills turn, islands float (handled below). */
const PROPS: Record<number, readonly Prop[]> = {
  1: [{ s: 'tree0', h: 218 }, { s: 'tree1', h: 200 }, { s: 'tree1', h: 226 }, { s: 'bush', h: 56 }],
  2: [{ s: 'windmill', h: 214 }, { s: 'hay', h: 72 }, { s: 'tree0', h: 196 }, { s: 'hay', h: 62 }],
  3: [{ s: 'rocks', h: 78 }, { s: 'lighthouse', h: 290 }, { s: 'rocks', h: 96 }, { s: 'bush', h: 54 }],
  4: [{ s: 'mesa0', h: 232 }, { s: 'cactus', h: 108 }, { s: 'mesa1', h: 196 }, { s: 'rocks_red', h: 74 }],
  5: [{ s: 'island0', h: 190 }, { s: 'island1', h: 168 }],
  6: [{ s: 'island1', h: 160 }, { s: 'cloud0', h: 130 }],
};
const mod = (v: number, n: number): number => ((v % n) + n) % n;

export class WorldRenderer {
  /** sky + sun glow per biome, baked opaque at backing resolution and kept: full-screen gradients are the costliest
   *  fills. First use of a bake costs tens of ms of raster, so warm() spends it on READY, never in flight */
  private skies = new Map<number, CanvasImageSource>();
  /** E1: skies deepened for height, baked in steps (a full-screen tint every frame halves the frame rate), a few kept */
  private highSkies = new Map<string, CanvasImageSource>();
  private tiles = new Map<string, CanvasImageSource>();

  /** cache rebuilds (test hook: proves rebuild after context loss) */
  rebuilds = 0;
  /** distance numbers and sign text (off only for staged, text-free shots, T19) */
  labels = true;
  /** E9: text on the PB flag ("BEST 36 m") and the next goal planted in the field (marker or relic), set by Renderer */
  bestText: string | null = null;
  goal: { m: number; text: string } | null = null;

  constructor(private readonly makeCanvas: CanvasFactory = defaultFactory) {}

  /** drop cached skies and tiles (context loss / resize / visibility) */
  invalidate(): void { this.skies.clear(); this.highSkies.clear(); this.tiles.clear(); restoreArt(); }

  draw(c: Ctx, cam: Camera, bestM: number, relicsRetrieved = 5, t = 0): void {
    const b = biomeAtM(Math.max(0, cam.x) / 10);
    const groundY = cam.sy(0), base = Math.min(groundY, H + 60);
    // E1: climbing (the ground far below the screen) sinks the hills by parallax, deepens the sky and streams clouds down
    const rise = Math.max(0, groundY - (H + 60));
    const level = Math.min(SKY_LEVELS, Math.floor(rise / SKY_LEVEL_PX));
    const sky = level > 0 ? this.highSkyFor(c, b, level) : this.skyFor(c, b);
    if (sky) c.drawImage(sky, 0, 0, W, H); else { c.fillStyle = b.palette.skyTop; c.fillRect(0, 0, W, H); }
    this.cloudLayer(c, cam, b, t, rise);
    this.strip(c, `far${b.id}`, cam.x * cam.z * 0.08, base + rise * 0.35 + FAR_TOP, FAR_H);
    this.strip(c, `mid${b.id}`, cam.x * cam.z * 0.22, base + rise * 0.6 + MID_TOP, MID_H);
    this.near(c, cam, groundY, t);
    this.ground(c, cam, groundY);
    this.marks(c, cam, groundY, bestM);
    this.mist(c, cam, relicsRetrieved);
  }

  private skyFor(c: Ctx, b: BiomeCore): CanvasImageSource | null {
    const hit = this.skies.get(b.id);
    if (hit) return hit;
    const k = Math.max(0.25, c.getTransform().a), made = this.makeCanvas(Math.ceil(W * k), Math.ceil(H * k));
    if (!made) return null;
    made.ctx.setTransform(k, 0, 0, k, 0, 0);
    paintSky(made.ctx, b);
    this.skies.set(b.id, made.canvas); this.rebuilds++;
    return made.canvas;
  }

  private highSkyFor(c: Ctx, b: BiomeCore, level: number): CanvasImageSource | null {
    const key = `${b.id}:${level}`, hit = this.highSkies.get(key);
    if (hit) { this.highSkies.delete(key); this.highSkies.set(key, hit); return hit; }
    const base = this.skyFor(c, b);
    const k = Math.max(0.25, c.getTransform().a), made = this.makeCanvas(Math.ceil(W * k), Math.ceil(H * k));
    if (!made || !base) return base;
    made.ctx.setTransform(k, 0, 0, k, 0, 0);
    made.ctx.drawImage(base, 0, 0, W, H);
    const g = made.ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgba(18,34,96,${(SKY_LEVEL_ALPHA * level).toFixed(3)})`); g.addColorStop(1, 'rgba(18,34,96,0)');
    made.ctx.fillStyle = g; made.ctx.fillRect(0, 0, W, H);
    this.highSkies.set(key, made.canvas);
    if (this.highSkies.size > HIGH_SKIES_KEPT) { const first = this.highSkies.keys().next().value; if (first !== undefined) this.highSkies.delete(first); }
    return made.canvas;
  }

  /** a painted tile copied to a canvas at backing resolution */
  private tileFor(c: Ctx, name: string, w: number, h: number): CanvasImageSource | null {
    const hit = this.tiles.get(name);
    if (hit) return hit;
    const src = image(name);
    if (!src) return null;
    const k = Math.max(0.25, c.getTransform().a), made = this.makeCanvas(Math.round(w * k), Math.round(h * k));
    if (!made) return src;
    made.ctx.imageSmoothingQuality = 'high';
    made.ctx.drawImage(src, 0, 0, Math.round(w * k), Math.round(h * k));
    this.tiles.set(name, made.canvas); this.rebuilds++;
    return made.canvas;
  }

  /** READY only, before draw(): bake and rasterise the next uncached biome within reach (one per call). It is drawn to
   *  the frame because browsers rasterise a canvas on first use; draw() then paints over it. */
  warm(c: Ctx, maxBiomeId: number): void {
    const b = BIOMES.find((x) => x.id <= maxBiomeId && !this.skies.has(x.id));
    if (!b) return;
    const sky = this.skyFor(c, b);
    if (sky) c.drawImage(sky, 0, 0, W, H);
    for (const [n, w, h] of [[`far${b.id}`, TILE_W, FAR_H], [`mid${b.id}`, TILE_W, MID_H], [groundName(b.id), GROUND_W, GROUND_H]] as const) {
      const tile = this.tileFor(c, n, w, h);
      if (tile) c.drawImage(tile, 0, 0, w, h);
    }
  }

  /** a repeating full-width layer; snapped to whole backing pixels so the two copies never show a seam */
  private strip(c: Ctx, name: string, scroll: number, y: number, h: number): void {
    const tile = this.tileFor(c, name, TILE_W, h);
    if (!tile) return;
    const k = Math.max(0.25, c.getTransform().a), snap = (v: number): number => Math.round(v * k) / k;
    const x = -snap(mod(scroll, TILE_W)), yy = snap(y);
    c.drawImage(tile, x, yy, TILE_W, h);
    if (x < 0) c.drawImage(tile, x + TILE_W, yy, TILE_W, h);
  }

  /** painted clouds at very slow parallax with a gentle drift */
  private cloudLayer(c: Ctx, cam: Camera, b: BiomeCore, t: number, rise = 0): void {
    const pad = 340, span = W + pad * 2, off = cam.x * cam.z * 0.04 + t * 8;
    c.globalAlpha = b.id === 6 ? 0.5 : b.id === 4 ? 0.75 : 0.95;
    for (let i = 0; i < 6; i++) {
      const h = hash32(31, i), name = (['cloud0', 'cloud1', 'cloud2'] as const)[i % 3] as SpriteName;
      const tall = 52 + ((h >>> 3) % 62);
      const x = mod(i * 341 + (h % 180) - off * (0.7 + tall / 200), span) - pad;
      const y0 = H * (0.09 + ((h >>> 9) % 26) / 100);
      sprite(c, name, x, rise > 0 ? mod(y0 + rise * (0.18 + tall / 600), H * 1.3) - H * 0.15 : y0, tall);
    }
    c.globalAlpha = 1;
    if (b.id === 6) { // jet stream: fast wind streaks
      c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const h = hash32(57, i), y = H * 0.12 + (h % Math.floor(H * 0.5)), len = 120 + (h >>> 8) % 160;
        const x = mod(((h >>> 4) % W) - (cam.x * cam.z * 0.3 + t * 260), W + len) - len;
        c.moveTo(x, y); c.lineTo(x + len, y);
      }
      c.stroke(); c.lineCap = 'butt';
    }
  }

  /** near props at parallax 0.45; each prop belongs to the biome at its own approximate world x */
  private near(c: Ctx, cam: Camera, groundY: number, t: number): void {
    const par = 0.45, spacing = 310, scale = 0.5 + 0.5 * cam.z;
    const off = cam.x * cam.z * par;
    const first = Math.floor((off - 300) / spacing), last = Math.ceil((off + W + 300) / spacing);
    for (let i = first; i <= last; i++) {
      const h = hash32(7, i);
      if (h % 6 === 0) continue;
      const sx = i * spacing - off + ((h >>> 8) % 120) - 60;
      const wx = cam.x + (sx - W / 2) / Math.max(0.2, cam.z * par * 2.2);
      const b = biomeAtM(Math.max(0, wx) / 10), list = PROPS[b.id] ?? [];
      const p = list[mod(i, list.length)];
      if (!p) continue;
      const tall = p.h * scale * (0.92 + ((h >>> 16) % 16) / 100), base = groundY + 5;
      if (sx < -tall || sx > W + tall || base - tall * 2 > H) continue;
      if (b.id >= 5) { sprite(c, p.s, sx, base - tall * (1.15 + ((h >>> 4) % 12) / 10) + Math.sin(t * 0.8 + i) * 6, tall); continue; }
      stand(c, p.s, sx, base, tall);
      if (p.s === 'windmill') {
        c.save(); c.translate(sx, base - tall * 0.80); c.rotate(t * 0.6 + (h % 7)); sprite(c, 'sails', 0, 0, tall * 0.98); c.restore();
      }
    }
  }

  /** the strip under the flight path: each biome keeps its own soil, split at its boundary */
  private ground(c: Ctx, cam: Camera, groundY: number): void {
    const s = Math.max(0.7, cam.z), top = groundY - GROUND_TOP * s;
    if (top > H) return;
    const w = GROUND_W * s, h = GROUND_H * s, off = mod(cam.x * cam.z - W / 2, w);
    for (const b of BIOMES) {
      const x0 = b.startM === 0 ? 0 : Math.max(0, cam.sx(b.startM * 10)), x1 = b.endM === null ? W : Math.min(W, cam.sx(b.endM * 10));
      if (x1 <= 0 || x0 >= W || x1 <= x0) continue;
      const tile = this.tileFor(c, groundName(b.id), GROUND_W, GROUND_H);
      const whole = x0 <= 0 && x1 >= W;
      if (!whole) { c.save(); c.beginPath(); c.rect(x0, 0, x1 - x0, H); c.clip(); }
      if (top + h < H) { c.fillStyle = DEEP[b.id] ?? '#5c371f'; c.fillRect(x0, top + h - 1, x1 - x0, H - top - h + 1); }
      if (tile) for (let x = -off; x < W; x += w) if (x + w > x0 && x < x1) c.drawImage(tile, x, top, w + 0.5, h);
      if (!whole) c.restore();
    }
  }

  /** distance posts, biome signs and the PB flag */
  private marks(c: Ctx, cam: Camera, groundY: number, bestM: number): void {
    if (groundY > H + 120) return;
    const stepM = cam.z < 0.5 ? 50 : 10;
    const leftM = Math.floor((cam.x - W / 2 / cam.z) / 10 / stepM) * stepM;
    const rightM = (cam.x + W / 2 / cam.z) / 10;
    c.textAlign = 'center'; c.textBaseline = 'top'; c.lineJoin = 'round';
    c.font = `800 25px ${FONT}`;
    for (let m = Math.max(stepM, leftM); m <= rightM; m += stepM) {
      const x = cam.sx(m * 10), big = m % 50 === 0, tall = big ? 30 : 15, wide = big ? 8 : 5;
      c.fillStyle = '#6e4423'; c.fillRect(x - wide / 2, groundY - tall + 6, wide, tall);
      c.fillStyle = '#c9925a'; c.fillRect(x - wide / 2, groundY - tall + 6, wide * 0.45, tall);
      c.fillStyle = '#fff6df'; c.fillRect(x - wide / 2, groundY - tall + 6, wide, big ? 6 : 3);
      if (big && this.labels) {
        c.strokeStyle = 'rgba(52,28,12,0.85)'; c.lineWidth = 6; c.strokeText(`${m}`, x, groundY + 30);
        c.fillStyle = '#fff3d6'; c.fillText(`${m}`, x, groundY + 30);
      }
    }
    for (const bb of BIOMES) {
      if (bb.startM === 0) continue;
      const x = cam.sx(bb.startM * 10), tall = 138;
      if (x < -80 || x > W + 80) continue;
      stand(c, 'sign', x, groundY + 5, tall);
      c.font = `900 25px ${FONT}`; c.textBaseline = 'middle';
      if (this.labels) {
        c.strokeStyle = '#4a2812'; c.lineWidth = 6; c.strokeText(`${bb.startM}`, x, groundY + 5 - tall * 0.805);
        c.fillStyle = '#fff3d6'; c.fillText(`${bb.startM}`, x, groundY + 5 - tall * 0.805);
      }
      c.textBaseline = 'top';
    }
    if (bestM > 0) {
      const x = cam.sx(bestM * 10), tall = 118;
      if (x > -90 && x < W + 40) {
        stand(c, 'flag', x + tall * aspect('flag') * 0.36, groundY + 5, tall);
        if (this.labels && this.bestText) tag(c, this.bestText, x, groundY - tall - 14, '#ffd23f', '#4a2c16');
      }
    }
    const goal = this.goal;
    if (goal && this.labels) { // E9: a pole with a pennant and the goal's name, so "just past that pole" is on screen
      const x = cam.sx(goal.m * 10), tall = 150;
      if (x > -200 && x < W + 200) {
        c.fillStyle = '#6e4423'; c.fillRect(x - 4, groundY - tall + 5, 8, tall);
        c.fillStyle = '#e85d4a'; c.beginPath(); c.moveTo(x + 4, groundY - tall + 6); c.lineTo(x + 52, groundY - tall + 24); c.lineTo(x + 4, groundY - tall + 42); c.closePath(); c.fill();
        c.strokeStyle = '#4a2812'; c.lineWidth = 3; c.stroke();
        tag(c, goal.text, x, groundY - tall - 16, '#fff3d6', '#4a2812');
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

/** a rounded label centred on x with its bottom at y */
function tag(c: Ctx, text: string, x: number, y: number, fill: string, ink: string): void {
  c.save();
  c.font = `800 24px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 26, h = 38;
  c.fillStyle = fill; c.strokeStyle = ink; c.lineWidth = 3;
  c.beginPath(); c.roundRect(x - w / 2, y - h, w, h, 14); c.fill(); c.stroke();
  c.fillStyle = ink; c.fillText(text, x, y - h / 2 + 1);
  c.restore();
}

function groundName(biomeId: number): string { return `ground${Math.min(5, biomeId)}`; }

function defaultFactory(w: number, h: number): { canvas: CanvasImageSource; ctx: Ctx } | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  return ctx ? { canvas: cv, ctx } : null;
}

/** gradient, a sun that glows instead of a hard disc, long soft rays, horizon haze (stars in the Jet Stream) */
function paintSky(c: Ctx, b: BiomeCore): void {
  const g = c.createLinearGradient(0, 0, 0, H * 0.8);
  g.addColorStop(0, b.palette.skyTop); g.addColorStop(1, b.palette.skyBottom);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (b.id === 6) {
    for (let i = 0; i < 70; i++) {
      const h = hash32(99, i), r = 0.8 + ((h >>> 22) % 14) / 10;
      c.fillStyle = `rgba(255,255,255,${0.35 + ((h >>> 5) % 60) / 100})`;
      c.beginPath(); c.arc(h % W, (h >>> 12) % (H * 0.5), r, 0, Math.PI * 2); c.fill();
    }
    return;
  }
  const x = W * 0.8, y = H * (b.id === 4 ? 0.3 : 0.2);
  const warm = b.id === 4 ? '255,190,110' : b.id === 5 ? '255,226,246' : '255,240,180';
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8 + ((hash32(3, i) % 20) - 10) / 70, w = 0.035 + (hash32(4, i) % 10) / 160, L = 280 + (hash32(5, i) % 120);
    const ray = c.createRadialGradient(x, y, 30, x, y, L);
    ray.addColorStop(0, `rgba(${warm},0.11)`); ray.addColorStop(1, `rgba(${warm},0)`);
    c.fillStyle = ray;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a - w) * L, y + Math.sin(a - w) * L); c.lineTo(x + Math.cos(a + w) * L, y + Math.sin(a + w) * L); c.closePath(); c.fill();
  }
  c.restore();
  const glow = c.createRadialGradient(x, y, 0, x, y, 390);
  glow.addColorStop(0, 'rgba(255,255,248,1)'); glow.addColorStop(0.085, 'rgba(255,253,236,0.98)'); glow.addColorStop(0.15, `rgba(${warm},0.72)`);
  glow.addColorStop(0.4, `rgba(${warm},0.24)`); glow.addColorStop(1, `rgba(${warm},0)`);
  c.fillStyle = glow; c.fillRect(x - 420, y - 420, 840, 840);
}
