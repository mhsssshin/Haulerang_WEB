// Pooled particles (AGENTS §5: ≤ 300 live): snag pops, PERFECT ring, coin stream to the wallet, dropped-haul
// scatter, stall sputter. Render-only: driven by sim events, never feeds the sim. World particles are stored in
// world px (the camera moves under them), UI particles in logical screen px.
import type { ObjectKind } from '../game/data/types';
import { drawItem } from './Items';
export const MAX_PARTICLES = 300;
/** E3: the snag pop stops growing after this many hits in a row */
export const SNAG_COMBO_CAP = 8;
/** E3: share of its speed a scattered coin keeps on each bounce */
const BOUNCE_KEEP = 0.55;

export type ParticleKind = 'spark' | 'coin' | 'ring' | 'puff' | 'petal' | 'star' | 'streak' | 'shard' | 'item';
interface P {
  alive: boolean; kind: ParticleKind; world: boolean;
  x: number; y: number; vx: number; vy: number; g: number;
  life: number; age: number; size: number; color: string;
  /** coin stream: target (screen px) */
  tx: number; ty: number;
  /** E3: world particles that bounce off the ground (y = 0) instead of falling through it */
  bounce: boolean;
  /** E12: the item an 'item' particle shows */
  item: ObjectKind;
}

export class Fx {
  private readonly pool: P[] = Array.from({ length: MAX_PARTICLES }, () => ({ alive: false, kind: 'spark', world: true, x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 1, age: 0, size: 1, color: '#fff', tx: 0, ty: 0, bounce: false, item: 'apple' }));
  private next = 0;
  /** deterministic jitter (render only; no Math.random needed) */
  private seed = 1;
  private rnd(): number { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }

  get live(): number { let n = 0; for (const p of this.pool) if (p.alive) n++; return n; }

