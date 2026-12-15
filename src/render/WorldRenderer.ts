// Biome backdrops (PRD §9/§14): sky gradient, a cached far layer per biome (rebuilt after context loss / resize /
// visibility), a mid layer and near props with parallax, the ground with distance posts, the PB flag and misty fog.
// Procedural and deterministic by position (hash); no image assets.
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { hash32 } from '../core/rng';
import { biomeAtM, BIOMES } from '../game/data/biomes';
import { isMistyBiome } from '../game/sim/ChunkSpawner';
import type { BiomeCore } from '../game/data/types';
import type { Camera } from './Camera';
import { shade } from './paint';
import { tree, windmill, hay, lighthouse, rock, mesa, island, cloud } from './scenery';

const OUTLINE = '#3a2a3f';
const FAR_TILE_W = 1280;
const CLOUD_W = 300, CLOUD_H = 210;

type Ctx = CanvasRenderingContext2D;
export type CanvasFactory = (w: number, h: number) => { canvas: CanvasImageSource; ctx: Ctx } | null;

export class WorldRenderer {
  /** sky + sun halo per biome, baked opaque at backing resolution and kept: full-screen gradients are the costliest
   *  fills. First use of a bake costs ~40 ms of raster, so warm() spends it on READY, never in flight */
  private skies = new Map<number, CanvasImageSource>();
  private farTiles = new Map<number, CanvasImageSource>();
  /** cloud sprites per biome (3 shapes), rebuilt with the other caches */
  private clouds = new Map<number, CanvasImageSource[]>();

  /** cache rebuilds (test hook: proves rebuild after context loss) */
  rebuilds = 0;
  /** distance numbers and sign text (off only for store covers: title is the only text allowed, T19) */
  labels = true;

  constructor(private readonly makeCanvas: CanvasFactory = defaultFactory) {}

  /** drop cached gradients and offscreen tiles (context loss / resize / visibility) */
  invalidate(): void { this.skies.clear(); this.farTiles.clear(); this.clouds.clear(); }

  draw(c: Ctx, cam: Camera, bestM: number, relicsRetrieved = 5, t = 0): void {
    const biome = biomeAtM(Math.max(0, cam.x) / 10);
    const pal = biome.palette;
    const sky = this.skyFor(c, biome);
    if (sky) c.drawImage(sky, 0, 0, W, H); else { c.fillStyle = pal.skyTop; c.fillRect(0, 0, W, H); }
    this.sun(c, biome);
    this.cloudLayer(c, cam, biome, t);
    const groundY = cam.sy(0);
    this.far(c, cam, biome, groundY);
    this.mid(c, cam, biome, groundY, t);
    this.near(c, cam, groundY, t);
    this.ground(c, cam, biome, groundY, bestM);
    this.mist(c, cam, relicsRetrieved);
  }

  private skyFor(c: Ctx, b: BiomeCore): CanvasImageSource | null {
    const hit = this.skies.get(b.id);
    if (hit) return hit;
    const k = Math.max(0.25, c.getTransform().a), made = this.makeCanvas(Math.ceil(W * k), Math.ceil(H * k));
    if (!made) return null;
    made.ctx.setTransform(k, 0, 0, k, 0, 0);
    this.paintSky(made.ctx, b);
    this.skies.set(b.id, made.canvas); this.rebuilds++;
    return made.canvas;
  }
  private farFor(b: BiomeCore): CanvasImageSource | null {
    const hit = this.farTiles.get(b.id);
    if (hit) return hit;
    const made = this.makeCanvas(FAR_TILE_W, 360);
    if (!made) return null;
    paintFar(made.ctx, b); this.farTiles.set(b.id, made.canvas); this.rebuilds++;
    return made.canvas;
  }

