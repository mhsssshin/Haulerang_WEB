// E7: the active-item queue, bottom left (away from the E4 Pip cam and the right-hand catch area): the front item
// big with "SPACE"/"TAP" under it, then the next two small. Taps on the front slot are the item button (main.ts).
import type { ItemId } from '../game/data/items';
import { ITEMS } from '../game/data/items';
import { LOGICAL_H as H } from '../config';
import { drawItemIcon, ITEM_TINT } from './ItemIcons';
import { hudRects, outlined, HUD_BODY_PX } from './Hud';
import { FONT } from '../core/fonts';

type Ctx = CanvasRenderingContext2D;
/** the front slot (centre, radius): also the touch target */
export const QUEUE_FRONT = { x: 92, y: H - 104, r: 54 } as const;
const SMALL_R = 30;

/** swapKey: the label under the next slot when Swap is unlocked (E7 ⑤), null otherwise */
export interface QueueView { queue: readonly ItemId[]; t: number; key: string; pop: number; swapKey?: string | null; swapPop?: number }

export function drawItemQueue(c: Ctx, v: QueueView): void {
  const { x, y, r } = QUEUE_FRONT;
  c.save();
  // slots: the front ring, then the two waiting
  const front = v.queue[0];
  const pulse = front ? 1 + 0.05 * Math.sin(v.t * 6) : 1, s = (v.pop > 0 ? 1 + 0.3 * Math.sin((1 - v.pop) * Math.PI) : 1) * pulse;
  c.fillStyle = 'rgba(47,35,56,0.55)'; c.strokeStyle = front ? ITEM_TINT[front] : 'rgba(255,248,232,0.6)'; c.lineWidth = 5;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
  if (front) drawItemIcon(c, front, x, y, r * 0.62 * s);
  for (let i = 1; i < ITEMS.queueMax; i++) {
    const sx = x + r + 22 + (i - 1) * (SMALL_R * 2 + 12) + SMALL_R, sy = y + r - SMALL_R;
    const it = v.queue[i];
    c.fillStyle = 'rgba(47,35,56,0.45)'; c.strokeStyle = 'rgba(255,248,232,0.55)'; c.lineWidth = 3;
    c.beginPath(); c.arc(sx, sy, SMALL_R, 0, Math.PI * 2); c.fill(); c.stroke();
    if (it) drawItemIcon(c, it, sx, sy, SMALL_R * 0.62);
  }
  // the arrow between front and next (FIFO reads left to right: front fires first)
  if (front) {
    c.font = `800 ${HUD_BODY_PX - 4}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    outlined(c, v.key, x, y + r + 4, '#fff8e8');
  }
  // E7 ⑤: Swap — a two-way arrow between the front and the next slot, the key under the next one
  if (v.swapKey && v.queue[1]) {
    const nx = nextX(), ny = y + r - SMALL_R, mx = x + r + 11, my = ny - SMALL_R - 2, sp = 1 + 0.35 * (v.swapPop ?? 0);
    c.save(); c.translate(mx, my); c.scale(sp, sp);
    c.strokeStyle = '#2f2338'; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
    const arrows = (): void => { c.beginPath(); c.moveTo(-12, -4); c.lineTo(12, -4); c.lineTo(6, -10); c.moveTo(12, 4); c.lineTo(-12, 4); c.lineTo(-6, 10); c.stroke(); };
    arrows(); c.strokeStyle = '#ffcf3f'; c.lineWidth = 3.5; arrows();
    c.restore();
    c.font = `800 ${HUD_BODY_PX - 8}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    outlined(c, v.swapKey, nx, ny + SMALL_R + 12, '#ffcf3f');
  }
  c.restore();
  hudRects.push({ id: 'itemQueue', x: x - r - 4, y: y - r - 4, w: r * 2 + 30 + (ITEMS.queueMax - 1) * (SMALL_R * 2 + 12), h: r * 2 + 20 });
}

/** centre x of the next slot (the swap target) */
function nextX(): number { return QUEUE_FRONT.x + QUEUE_FRONT.r + 22 + SMALL_R; }

/** E7 ⑤: is the logical point on the next slot? (the swap touch target) */
export function onQueueNext(lx: number, ly: number): boolean {
  const dx = lx - nextX(), dy = ly - (QUEUE_FRONT.y + QUEUE_FRONT.r - SMALL_R), R = SMALL_R + 12;
  return dx * dx + dy * dy <= R * R;
}

/** is the logical point on the front slot? (touch / click target) */
export function onQueueFront(lx: number, ly: number): boolean {
  const dx = lx - QUEUE_FRONT.x, dy = ly - QUEUE_FRONT.y, R = QUEUE_FRONT.r + 14;
  return dx * dx + dy * dy <= R * R;
}
