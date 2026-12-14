// The only place the title appears (AGENTS intro). Numbers: docs/BALANCE.md §1.
export const GAME_ID = 'haulerang';
export const GAME_TITLE = 'Haulerang';
export const SAVE_KEY = 'haulerang_save_v1';

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
/** tap vs hold on READY, in ticks (BALANCE §1) */
export const HOLD_TICKS = 9;
export const PX_PER_M = 10;

/** logical canvas size (ARCHITECTURE §5) and the backing-store cap (AGENTS §5) */
export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
export const BACKING_MAX_W = 2560;
export const BACKING_MAX_H = 1440;

export const FEATURES = {
  locales: ['en', 'ko'] as const,
  banner: false,
};
