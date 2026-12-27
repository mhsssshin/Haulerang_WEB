// IMPROVEMENTS E17 ②: one landmark per altitude tier, passing by as the view climbs through it — a sea of clouds, the
// stratosphere's curved air glow, a satellite, the cratered Moon, red Mars, banded Jupiter with its red spot, the Sun's
// corona, a spiral galaxy. Cheap canvas paths (≤ ~12 per landmark, two landmarks at most at a tier change); the sky
// gradient itself is a cached bake in WorldRenderer (E24). Render only.
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';
import { TIERS } from '../game/data/altitude';

type Ctx = CanvasRenderingContext2D;
const mod = (v: number, n: number): number => ((v % n) + n) % n;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** the fractional tier position of a drawn height: tier k spans [k, k+1) (the galaxy keeps climbing slowly) */
export function tierPos(altPx: number): number {
  for (let k = TIERS.length - 1; k >= 0; k--) {
    const a = TIERS[k]?.altPx ?? 0;
    if (altPx >= a) {
      const next = TIERS[k + 1]?.altPx ?? a + 2500;
      return k + Math.min(0.999, (altPx - a) / (next - a));
    }
  }
  return 0;
}

/** "#rrggbb" a→b at f */
export function mixHex(a: string, b: string, f: number): string {
  const p = (s: string, i: number): number => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  let out = '#';
  for (let i = 0; i < 3; i++) out += Math.round(p(a, i) + (p(b, i) - p(a, i)) * f).toString(16).padStart(2, '0');
  return out;
}

/** how much of tier k's landmark shows at tier position pos (fades in entering it, out leaving it) */
export function landmarkAlpha(k: number, pos: number): number {
  return clamp01((pos - k + 0.25) / 0.35) * clamp01((k + 1.25 - pos) / 0.35);
}

/** draw the landmarks around tier position pos; panX = the camera's horizontal drift (screen px) */
export function drawTierProps(c: Ctx, pos: number, panX: number, t: number): void {
  const lo = Math.max(1, Math.floor(pos - 0.3)), hi = Math.min(TIERS.length - 1, Math.ceil(pos + 0.3));
  for (let k = lo; k <= hi; k++) {
    const a = landmarkAlpha(k, pos);
    if (a <= 0.01) continue;
    const f = pos - k, y = H * (0.18 + 0.55 * clamp01(f)); // it slides down the screen as the view climbs past it
    c.save(); c.globalAlpha = a;
    DRAW[k]?.(c, y, panX, t, f);
    c.restore();
  }
}

