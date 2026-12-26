// E12 (IMPROVEMENTS 2026-12-26): the haul goes into a "pocket dimension". The blade stays clean, and the top-right HUD
// shows what is in the pocket as icon × count chips, with a weight bar under them (green → orange → shaking red, the
// same load as the E3 sweat and the E4 Pip pant). Snagged items fly into their chip (Fx 'item'), which pops.
import type { ObjectKind } from '../game/data/types';
import { FONT } from '../core/fonts';
import { LOGICAL_W as W } from '../config';
import { drawItem } from './Items';
import { hudRects, outlined, pill, HUD_BODY_PX } from './Hud';

type Ctx = CanvasRenderingContext2D;
/** top of the pocket panel (under the wallet and the haul lock), chip size, chips per row, rows shown */
const TOP = 138, CHIP_W = 104, CHIP_H = 42, PER_ROW = 2, ROWS = 3; // 2 wide: clear of the centred hint pill (E14)
const BAR_W = PER_ROW * CHIP_W - 8, BAR_H = 14;
/** where each kind's chip was drawn last (screen px): snag fly-ins aim here */
const chipAt = new Map<ObjectKind, [number, number]>();
/** where a new kind's chip will appear (the panel's top-left slot) */
export const POCKET_XY: [number, number] = [W - 40 - PER_ROW * CHIP_W + CHIP_W / 2, TOP + CHIP_H / 2];
export function chipXY(kind: ObjectKind): [number, number] { return chipAt.get(kind) ?? POCKET_XY; }
/** the centre of the panel (catch payout / miss spill start here) */
export function pocketCentre(): [number, number] { return [W - 40 - (PER_ROW * CHIP_W) / 2, TOP + CHIP_H]; }

export interface LootView { counts: ReadonlyArray<readonly [ObjectKind, number]>; load: number; t: number; pop: ReadonlyMap<ObjectKind, number> }

export function drawLootHud(c: Ctx, v: LootView): void {
  const shown = v.counts.slice(0, PER_ROW * ROWS), x0 = W - 40 - PER_ROW * CHIP_W;
  c.save();
  c.textBaseline = 'middle';
  shown.forEach(([kind, n], i) => {
    const col = i % PER_ROW, row = Math.floor(i / PER_ROW);
    const x = x0 + col * CHIP_W, y = TOP + row * (CHIP_H + 6);
    const age = v.pop.get(kind) ?? 9, s = age >= 0 && age < 0.3 ? 1 + 0.35 * Math.sin((age / 0.3) * Math.PI) : 1; // pops when the fly-in lands
    pill(c, x, y, CHIP_W - 8, CHIP_H, 'rgba(58,32,92,0.72)');
    c.save(); c.translate(x + 22, y + CHIP_H / 2); c.scale(s, s); drawItem(c, kind, 0, 0, 13); c.restore();
    c.font = `800 ${HUD_BODY_PX - 2}px ${FONT}`; c.textAlign = 'left';
    outlined(c, `×${n}`, x + 40, y + CHIP_H / 2 + 1, '#ffffff', 5);
    chipAt.set(kind, [x + 22, y + CHIP_H / 2]);
  });
  const rows = Math.max(1, Math.ceil(shown.length / PER_ROW));
  const extra = v.counts.length - shown.length;
  const by = TOP + rows * (CHIP_H + 6) + 2;
  if (extra > 0) { c.font = `800 ${HUD_BODY_PX - 10}px ${FONT}`; c.textAlign = 'right'; outlined(c, `+${extra}`, W - 40, by - 8, '#e6dcff', 4); }
  // the weight bar: how much of what the spin can hold (1 = it sags)
  const f = Math.max(0, Math.min(1.2, v.load)) / 1.2, shake = v.load >= 1 ? Math.sin(v.t * 60) * 2 : 0;
  const bx = W - 40 - BAR_W + shake;
  c.fillStyle = 'rgba(30,18,46,0.7)'; c.fillRect(bx - 2, by - 2, BAR_W + 4, BAR_H + 4);
  c.fillStyle = v.load >= 1 ? '#ff4b3e' : v.load >= 0.75 ? '#ffa53a' : '#7ddc5a';
  c.fillRect(bx, by, BAR_W * f, BAR_H);
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(bx + BAR_W / 1.2 - 1, by - 3, 2, BAR_H + 6); // the sag line (load 1)
  hudRects.push({ id: 'pocket', x: x0 - 4, y: TOP - 4, w: PER_ROW * CHIP_W + 8, h: by + BAR_H + 6 - (TOP - 4) });
  c.restore();
}