  /** READY only, before draw(): bake and rasterise the next uncached biome within reach (one per call). It is drawn to
   *  the frame because browsers rasterise a canvas on first use; draw() then paints over it. */
  warm(c: Ctx, maxBiomeId: number): void {
    const b = BIOMES.find((x) => x.id <= maxBiomeId && !this.skies.has(x.id));
    if (!b) return;
    const sky = this.skyFor(c, b), far = this.farFor(b);
    if (sky) c.drawImage(sky, 0, 0, W, H);
    if (far) c.drawImage(far, 0, 0);
  }

  private paintSky(c: Ctx, b: BiomeCore): void {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, b.palette.skyTop); g.addColorStop(1, b.palette.skyBottom);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    this.sunHalo(c, b);
  }

  /** crisp parts, drawn at full resolution every frame: the sun disc, or stars in the Jet Stream */
  private sun(c: Ctx, b: BiomeCore): void {
    if (b.id === 6) { // Jet Stream: high-altitude stars instead of the sun, with twinkling crosses on a few
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 40; i++) { const h = hash32(99, i); c.fillRect(h % W, (h >>> 12) % (H * 0.5), 2, 2); }
      c.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 6; i++) { const h = hash32(98, i), x = h % W, y = (h >>> 12) % (H * 0.45); c.fillRect(x - 6, y - 1, 12, 2); c.fillRect(x - 1, y - 6, 2, 12); }
      return;
    }
    const x = W * 0.8, y = H * (b.id === 4 ? 0.3 : 0.2);
    const core = c.createRadialGradient(x - 18, y - 20, 6, x, y, 62);
    core.addColorStop(0, '#fffef5'); core.addColorStop(0.6, b.id === 4 ? '#ffd9a0' : '#fff3c4'); core.addColorStop(1, b.id === 4 ? '#ffb070' : '#ffe08a');
    c.fillStyle = core; c.beginPath(); c.arc(x, y, 60, 0, Math.PI * 2); c.fill();
  }

  private sunHalo(c: Ctx, b: BiomeCore): void {
    if (b.id === 6) return;
    const x = W * 0.8, y = H * (b.id === 4 ? 0.3 : 0.2);
    const glow = c.createRadialGradient(x, y, 40, x, y, 260); // warm halo fading into the sky
    const warm = b.id === 4 ? '255,170,100' : b.id === 5 ? '255,220,250' : '255,232,160';
    glow.addColorStop(0, `rgba(${warm},0.75)`); glow.addColorStop(0.35, `rgba(${warm},0.32)`); glow.addColorStop(1, `rgba(${warm},0)`);
    c.fillStyle = glow; c.fillRect(x - 260, y - 260, 520, 520);
    // soft rays
    c.fillStyle = b.id === 4 ? 'rgba(255,200,140,0.1)' : 'rgba(255,245,200,0.11)';
    c.beginPath();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, a2 = a + 0.12; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 220, y + Math.sin(a) * 220); c.lineTo(x + Math.cos(a2) * 220, y + Math.sin(a2) * 220); c.closePath(); }
    c.fill();
  }

  /** puffy clouds at very slow parallax with a gentle drift; sprites cached per biome tint */
  private cloudLayer(c: Ctx, cam: Camera, b: BiomeCore, t: number): void {
    let sprites = this.clouds.get(b.id);
    if (!sprites) {
      sprites = [];
      const tint = b.id === 4 ? '#ffe7cf' : b.id === 6 ? '#dfe8ff' : b.id === 5 ? '#f6efff' : '#f4f8ff';
      for (let k = 0; k < 3; k++) {
        const made = this.makeCanvas(CLOUD_W, CLOUD_H);
        if (!made) break;
        made.ctx.clearRect(0, 0, CLOUD_W, CLOUD_H);
        made.ctx.save(); made.ctx.translate(CLOUD_W / 2, CLOUD_H * 0.6); made.ctx.scale(1 - k * 0.12, 1 - k * 0.08);
        cloud(made.ctx, k === 1 ? 10 : 0, 0, CLOUD_W * 0.72, tint); made.ctx.restore();
        sprites.push(made.canvas);
      }
      this.clouds.set(b.id, sprites); this.rebuilds++;
    }
    if (!sprites.length) return;
    const span = W + CLOUD_W * 2, off = cam.x * cam.z * 0.04 + t * 8;
    c.globalAlpha = b.id === 6 ? 0.55 : 0.92;
    for (let i = 0; i < 5; i++) {
      const h = hash32(31, i), sc = 0.45 + ((h >>> 3) % 40) / 100;
      const x = (((i * 347 + (h % 200)) - off) % span + span) % span - CLOUD_W;
      const y = H * (0.07 + ((h >>> 9) % 28) / 100);
      const sp = sprites[i % sprites.length] as CanvasImageSource;
      c.drawImage(sp, x, y, CLOUD_W * sc, CLOUD_H * sc);
    }
    c.globalAlpha = 1;
    if (b.id === 6) { // jet stream: fast wind streaks
      c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const h = hash32(57, i), y = H * 0.12 + (h % Math.floor(H * 0.5)), len = 120 + (h >>> 8) % 160;
        const x = (((h >>> 4) % W) - (cam.x * cam.z * 0.3 + t * 260)) % (W + len); const xx = x < -len ? x + W + len : x;
        c.beginPath(); c.moveTo(xx, y); c.lineTo(xx + len, y); c.stroke();
      }
      c.lineCap = 'butt';
    }
  }

  /** far silhouette, cached per biome as a repeating tile */
  private far(c: Ctx, cam: Camera, b: BiomeCore, groundY: number): void {
    const tile = this.farFor(b);
    const baseY = Math.min(groundY, H + 40) - 360 + 40;
    const off = ((cam.x * cam.z * 0.08) % FAR_TILE_W + FAR_TILE_W) % FAR_TILE_W;
    if (tile) { c.drawImage(tile, -off, baseY); c.drawImage(tile, FAR_TILE_W - off, baseY); }
  }

  private mid(c: Ctx, cam: Camera, b: BiomeCore, groundY: number, t: number): void {
    const off = cam.x * cam.z * 0.22, baseY = Math.min(groundY, H + 40) - 20;
    c.fillStyle = b.palette.mid; // solid: a per-frame gradient over this area costs more than the rest of the frame
    c.beginPath(); c.moveTo(0, H);
    for (let sx = 0; sx <= W + 20; sx += 20) {
      const u = (sx + off) / 190;
      const amp = b.id >= 5 ? 14 : b.id === 4 ? 46 : 30;
      c.lineTo(sx, baseY - 40 - Math.sin(u + 2) * amp - Math.sin(u * 0.53) * amp * 0.9 + (b.id >= 5 ? Math.sin(t + u) * 3 : 0));
    }
    c.lineTo(W, H); c.closePath(); c.fill();
    // sunlit crest: a light line along the ridge
    c.strokeStyle = shade(b.palette.mid, 0.4); c.lineWidth = 4; c.lineJoin = 'round';
    c.beginPath();
    for (let sx = 0; sx <= W + 20; sx += 20) {
      const u = (sx + off) / 190, amp = b.id >= 5 ? 14 : b.id === 4 ? 46 : 30;
      const y = baseY - 38 - Math.sin(u + 2) * amp - Math.sin(u * 0.53) * amp * 0.9 + (b.id >= 5 ? Math.sin(t + u) * 3 : 0);
      if (sx === 0) c.moveTo(sx, y); else c.lineTo(sx, y);
    }
    c.stroke();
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
    const band = 26 * Math.max(0.5, cam.z);
    const gg = c.createLinearGradient(0, groundY, 0, groundY + band);
    gg.addColorStop(0, shade(b.palette.ground, 0.22)); gg.addColorStop(1, shade(b.palette.ground, -0.15));
    c.fillStyle = gg; c.fillRect(0, groundY, W, band);
    if (b.id >= 5) { c.fillStyle = shade(b.palette.ground, -0.15); c.fillRect(0, groundY + band, W, H - groundY - band); }
    if (b.id < 5) {
      const soil = b.id === 4 ? '#b7774a' : '#c9915a';
      c.fillStyle = soil; c.fillRect(0, groundY + band, W, H - groundY - band);
      c.fillStyle = shade(soil, -0.2); c.fillRect(0, groundY + band, W, 7);       // shade under the turf
      c.fillStyle = shade(soil, -0.1); c.fillRect(0, groundY + band + 7, W, 8);
      c.fillStyle = shade(soil, -0.12); c.fillRect(0, groundY + band + 64, W, H); // deeper layer
      // soil texture: pebbles and specks fixed to world x (scroll with the ground)
      const step = 46, first = Math.floor((cam.x - W / 2 / cam.z) * cam.z / step) - 1;
      for (let i = first; i < first + W / step + 3; i++) {
        const h = hash32(17, i), sx = i * step - (cam.x - W / 2 / cam.z) * cam.z + (h % 30);
        const sy = groundY + band + 10 + ((h >>> 6) % 60);
        if (sy > H) continue;
        c.fillStyle = (h & 4) ? shade(soil, -0.28) : shade(soil, 0.22);
        c.beginPath(); c.ellipse(sx, sy, 3 + (h >>> 12) % 5, 2 + (h >>> 15) % 3, 0, 0, Math.PI * 2); c.fill();
      }
    }
    // grass tufts along the top edge (world-anchored)
    if (b.id < 5) {
      c.fillStyle = shade(b.palette.ground, -0.2);
      const step = 38, left = (cam.x - W / 2 / cam.z) * cam.z, first = Math.floor(left / step) - 1;
      c.beginPath();
      for (let i = first; i < first + W / step + 3; i++) {
        const h = hash32(23, i), sx = i * step - left + (h % 20), th = 7 + (h >>> 5) % 7;
        c.moveTo(sx - 6, groundY + 1); c.lineTo(sx - 2, groundY - th); c.lineTo(sx + 1, groundY + 1);
        c.moveTo(sx + 1, groundY + 1); c.lineTo(sx + 6, groundY - th * 0.7); c.lineTo(sx + 8, groundY + 1);
      }
      c.fill();
    }
    c.strokeStyle = OUTLINE; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, groundY); c.lineTo(W, groundY); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, groundY + 4); c.lineTo(W, groundY + 4); c.stroke();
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
  const fg = c.createLinearGradient(0, 80, 0, Hh);
  fg.addColorStop(0, shade(p.far, 0.16)); fg.addColorStop(1, shade(p.far, -0.12));
  c.fillStyle = fg;
  const pts: Array<[number, number]> = [];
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
    c.lineTo(x, y); pts.push([x, y]);
  }
  c.lineTo(FAR_TILE_W, Hh); c.closePath(); c.fill();
  // rim light along the silhouette, then atmospheric haze towards the bottom
  c.strokeStyle = shade(p.far, 0.45); c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath(); pts.forEach(([x, y], i) => { if (i === 0) c.moveTo(x, y + 2); else c.lineTo(x, y + 2); }); c.stroke();
  const hz = c.createLinearGradient(0, 200, 0, Hh);
  hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, 'rgba(255,255,255,0.22)');
  c.fillStyle = hz; c.fillRect(0, 200, FAR_TILE_W, Hh - 200);
  if (b.id === 3) {
    const sea = c.createLinearGradient(0, 280, 0, Hh);
    sea.addColorStop(0, 'rgba(110,175,225,0.8)'); sea.addColorStop(1, 'rgba(60,120,180,0.75)');
    c.fillStyle = sea; c.fillRect(0, 280, FAR_TILE_W, 80);
    c.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) { const h = hash32(5, i); c.fillRect(h % FAR_TILE_W, 286 + ((h >>> 11) % 60), 10 + (h >>> 20) % 14, 2); }
  }
}
