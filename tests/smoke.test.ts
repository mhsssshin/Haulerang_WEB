import { test, eq, assert } from './lib/t';
import { GAME_ID, SAVE_KEY, FIXED_DT, HOLD_TICKS, PX_PER_M, MAX_FRAME_DT } from '../src/config';

test('config: identifiers and global constants (BALANCE §1)', () => {
  eq(GAME_ID, 'haulerang');
  eq(SAVE_KEY, 'haulerang_save_v1');
  eq(FIXED_DT, 1 / 60);
  eq(MAX_FRAME_DT, 0.05);
  eq(HOLD_TICKS, 9);
  eq(PX_PER_M, 10);
  assert(MAX_FRAME_DT > FIXED_DT, 'accumulator cap above one tick');
});
