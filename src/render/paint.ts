// Shared paint helpers for the arcade art pass (render only): colour shading and small glossy primitives.
// Colours stay in the data palettes (DATA_SCHEMAS); lighter/darker tones are derived here so the data shape is unchanged.

type Ctx = CanvasRenderingContext2D;

const cache = new Map<string, string>();

/** lighten (k > 0) or darken (k < 0) a #rrggbb colour by mixing towards white/black; memoised */
export function shade(hex: string, k: number): string {
  const key = `${hex}|${k}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v: number): number => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  const out = `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  cache.set(key, out);
  return out;
}

/** radial "lit sphere" fill: light from the upper left */
export function sphere(c: Ctx, x: number, y: number, r: number, base: string, lift = 0.45, drop = -0.28): CanvasGradient {
  const g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r * 1.08);
  g.addColorStop(0, shade(base, lift)); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, drop));
  return g;
}

/** vertical body gradient (top lit, bottom shaded) */
export function vgrad(c: Ctx, y0: number, y1: number, base: string, lift = 0.3, drop = -0.25): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(base, lift)); g.addColorStop(1, shade(base, drop));
  return g;
}

/** soft white gloss highlight (an ellipse) */
export function gloss(c: Ctx, x: number, y: number, rx: number, ry: number, rot = -0.5, a = 0.6): void {
  c.fillStyle = `rgba(255,255,255,${a})`;
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
}

/** four-point sparkle (gems, relics, gold) */
export function twinkle(c: Ctx, x: number, y: number, r: number, color = '#ffffff'): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r);
  c.fill();
}
