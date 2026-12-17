// Pooled particles (AGENTS §5: ≤ 300 live): snag pops, PERFECT ring, coin stream to the wallet, dropped-haul
// scatter, stall sputter. Render-only: driven by sim events, never feeds the sim. World particles are stored in
// world px (the camera moves under them), UI particles in logical screen px.
export const MAX_PARTICLES = 300;

export type ParticleKind = 'spark' | 'coin' | 'ring' | 'puff' | 'petal' | 'star' | 'streak';
interface P {
  alive: boolean; kind: ParticleKind; world: boolean;
  x: number; y: number; vx: number; vy: number; g: number;
  life: number; age: number; size: number; color: string;
  /** coin stream: target (screen px) */
  tx: number; ty: number;
}

export class Fx {
  private readonly pool: P[] = Array.from({ length: MAX_PARTICLES }, () => ({ alive: false, kind: 'spark', world: true, x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 1, age: 0, size: 1, color: '#fff', tx: 0, ty: 0 }));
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
    Object.assign(p, { alive: true, world: true, vx: 0, vy: 0, g: 0, life: 0.6, age: 0, size: 6, color: '#fff', tx: 0, ty: 0 }, o);
  }

  snagPop(wx: number, wy: number, color: string): void {
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + this.rnd(); this.emit({ kind: 'spark', x: wx, y: wy, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.35, size: 5, color }); }
  }
  hazardPuff(wx: number, wy: number): void {
    for (let i = 0; i < 6; i++) this.emit({ kind: 'puff', x: wx + (this.rnd() - 0.5) * 30, y: wy + (this.rnd() - 0.5) * 30, vx: (this.rnd() - 0.5) * 60, vy: 30 + this.rnd() * 40, life: 0.7, size: 12, color: 'rgba(245,242,232,0.8)' });
  }
  /** PERFECT ring (screen px) */
  ring(sx: number, sy: number, color: string): void { this.emit({ kind: 'ring', world: false, x: sx, y: sy, life: 0.5, size: 20, color }); }
  /** coins fly from (sx, sy) to the wallet at (tx, ty) (screen px) */
  coinStream(sx: number, sy: number, tx: number, ty: number, n: number): void {
    for (let i = 0; i < Math.min(n, 40); i++) this.emit({ kind: 'coin', world: false, x: sx + (this.rnd() - 0.5) * 40, y: sy + (this.rnd() - 0.5) * 40, vx: (this.rnd() - 0.5) * 300, vy: -200 - this.rnd() * 200, life: 0.9 + i * 0.02, size: 9, color: '#ffd23f', tx, ty });
  }
  /** dropped haul: coins fly off and fade (world px) */
  scatter(wx: number, wy: number, n: number): void {
    for (let i = 0; i < Math.min(n, 40); i++) { const a = -Math.PI * (0.1 + 0.8 * this.rnd()); this.emit({ kind: 'coin', x: wx, y: wy, vx: Math.cos(a) * (120 + this.rnd() * 220), vy: -Math.sin(a) * (200 + this.rnd() * 260), g: -700, life: 1.1, size: 9, color: '#c9c3d2' }); }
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
      if (p.kind === 'coin' && !p.world) {
        // home in on the wallet after a short burst
        const k = Math.min(1, Math.max(0, (p.age - 0.25) / 0.5));
        p.x += p.vx * dt * (1 - k) + (p.tx - p.x) * k * Math.min(1, dt * 10);
        p.y += p.vy * dt * (1 - k) + (p.ty - p.y) * k * Math.min(1, dt * 10);
        p.vy += 500 * dt;
      } else { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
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
        case 'star': c.fillStyle = p.color; c.fillRect(x - p.size * s * 0.5, y - 1.5, p.size * s, 3); c.fillRect(x - 1.5, y - p.size * s * 0.5, 3, p.size * s); break;
        default: c.fillStyle = p.color; c.beginPath(); c.arc(x, y, p.size * s * f + 1, 0, Math.PI * 2); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
}
