// Item icons shared by the world objects and the haul stack on the blade (PRD §14: recognisable at 120 px / 821×462).
import type { ObjectKind } from '../game/data/types';

export const OUTLINE = '#2f2338';

/** Draw a haul/relic item centred at (x, y) with radius r (screen px). */
export function drawItem(c: CanvasRenderingContext2D, kind: ObjectKind, x: number, y: number, r: number): void {
  c.lineWidth = Math.max(2, r * 0.18); c.strokeStyle = OUTLINE; c.lineJoin = 'round';
  switch (kind) {
    case 'apple':
      c.fillStyle = '#e2493c'; c.beginPath(); c.arc(x - r * 0.28, y, r * 0.72, 0, Math.PI * 2); c.arc(x + r * 0.28, y, r * 0.72, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x, y + r * 0.05, r, r * 0.86, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(x - r * 0.4, y - r * 0.3, r * 0.18, r * 0.28, 0.5, 0, Math.PI * 2); c.fill();
      leaf(c, x, y - r * 0.85, r);
      break;
    case 'pear':
      c.fillStyle = '#c4d84a'; c.beginPath(); c.arc(x, y + r * 0.25, r * 0.78, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(x, y - r * 0.38, r * 0.48, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(x, y + r * 0.25, r * 0.74, 0, Math.PI * 2); c.fill();
      leaf(c, x, y - r * 0.85, r);
      break;
    case 'melon':
      c.fillStyle = '#4fae5a'; c.beginPath(); c.ellipse(x, y, r * 1.1, r * 0.9, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.strokeStyle = '#2d7a38'; c.lineWidth = Math.max(2, r * 0.14);
      for (const k of [-0.5, 0, 0.5]) { c.beginPath(); c.ellipse(x + k * r, y, r * 0.18, r * 0.82, 0, 0, Math.PI * 2); c.stroke(); }
      break;
    case 'gem':
      c.fillStyle = '#56d6f0'; c.beginPath(); c.moveTo(x - r, y - r * 0.3); c.lineTo(x - r * 0.5, y - r * 0.85); c.lineTo(x + r * 0.5, y - r * 0.85); c.lineTo(x + r, y - r * 0.3); c.lineTo(x, y + r); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.moveTo(x - r * 0.45, y - r * 0.3); c.lineTo(x, y - r * 0.75); c.lineTo(x + r * 0.1, y - r * 0.3); c.closePath(); c.fill();
      break;
    case 'goldenAcorn':
      c.fillStyle = '#f2b730'; c.beginPath(); c.ellipse(x, y + r * 0.2, r * 0.75, r * 0.85, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#9a6a2a'; c.beginPath(); c.ellipse(x, y - r * 0.45, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x - r * 0.3, y + r * 0.1, r * 0.16, 0, Math.PI * 2); c.fill();
      break;
    case 'relic':
      c.fillStyle = '#ffd23f'; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      c.closePath(); c.fill(); c.stroke();
      break;
    default:
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 0.6, 0, Math.PI * 2); c.fill(); c.stroke();
  }
}
function leaf(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = '#3f8f3a'; c.beginPath(); c.ellipse(x + r * 0.32, y, r * 0.36, r * 0.17, -0.5, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#5a3d2b'; c.lineWidth = Math.max(1.5, r * 0.12); c.beginPath(); c.moveTo(x, y + r * 0.15); c.lineTo(x - r * 0.05, y - r * 0.25); c.stroke();
}
