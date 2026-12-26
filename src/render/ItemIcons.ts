// E7: procedural icons for the active items (no atlas change) and the capsule they ride in.
import type { ItemId } from '../game/data/items';

type Ctx = CanvasRenderingContext2D;
export const ITEM_TINT: Readonly<Record<ItemId, string>> = { rocket: '#ff6b4a', magnet: '#e8453c', mega: '#ffcf3f', slowmo: '#5cc8ff', rescue: '#7ed957' };

/** one item icon centred at (x, y), radius r */
export function drawItemIcon(c: Ctx, item: ItemId, x: number, y: number, r: number): void {
  c.save(); c.translate(x, y); c.lineJoin = 'round'; c.lineCap = 'round';
  const ink = '#2f2338', lw = Math.max(2, r * 0.13);
  c.lineWidth = lw; c.strokeStyle = ink;
  switch (item) {
    case 'rocket': {
      c.rotate(-Math.PI / 4);
      c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(-r * 0.25, r * 0.55); c.lineTo(0, r * 1.0); c.lineTo(r * 0.25, r * 0.55); c.closePath(); c.fill();
      c.fillStyle = '#e8453c'; c.beginPath(); c.moveTo(-r * 0.3, r * 0.3); c.lineTo(-r * 0.55, r * 0.65); c.lineTo(-r * 0.25, r * 0.55); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(r * 0.3, r * 0.3); c.lineTo(r * 0.55, r * 0.65); c.lineTo(r * 0.25, r * 0.55); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#f4f4f8'; c.beginPath(); c.moveTo(0, -r * 0.9); c.quadraticCurveTo(r * 0.38, -r * 0.4, r * 0.3, r * 0.55); c.lineTo(-r * 0.3, r * 0.55); c.quadraticCurveTo(-r * 0.38, -r * 0.4, 0, -r * 0.9); c.fill(); c.stroke();
      c.fillStyle = '#5cc8ff'; c.beginPath(); c.arc(0, -r * 0.2, r * 0.17, 0, Math.PI * 2); c.fill(); c.stroke();
      break;
    }
    case 'magnet': {
      c.lineWidth = r * 0.42; c.strokeStyle = ink; c.beginPath(); c.arc(0, -r * 0.05, r * 0.5, Math.PI, 0); c.lineTo(r * 0.5, r * 0.55); c.moveTo(-r * 0.5, -r * 0.05); c.lineTo(-r * 0.5, r * 0.55); c.stroke();
      c.lineWidth = r * 0.28; c.strokeStyle = '#e8453c'; c.beginPath(); c.arc(0, -r * 0.05, r * 0.5, Math.PI, 0); c.lineTo(r * 0.5, r * 0.3); c.moveTo(-r * 0.5, -r * 0.05); c.lineTo(-r * 0.5, r * 0.3); c.stroke();
      c.strokeStyle = '#f4f4f8'; c.beginPath(); c.moveTo(-r * 0.5, r * 0.36); c.lineTo(-r * 0.5, r * 0.55); c.moveTo(r * 0.5, r * 0.36); c.lineTo(r * 0.5, r * 0.55); c.stroke();
      break;
    }
    case 'mega': {
      c.fillStyle = '#ffcf3f'; c.beginPath(); c.moveTo(-r * 0.85, r * 0.35); c.quadraticCurveTo(0, -r * 1.05, r * 0.85, r * 0.35); c.quadraticCurveTo(r * 0.7, r * 0.6, r * 0.45, r * 0.45); c.quadraticCurveTo(0, -r * 0.35, -r * 0.45, r * 0.45); c.quadraticCurveTo(-r * 0.7, r * 0.6, -r * 0.85, r * 0.35); c.fill(); c.stroke();
      c.lineWidth = lw * 0.9; c.beginPath(); c.moveTo(r * 0.55, -r * 0.85); c.lineTo(r * 0.9, -r * 0.85); c.lineTo(r * 0.9, -r * 0.5); c.moveTo(r * 0.9, -r * 0.85); c.lineTo(r * 0.55, -r * 0.5); c.stroke();
      break;
    }
    case 'slowmo': {
      c.fillStyle = '#5cc8ff'; c.beginPath(); c.arc(0, 0, r * 0.8, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#f4f4f8'; c.beginPath(); c.arc(0, 0, r * 0.6, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r * 0.45); c.moveTo(0, 0); c.lineTo(r * 0.3, r * 0.12); c.stroke();
      c.fillStyle = ink; c.fillRect(-r * 0.18, -r * 1.0, r * 0.36, r * 0.18);
      break;
    }
    case 'rescue': {
      c.lineWidth = r * 0.42; c.strokeStyle = ink; c.beginPath(); c.arc(0, 0, r * 0.6, 0, Math.PI * 2); c.stroke();
      c.lineWidth = r * 0.3;
      for (let i = 0; i < 4; i++) { c.strokeStyle = i % 2 ? '#f4f4f8' : '#ff6b4a'; c.beginPath(); c.arc(0, 0, r * 0.6, i * Math.PI / 2, (i + 1) * Math.PI / 2); c.stroke(); }
      break;
    }
  }
  c.restore();
}

/** E7: the floating capsule (a glossy bubble with a "?" spark): the item inside is a surprise */
export function drawCapsule(c: Ctx, x: number, y: number, r: number, t: number): void {
  c.save();
  const bob = Math.sin(t * 4 + x * 0.01) * r * 0.12;
  const g = c.createRadialGradient(x - r * 0.3, y + bob - r * 0.35, r * 0.1, x, y + bob, r);
  g.addColorStop(0, '#fff6c8'); g.addColorStop(0.55, '#c58cff'); g.addColorStop(1, '#6b3fd1');
  c.fillStyle = g; c.strokeStyle = '#2f2338'; c.lineWidth = Math.max(2, r * 0.12);
  c.beginPath(); c.arc(x, y + bob, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#ffffff'; c.font = `900 ${Math.round(r * 1.15)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('?', x, y + bob + r * 0.06);
  c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(x - r * 0.42, y + bob - r * 0.45, r * 0.22, r * 0.12, -0.7, 0, Math.PI * 2); c.fill();
  c.restore();
}
