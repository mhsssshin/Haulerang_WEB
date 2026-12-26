// E8 (IMPROVEMENTS 2026-12-26): break walls at milestone distances. A blade with momentum to spare smashes through
// and gets a kick; one that would have turned within `minRemM` of the wall anyway bounces off and heads home, so the
// most a wall ever costs is minRemM of distance (balance: BALANCE §7d). Render and locales name them by id.
import type { WallDef } from './types';

export const WALLS: readonly WallDef[] = [
  { id: 'fence', atM: 100, minRemM: 12 },
  { id: 'clouds', atM: 250, minRemM: 20 },
  { id: 'glass', atM: 500, minRemM: 30 },
];
/** a smashed wall adds this share of the speed it had (out leg only) */
export const WALL_BOOST = 0;
/** a blocked blade rebounds with this share of its speed */
export const WALL_REBOUND = 0.3;