  /** take a slot: a free one, or the oldest when full (the cap is never exceeded) */
  private take(): P {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[(this.next + i) % MAX_PARTICLES] as P;
      if (!p.alive) { this.next = (this.next + i + 1) % MAX_PARTICLES; return p; }
    }
    let oldest = this.pool[0] as P;
    for (const p of this.pool) if (p.age / p.life > oldest.age / oldest.life) oldest = p;
    return oldest;
  }
  private emit(o: Partial<P> & { kind: ParticleKind; x: number; y: number }): void {
    const p = this.take();
    Object.assign(p, { alive: true, world: true, vx: 0, vy: 0, g: 0, life: 0.6, age: 0, size: 6, color: '#fff', tx: 0, ty: 0, bounce: false, item: 'apple' }, o);
  }

  /** a snag: a pop that grows with the combo (E3: n = hits in a row, 1 = a lone snag), gold flakes from 3 on */
  snagPop(wx: number, wy: number, color: string, n = 1): void {
    const k = Math.min(n, SNAG_COMBO_CAP), m = 8 + 2 * k, sp = 160 + 22 * k;
    for (let i = 0; i < m; i++) { const a = i / m * Math.PI * 2 + this.rnd(); this.emit({ kind: 'spark', x: wx, y: wy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + 0.02 * k, size: 5 + 0.4 * k, color }); }
    if (n >= 3) for (let i = 0; i < 2 * k; i++) this.emit({ kind: 'star', x: wx, y: wy, vx: (this.rnd() - 0.5) * 320, vy: 120 + this.rnd() * 260, g: -520, life: 0.7, size: 9, color: i % 2 ? '#ffd23f' : '#fff3b0' });
  }
  /** E3: speed lines bursting out of a point (world px): the PERFECT launch, a booster */
  speedBurst(wx: number, wy: number, color: string, n = 18): void {
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + this.rnd() * 0.3, sp = 700 + this.rnd() * 500; this.emit({ kind: 'streak', x: wx, y: wy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.22 + this.rnd() * 0.12, size: 3 + this.rnd() * 2, color: i % 3 ? color : '#ffffff' }); }
  }
  /** E3: a perfect catch — confetti bursts up out of the glove (screen px) */
  confettiBurst(sx: number, sy: number, n = 40): void {
    const cols = ['#ffd23f', '#ff6b5e', '#6fd3ff', '#8ee06a', '#c79bff', '#ffffff'];
    for (let i = 0; i < n; i++) { const a = -Math.PI * (0.15 + 0.7 * this.rnd()), sp = 320 + this.rnd() * 420; this.emit({ kind: 'petal', world: false, x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 620, life: 1.1 + this.rnd() * 0.5, size: 7 + this.rnd() * 5, color: cols[i % cols.length] as string }); }
  }
  /** E8: a wall smashes — chunks fly on and tumble down, bouncing off the ground (world px) */
  shatter(wx: number, wy: number, color: string, n = 26): void {
    for (let i = 0; i < n; i++) this.emit({ kind: 'shard', x: wx + (this.rnd() - 0.5) * 30, y: wy + (this.rnd() - 0.5) * 120, vx: 150 + this.rnd() * 650, vy: (this.rnd() - 0.3) * 700, g: -1300, life: 1.2 + this.rnd() * 0.5, size: 7 + this.rnd() * 9, color: i % 4 ? color : '#ffffff', bounce: true });
  }
  /** E5: breaking into space — a burst of twinkling stardust (world px) */
  stardust(wx: number, wy: number, n = 36): void {
    for (let i = 0; i < n; i++) { const a = this.rnd() * Math.PI * 2, sp = 120 + this.rnd() * 420; this.emit({ kind: 'star', x: wx, y: wy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9 + this.rnd() * 0.6, size: 6 + this.rnd() * 6, color: i % 3 ? '#fff3b0' : i % 2 ? '#c9b6ff' : '#9fe8ff' }); }
  }
  /** E12: a snagged item zips from the blade into its pocket chip (screen px), with a portal ring where it vanished */
  itemFly(sx: number, sy: number, tx: number, ty: number, kind: ObjectKind): void {
    this.emit({ kind: 'ring', world: false, x: sx, y: sy, life: 0.35, size: 10, color: '#c79bff' });
    this.emit({ kind: 'item', world: false, x: sx, y: sy, vx: (this.rnd() - 0.5) * 260, vy: -260 - this.rnd() * 120, life: 0.85, size: 13, color: '#fff', tx, ty, item: kind });
  }
  /** E12: a miss — the pocket bursts and its items tumble down the screen (screen px) */
  spill(sx: number, sy: number, kinds: readonly ObjectKind[]): void {
    for (let i = 0; i < Math.min(18, kinds.length); i++) this.emit({ kind: 'item', world: false, x: sx + (this.rnd() - 0.5) * 120, y: sy, vx: (this.rnd() - 0.5) * 420, vy: -200 - this.rnd() * 260, g: 1100, life: 1.3, size: 13, color: '#fff', tx: -1, ty: -1, item: kinds[i] as ObjectKind });
  }
  /** E3: an overloaded blade sweats (world px) */
  sweat(wx: number, wy: number): void { this.emit({ kind: 'puff', x: wx + (this.rnd() - 0.5) * 30, y: wy + 14, vx: (this.rnd() - 0.5) * 120, vy: 90 + this.rnd() * 60, g: -700, life: 0.55, size: 4, color: '#8fd8ff' }); }
  hazardPuff(wx: number, wy: number): void {
    for (let i = 0; i < 6; i++) this.emit({ kind: 'puff', x: wx + (this.rnd() - 0.5) * 30, y: wy + (this.rnd() - 0.5) * 30, vx: (this.rnd() - 0.5) * 60, vy: 30 + this.rnd() * 40, life: 0.7, size: 12, color: 'rgba(245,242,232,0.8)' });
  }
  /** PERFECT ring (screen px) */
  ring(sx: number, sy: number, color: string): void { this.emit({ kind: 'ring', world: false, x: sx, y: sy, life: 0.5, size: 20, color }); }
  /** coins fly from (sx, sy) to the wallet at (tx, ty) (screen px) */
  coinStream(sx: number, sy: number, tx: number, ty: number, n: number): void {
    for (let i = 0; i < Math.min(n, 40); i++) this.emit({ kind: 'coin', world: false, x: sx + (this.rnd() - 0.5) * 40, y: sy + (this.rnd() - 0.5) * 40, vx: (this.rnd() - 0.5) * 300, vy: -200 - this.rnd() * 200, life: 0.9 + i * 0.02, size: 9, color: '#ffd23f', tx, ty });
  }
  /** dropped haul: coins burst up and bounce comically along the ground before they fade (world px, E3) */
  scatter(wx: number, wy: number, n: number): void {
    for (let i = 0; i < Math.min(n, 40); i++) { const a = -Math.PI * (0.1 + 0.8 * this.rnd()); this.emit({ kind: 'coin', x: wx, y: wy, vx: Math.cos(a) * (140 + this.rnd() * 260), vy: -Math.sin(a) * (320 + this.rnd() * 380), g: -1100, life: 1.8, size: 9, color: i % 4 ? '#c9c3d2' : '#ffd23f', bounce: true }); }
  }
  /** wind burst when a gust takes the boomerang: streaks shoot up (+1) or down (−1) */
  gust(wx: number, wy: number, sign: 1 | -1, color: string, n = 22): void {
    for (let i = 0; i < n; i++) this.emit({ kind: 'streak', x: wx + (this.rnd() - 0.5) * 170, y: wy + (this.rnd() - 0.5) * 120 - sign * 40, vx: (this.rnd() - 0.5) * 60, vy: sign * (500 + this.rnd() * 700), life: 0.35 + this.rnd() * 0.35, size: 3 + this.rnd() * 3, color: i % 3 ? color : '#ffffff' });
  }
  /** relic home: confetti rains over the whole screen (screen px) */
  confetti(w: number): void {
    const cols = ['#ffd23f', '#ff6b5e', '#6fd3ff', '#8ee06a', '#c79bff', '#ffffff'];
    for (let i = 0; i < 90; i++) this.emit({ kind: 'petal', world: false, x: this.rnd() * w, y: -20 - this.rnd() * 260, vx: (this.rnd() - 0.5) * 120, vy: 180 + this.rnd() * 220, g: 90, life: 2.2 + this.rnd() * 0.9, size: 9 + this.rnd() * 6, color: cols[i % cols.length] as string });
  }
  /** Comet exhaust: fire behind the blade (world px) */
  flame(wx: number, wy: number): void {
    for (let i = 0; i < 3; i++) this.emit({ kind: 'puff', x: wx - 14 - this.rnd() * 26, y: wy + (this.rnd() - 0.5) * 24, vx: -260 - this.rnd() * 200, vy: (this.rnd() - 0.5) * 90, life: 0.4, size: 9 + this.rnd() * 9, color: i === 0 ? '#fff0a0' : i === 1 ? '#ffae2e' : '#ff5a2a' });
  }
  sputter(wx: number, wy: number): void { this.emit({ kind: 'puff', x: wx, y: wy, vx: -40, vy: 20, life: 0.5, size: 9, color: 'rgba(90,80,95,0.6)' }); }
  trail(wx: number, wy: number, kind: 'petal' | 'star', color: string): void { this.emit({ kind, x: wx, y: wy, vx: (this.rnd() - 0.5) * 40, vy: -20 - this.rnd() * 30, life: 0.8, size: kind === 'petal' ? 6 : 5, color }); }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) { p.alive = false; continue; }
      if ((p.kind === 'coin' && !p.world) || (p.kind === 'item' && p.tx >= 0)) {
        // home in on the wallet after a short burst
        const k = Math.min(1, Math.max(0, (p.age - 0.25) / 0.5));
        p.x += p.vx * dt * (1 - k) + (p.tx - p.x) * k * Math.min(1, dt * 10);
        p.y += p.vy * dt * (1 - k) + (p.ty - p.y) * k * Math.min(1, dt * 10);
        p.vy += 500 * dt;
      } else {
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.bounce && p.world && p.y < 6 && p.vy < 0) { p.y = 6; p.vy = -p.vy * BOUNCE_KEEP; p.vx *= 0.8; } // E3: boing
      }
    }
  }

  draw(c: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, z: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      const x = p.world ? sx(p.x) : p.x, y = p.world ? sy(p.y) : p.y;
      const f = 1 - p.age / p.life;
      const s = p.world ? Math.max(0.6, z) : 1;
      c.globalAlpha = p.kind === 'coin' && !p.world ? 1 : f;
      switch (p.kind) {
        case 'ring': c.strokeStyle = p.color; c.lineWidth = 8 * f; c.beginPath(); c.arc(x, y, p.size + (1 - f) * 90, 0, Math.PI * 2); c.stroke(); break;
        case 'coin': c.fillStyle = p.color; c.strokeStyle = '#2f2338'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, p.size * s, 0, Math.PI * 2); c.fill(); c.stroke(); break;
        case 'puff': c.fillStyle = p.color; c.beginPath(); c.arc(x, y, p.size * s * (1.4 - f * 0.4), 0, Math.PI * 2); c.fill(); break;
        case 'streak': c.strokeStyle = p.color; c.lineWidth = p.size; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - p.vx * 0.07 * s, y + p.vy * 0.07 * s); c.stroke(); c.lineCap = 'butt'; break;
        case 'petal': c.fillStyle = p.color; c.beginPath(); c.ellipse(x, y, p.size * s, p.size * s * 0.5, p.age * 6, 0, Math.PI * 2); c.fill(); break;
        case 'item': { const k = p.tx >= 0 ? 1 - 0.4 * Math.max(0, (p.age / p.life - 0.6) / 0.4) : 1; c.globalAlpha = p.tx >= 0 ? 1 : f; drawItem(c, p.item, x, y, p.size * k); break; }
        case 'shard': c.save(); c.translate(x, y); c.rotate(p.age * 9 + p.size); c.fillStyle = p.color; c.strokeStyle = 'rgba(40,30,50,0.5)'; c.lineWidth = 1.5; c.fillRect(-p.size * s * 0.7, -p.size * s * 0.4, p.size * s * 1.4, p.size * s * 0.8); c.strokeRect(-p.size * s * 0.7, -p.size * s * 0.4, p.size * s * 1.4, p.size * s * 0.8); c.restore(); break;
        case 'star': c.fillStyle = p.color; c.fillRect(x - p.size * s * 0.5, y - 1.5, p.size * s, 3); c.fillRect(x - 1.5, y - p.size * s * 0.5, 3, p.size * s); break;
        default: c.fillStyle = p.color; c.beginPath(); c.arc(x, y, p.size * s * f + 1, 0, Math.PI * 2); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
}
