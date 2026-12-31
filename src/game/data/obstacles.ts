// Route obstacles (player feedback 2026-12-30, part 1-B): a crossing bird and a tree branch. Numbers in BALANCE §4.4.
// Nothing living is ever hit (PEGI / PRD §5.6): the bird only shakes the blade with the draught of its wings.
export const OBSTACLE = {
  /** no obstacle before this distance (past TUNING.noHazardBeforeM) */
  minM: 60,
  /** lifetime throws before the first one: the coached throws stay clean */
  fromThrow: 5,
  /** share of 100 m chunks that hold one */
  chance: 0.3,
  /** kept clear of break walls and updraft columns, so each reads as its own thing */
  wallClearPx: 150,
  columnClearPx: 150,
  /** height of the obstacle's centre, relative to the glide line (the blade trails it a little when fast) */
  offsetPx: -30,
  branch: { halfPx: 90, jitterPx: 40, vxMul: 0.9 },
  bird: { halfPx: 75, swingPx: 220, periodTicks: 90, vxMul: 0.95, spinLoss: 0.03 },
  /** a draught never drains the spin below stallSpin + this: it cannot end a throw by itself */
  spinFloor: 0.1,
} as const;

export type ObstacleKind = 'bird' | 'branch';
