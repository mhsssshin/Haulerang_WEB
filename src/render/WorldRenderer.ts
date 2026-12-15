// Orchard backdrop (PRD §14): warm afternoon sky, two parallax layers (far hills, orchard trees), ground with
// distance posts and the best-distance flag. Procedural, deterministic by position (hash), no assets.
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { hash32 } from '../core/rng';
import type { Camera } from './Camera';
import { biomeAtM, BIOMES } from '../game/data/biomes';
import { isMistyBiome } from '../game/sim/ChunkSpawner';
import type { BiomePalette } from '../game/data/types';

const OUTLINE = '#3a2a3f';

export class WorldRenderer {
  private sky: CanvasGradient | null = null;
  private skyCtx: CanvasRenderingContext2D | null = null;

  /** drop cached gradients (context loss / resize) */
  invalidate(): void { this.sky = null; this.skyCtx = null; }

  private skyBiome = 0;
  private pal: BiomePalette = (BIOMES[0] as (typeof BIOMES)[number]).palette;

  draw(c: CanvasRenderingContext2D, cam: Camera, bestM: number, relicsRetrieved = 5): void {
    // palette of the biome under the camera centre (full biome art is T09)
    const biome = biomeAtM(Math.max(0, cam.x) / 10);
    this.pal = biome.palette;
    if (!this.sky || this.skyCtx !== c || this.skyBiome !== biome.id) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, this.pal.skyTop); g.addColorStop(1, this.pal.skyBottom);
      this.sky = g; this.skyCtx = c; this.skyBiome = biome.id;
    }
    c.fillStyle = this.sky;
    c.fillRect(0, 0, W, H);
    // sun, fixed in the sky
    c.fillStyle = 'rgba(255,236,170,0.55)'; c.beginPath(); c.arc(W * 0.8, H * 0.2, 92, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(W * 0.8, H * 0.2, 58, 0, Math.PI * 2); c.fill();
    const groundY = cam.sy(0);
    this.hills(c, cam, groundY);
    this.trees(c, cam, groundY);
    this.ground(c, cam, groundY, bestM);
    this.mist(c, cam, relicsRetrieved);
  }

  /** misty zones (PRD §9): a soft fog from the first locked biome onwards */
  private mist(c: CanvasRenderingContext2D, cam: Camera, relicsRetrieved: number): void {
    const first = BIOMES.find((b) => isMistyBiome(b.id, relicsRetrieved));
    if (!first) return;
    const x = cam.sx(first.startM * 10);
    if (x >= W) return;
    const g = c.createLinearGradient(Math.max(0, x), 0, Math.max(0, x) + 220, 0);
    g.addColorStop(0, 'rgba(240,244,250,0)'); g.addColorStop(1, 'rgba(240,244,250,0.55)');
    c.fillStyle = g; c.fillRect(Math.max(0, x), 0, W - Math.max(0, x), H);
  }

  private hills(c: CanvasRenderingContext2D, cam: Camera, groundY: number): void {
    const par = 0.12, off = cam.x * cam.z * par;
    const baseY = Math.min(groundY, H + 40) - 30;
    c.fillStyle = this.pal.far;
    c.beginPath(); c.moveTo(0, H);
    for (let sx = 0; sx <= W + 20; sx += 20) {
      const u = (sx + off) / 260;
      c.lineTo(sx, baseY - 90 - Math.sin(u) * 46 - Math.sin(u * 0.37 + 1.3) * 60);
    }
    c.lineTo(W, H); c.closePath(); c.fill();
    c.fillStyle = this.pal.mid;
    c.beginPath(); c.moveTo(0, H);
    for (let sx = 0; sx <= W + 20; sx += 20) {
      const u = (sx + off * 1.8) / 190;
      c.lineTo(sx, baseY - 40 - Math.sin(u + 2) * 30 - Math.sin(u * 0.53) * 26);
    }
    c.lineTo(W, H); c.closePath(); c.fill();
  }

  private trees(c: CanvasRenderingContext2D, cam: Camera, groundY: number): void {
    const par = 0.45, spacing = 230, scale = 0.55 + 0.45 * cam.z;
    const off = cam.x * cam.z * par;
    const first = Math.floor((off - 200) / spacing), last = Math.ceil((off + W + 200) / spacing);
    for (let i = first; i <= last; i++) {
      const h = hash32(7, i);
      if (h % 5 === 0) continue;
      const sx = i * spacing - off + ((h >>> 8) % 90) - 45;
      const size = (58 + ((h >>> 16) % 30)) * scale;
      const base = groundY - 6;
      c.lineWidth = 4; c.strokeStyle = OUTLINE;
      c.fillStyle = '#8a5a35';
      c.fillRect(sx - 7 * scale, base - size * 1.15, 14 * scale, size * 1.15);
      c.strokeRect(sx - 7 * scale, base - size * 1.15, 14 * scale, size * 1.15);
      c.fillStyle = (h & 1) ? '#5daa4c' : '#4f9c46';
      c.beginPath(); c.arc(sx, base - size * 1.45, size * 0.72, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#e2493c';
      for (let k = 0; k < 4; k++) {
        const a = ((h >>> (k * 5)) % 628) / 100, r = size * 0.45;
        c.beginPath(); c.arc(sx + Math.cos(a) * r, base - size * 1.45 + Math.sin(a) * r, 5.5 * scale, 0, Math.PI * 2); c.fill();
      }
    }
  }

  private ground(c: CanvasRenderingContext2D, cam: Camera, groundY: number, bestM: number): void {
    if (groundY > H + 10) return;
    c.fillStyle = this.pal.ground; c.fillRect(0, groundY, W, H - groundY);
    c.fillStyle = '#c9915a'; c.fillRect(0, groundY + 26 * Math.max(0.5, cam.z), W, H);
    c.fillStyle = '#68ad49'; c.fillRect(0, groundY, W, 6);
    c.strokeStyle = OUTLINE; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, groundY); c.lineTo(W, groundY); c.stroke();
    // distance posts: every 10 m, labelled every 50 m (labels thin out when zoomed out)
    const stepM = cam.z < 0.5 ? 50 : 10;
    const leftM = Math.floor((cam.x - W / 2 / cam.z) / 10 / stepM) * stepM;
    const rightM = (cam.x + W / 2 / cam.z) / 10;
    c.textAlign = 'center'; c.textBaseline = 'top';
    c.font = '700 26px system-ui, sans-serif';
    for (let m = Math.max(stepM, leftM); m <= rightM; m += stepM) {
      const x = cam.sx(m * 10), big = m % 50 === 0;
      c.fillStyle = big ? '#fff8e8' : 'rgba(255,248,232,0.6)';
      c.fillRect(x - 2, groundY - (big ? 22 : 12), 4, big ? 22 : 12);
      if (big) { c.fillStyle = 'rgba(58,42,63,0.75)'; c.fillText(`${m}`, x, groundY + 8); }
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
}
