// The pre-throw forecast: what today's wind does and what waits along the route. Pure, and built from the very
// functions the flight reads (windAxAt, updraftColumnX, the spawner's gust zones, obstacleIn), so it cannot lie.
import { TUNING } from '../data/tuning';
import { WIND_OF_DAY } from '../data/windOfDay';
import { OBJECTS } from '../data/objects';
import { ECONOMY } from '../data/economy';
import { windAxAt, updraftColumnX, SEA_BAND_PX } from './Wind';
import { chunkCached, type ChunkCtx } from './ChunkSpawner';
import { obstaclesBetween } from './Obstacles';
import type { WindOfDayIdT } from '../data/ids';

/** today's wind as an arrow: forward = more launch speed, lift = less sag, gust = stronger updrafts */
export interface DayWind { dir: 'forward' | 'lift' | 'gust' | 'none'; level: 0 | 1 | 2 | 3; pct: number }
export function dayWind(id: WindOfDayIdT, tailwindItem = false): DayWind {
  const m = WIND_OF_DAY[id].mods;
  // the bought Tailwind pushes forward too (sim/stats multiplies the two)
  const v0 = (m.v0Mul ?? 1) * (tailwindItem ? ECONOMY.tailwind.v0Mul : 1);
  if (v0 > 1) return { dir: 'forward', level: tailwindItem ? 3 : 2, pct: Math.round((v0 - 1) * 100) };
  if (m.sagMul && m.sagMul < 1) return { dir: 'lift', level: 2, pct: Math.round((1 - m.sagMul) * 100) };
  if (m.gustMul && m.gustMul > 1) return { dir: 'gust', level: 3, pct: Math.round((m.gustMul - 1) * 100) };
  return { dir: 'none', level: 0, pct: 0 };
}

export type RouteMark =
  | { type: 'sea'; x: number; dir: 1 | -1 }
  | { type: 'updraft' | 'gust' | 'bird' | 'branch'; x: number };

export interface RouteCtx extends ChunkCtx { seed: number; throwIndex: number }

/** everything along (fromX, toX], nearest first. Sea wind is listed where it starts or turns round. */
export function routeAhead(r: RouteCtx, fromX: number, toX: number): RouteMark[] {
  const out: RouteMark[] = [], L = TUNING.chunkLengthPx;
  let prev = 0;
  for (let b = Math.max(0, Math.floor(fromX / SEA_BAND_PX)); b * SEA_BAND_PX <= toX; b++) {
    const x = b * SEA_BAND_PX, ax = windAxAt(r.seed, x), dir = Math.sign(ax);
    if (dir !== 0 && dir !== prev && x > fromX) out.push({ type: 'sea', x, dir: dir > 0 ? 1 : -1 });
    prev = dir;
  }
  for (let c = Math.max(0, Math.floor(fromX / L)); c <= Math.floor(toX / L); c++) {
    const col = updraftColumnX(r.seed, c);
    if (col !== null && col > fromX && col <= toX) out.push({ type: 'updraft', x: col });
    for (const o of chunkCached(r.seed, c, r)) {
      if (o.kind === 'gustZone' && OBJECTS.gustZone.effect.type === 'gust' && o.x > fromX && o.x <= toX) out.push({ type: 'gust', x: o.x });
    }
  }
  for (const o of obstaclesBetween(r.seed, r.throwIndex, fromX, toX)) out.push({ type: o.kind, x: o.x });
  return out.sort((a, b) => a.x - b.x);
}

/** the few marks the card has room for: obstacles first (up to 3), wind in what is left, shown in route order */
export function pickMarks(marks: readonly RouteMark[], max = 4): RouteMark[] {
  const isObstacle = (m: RouteMark): boolean => m.type === 'bird' || m.type === 'branch';
  const obs = marks.filter(isObstacle).slice(0, max - 1);
  const wind = marks.filter((m) => !isObstacle(m)).slice(0, max - obs.length);
  return [...obs, ...wind].sort((a, b) => a.x - b.x);
}
