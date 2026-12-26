// Camera (ARCHITECTURE §5): follows the boomerang out and back, zooms 1.0 → 0.35 with distance, keeps the hand on
// screen once ticksToHand ≤ 90. World: x right, y up, ground y = 0. Render-only (never feeds the sim).
import { LOGICAL_W as W, LOGICAL_H as H } from '../config';

export interface CamTarget { x: number; y: number; z: number }
export interface CamInput { flying: boolean; returning: boolean; bx: number; by: number; maxX: number; ticksToHand: number | null }

export const ZOOM_MIN = 0.35;
/** distance (world px) at which the zoom reaches ZOOM_MIN */
export const ZOOM_SPAN_PX = 2500;
/** E1: drawn height above the hand (world px) at which the zoom reaches ZOOM_MIN: a high climb opens the sky */
export const ALT_ZOOM_SPAN_PX = 2200;
/** screen fraction where the hand sits when the camera rests */
export const HAND_SCREEN_X = 0.22;
/** ground line at this screen fraction when the boomerang is low */
export const GROUND_SCREEN_Y = 0.86;

/** screen fraction where a high-flying boomerang rests: its haul stack stays clear of the hint line */
export const HIGH_SCREEN_Y = 0.42;
/** highest screen fraction it may reach while an updraft carries it */
export const TOP_SCREEN_Y = 0.37;

/** Pure: where the camera wants to be (centre in world px, zoom). */
export function cameraTarget(c: CamInput): CamTarget {
  let z = 1, x: number;
  if (!c.flying) x = (0.5 - HAND_SCREEN_X) * W;
  else {
    const far = Math.min(1, Math.max(0, c.bx) / ZOOM_SPAN_PX), high = Math.min(1, Math.max(0, c.by - 120) / ALT_ZOOM_SPAN_PX);
    z = 1 - (1 - ZOOM_MIN) * Math.max(far, high);
    if (c.returning && c.ticksToHand !== null && c.ticksToHand <= 90) {
      // hand and boomerang both in frame: hand at 15 % from the left, boomerang inside 88 %
      const needed = (0.73 * W) / Math.max(1, c.bx);
      z = Math.max(ZOOM_MIN, Math.min(z, needed));
    }
    const lead = (c.returning ? -0.12 : 0.14) * W / z;
    x = c.bx + lead;
    // never show much behind the thrower; on the way home keep the hand on screen
    const minX = (0.5 - HAND_SCREEN_X) * W / z;
    x = Math.max(x, minX);
    if (c.returning && c.ticksToHand !== null && c.ticksToHand <= 90) x = Math.min(x, (0.5 - 0.15) * W / z);
  }
  // vertical: ground near the bottom, follow the boomerang up when it climbs
  const baseY = (GROUND_SCREEN_Y - 0.5) * H / z;
  const y = Math.max(baseY, (c.flying ? c.by : 0) - (0.5 - HIGH_SCREEN_Y) * H / z);
  return { x, y, z };
}

export class Camera {
  x = (0.5 - HAND_SCREEN_X) * W; y = (GROUND_SCREEN_Y - 0.5) * H; z = 1;
  shake = 0;
  private shakeT = 0;

  update(t: CamTarget, dtSec: number): void {
    const k = 1 - Math.exp(-dtSec * 5), kz = 1 - Math.exp(-dtSec * 3);
    this.z += (t.z - this.z) * kz;
    this.x += (t.x - this.x) * k;
    this.y += (t.y - this.y) * k;
    this.shakeT += dtSec;
    this.shake = Math.max(0, this.shake - dtSec * 30);
  }
  /** an updraft outruns the smoothing: never let the boomerang slip up under the hint line */
  keepBelowTop(by: number): void { this.y = Math.max(this.y, by - (0.5 - TOP_SCREEN_Y) * H / this.z); }
  snap(t: CamTarget): void { this.x = t.x; this.y = t.y; this.z = t.z; }

  sx(wx: number): number { return (wx - this.x) * this.z + W / 2 + Math.sin(this.shakeT * 70) * this.shake; }
  sy(wy: number): number { return (this.y - wy) * this.z + H / 2 + Math.cos(this.shakeT * 83) * this.shake; }
}
