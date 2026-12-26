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

export interface QueueView { queue: readonly ItemId[]; t: number; key: string; pop: number; }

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
  c.restore();
  hudRects.push({ id: 'itemQueue', x: x - r - 4, y: y - r - 4, w: r * 2 + 30 + (ITEMS.queueMax - 1) * (SMALL_R * 2 + 12), h: r * 2 + 20 });
}

/** is the logical point on the front slot? (touch / click target) */
export function onQueueFront(lx: number, ly: number): boolean {
  const dx = lx - QUEUE_FRONT.x, dy = ly - QUEUE_FRONT.y, R = QUEUE_FRONT.r + 14;
  return dx * dx + dy * dy <= R * R;
}