const DRAW: Record<number, (c: Ctx, y: number, panX: number, t: number, f: number) => void> = {
  1: (c, _y, panX, t, f) => { // above the clouds: a rolling sea of cloud below
    const base = H * (0.95 - 0.25 * clamp01(f + 0.3));
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.beginPath();
    for (let i = 0; i < 9; i++) { const x = mod(i * 170 - panX * 0.3 + t * 8, W + 340) - 170; c.ellipse(x, base + (i % 3) * 14, 120, 46 + (i % 2) * 14, 0, 0, Math.PI * 2); }
    c.fill();
    c.fillStyle = 'rgba(214,232,255,0.9)'; c.fillRect(0, base + 30, W, H - base);
  },
  2: (c, y, _panX, t) => { // stratosphere: the planet's curved air glow far below, high thin cirrus
    const R = 2200, cy = y + 380 + R;
    const g = c.createRadialGradient(W / 2, cy, R - 10, W / 2, cy, R + 120);
    g.addColorStop(0, 'rgba(150,215,255,0.9)'); g.addColorStop(0.3, 'rgba(110,170,255,0.45)'); g.addColorStop(1, 'rgba(60,90,220,0)');
    c.fillStyle = g; c.beginPath(); c.arc(W / 2, cy, R + 120, Math.PI, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const x = mod(i * 470 + t * 12, W + 400) - 200; c.beginPath(); c.moveTo(x, y - 60 + i * 30); c.quadraticCurveTo(x + 120, y - 80 + i * 30, x + 260, y - 52 + i * 30); c.stroke(); }
  },
  3: (c, y, panX, t) => { // satellite orbit: a little satellite tumbling past with its solar wings
    const x = mod(W * 0.78 - panX * 0.04 + t * 18, W + 300) - 150;
    c.translate(x, y); c.rotate(Math.sin(t * 0.6) * 0.3);
    c.fillStyle = '#3d6fd6'; c.strokeStyle = '#1b2a55'; c.lineWidth = 3;
    c.beginPath(); c.rect(-92, -14, 60, 28); c.rect(32, -14, 60, 28); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(200,220,255,0.6)'; c.lineWidth = 1.5; c.beginPath();
    for (const s of [-1, 1]) for (let i = 1; i < 4; i++) { c.moveTo(s * (32 + i * 15), -14); c.lineTo(s * (32 + i * 15), 14); }
    c.stroke();
    c.fillStyle = '#d9dde6'; c.strokeStyle = '#4a4f5e'; c.lineWidth = 3; c.beginPath(); c.roundRect(-30, -22, 60, 44, 8); c.fill(); c.stroke();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, -34, 7, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#4a4f5e'; c.beginPath(); c.moveTo(0, -22); c.lineTo(0, -28); c.stroke();
  },
  4: (c, y, panX) => { // the Moon: big, grey, cratered
    const x = mod(W * 0.72 - panX * 0.02, W + 300) - 150, R = 92;
    c.fillStyle = '#e4e6ee'; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(120,124,146,0.45)'; c.beginPath();
    for (const [dx, dy, r] of [[-30, -22, 20], [26, 18, 26], [-8, 42, 12], [40, -38, 10], [-50, 20, 9]] as const) { c.moveTo(x + dx + r, y + dy); c.arc(x + dx, y + dy, r, 0, Math.PI * 2); }
    c.fill();
    c.fillStyle = 'rgba(20,20,40,0.25)'; c.beginPath(); c.arc(x + 22, y + 10, R, -0.9, 2.2); c.arc(x, y, R, 2.2, -0.9, true); c.fill(); // the terminator
  },
  5: (c, y, panX) => { // Mars: the red planet with dark plains and a white cap
    const x = mod(W * 0.3 - panX * 0.02, W + 300) - 150, R = 74;
    c.fillStyle = '#d8572f'; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
    c.save(); c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(120,36,20,0.55)'; c.beginPath(); c.ellipse(x - 18, y + 6, 40, 16, 0.3, 0, Math.PI * 2); c.ellipse(x + 30, y - 22, 22, 10, -0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff3ea'; c.beginPath(); c.ellipse(x, y - R + 6, 30, 12, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  },
  6: (c, y, panX) => { // Jupiter: banded, with the great red spot
    const x = mod(W * 0.7 - panX * 0.015, W + 400) - 200, R = 124;
    c.save(); c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.clip();
    const bands = ['#e8c9a0', '#c98f5e', '#f1dcc0', '#b8784a', '#ead2ae', '#c48a5a', '#f0dcbf'];
    for (let i = 0; i < bands.length; i++) { c.fillStyle = bands[i] ?? '#e8c9a0'; c.fillRect(x - R, y - R + (i * 2 * R) / bands.length, 2 * R, (2 * R) / bands.length + 1); }
    c.fillStyle = '#c4452c'; c.beginPath(); c.ellipse(x + 34, y + 30, 30, 16, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(20,10,5,0.28)'; c.beginPath(); c.arc(x + 40, y + 10, R, -1, 2.4); c.arc(x, y, R, 2.4, -1, true); c.fill();
    c.restore();
  },
  7: (c, y, panX, t) => { // the Sun: a blazing disc with a pulsing corona and rays
    const x = mod(W * 0.32 - panX * 0.01, W + 400) - 200, R = 96;
    const g = c.createRadialGradient(x, y, R * 0.6, x, y, R * 2.6);
    g.addColorStop(0, 'rgba(255,230,140,0.95)'); g.addColorStop(0.35, 'rgba(255,150,40,0.5)'); g.addColorStop(1, 'rgba(255,90,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 2.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,210,110,0.6)'; c.lineWidth = 6; c.beginPath();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + t * 0.15, r1 = R * 1.15, r2 = R * (1.6 + 0.15 * Math.sin(t * 3 + i)); c.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); }
    c.stroke();
    c.fillStyle = '#fff3c0'; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
  },
  8: (c, y, panX, t) => { // the galaxy: a slowly turning spiral of light
    const x = mod(W * 0.62 - panX * 0.008, W + 500) - 250;
    c.translate(x, y); c.scale(1, 0.5); c.rotate(t * 0.05);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 70);
    g.addColorStop(0, 'rgba(255,245,220,0.95)'); g.addColorStop(1, 'rgba(200,160,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 70, 0, Math.PI * 2); c.fill();
    c.lineCap = 'round';
    for (let arm = 0; arm < 2; arm++) {
      for (let w = 0; w < 2; w++) {
        c.strokeStyle = w ? 'rgba(255,255,255,0.55)' : 'rgba(186,140,255,0.45)'; c.lineWidth = w ? 4 : 16;
        c.beginPath();
        for (let i = 0; i <= 24; i++) { const a = arm * Math.PI + i * 0.22, r = 18 + i * 9; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
        c.stroke();
      }
    }
  },
};
