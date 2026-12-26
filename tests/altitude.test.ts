// IMPROVEMENTS E1: the display altitude (render/Altitude.ts) — a 45° launch, ground kept at 0, order of heights kept.
import { test, eq, assert, near } from './lib/t';
import { altY, liftPx, turnFactor, LIFT_MAX_PX } from '../src/render/Altitude';
import { cameraTarget, ZOOM_MIN } from '../src/render/Camera';
import { arcPx } from '../src/game/sim/GlideLine';
import { TUNING } from '../src/game/data/tuning';

test('altitude (E1): the out leg leaves the hand at ≥ 45° (lift, plus the glide line once it climbs); the lift levels off', () => {
  eq(liftPx(0), 0); eq(liftPx(-50), 0);
  const dx = 1, slope = (altY(dx, TUNING.hand.y) - altY(0, TUNING.hand.y)) / dx;
  near(slope, 1, 0.01, `lift slope ${slope}`);
  assert((altY(dx, TUNING.hand.y + arcPx(dx)) - TUNING.hand.y) / dx <= 1.2, 'never steeper than ~50° on paper');
  assert(liftPx(20000) <= LIFT_MAX_PX && liftPx(20000) > LIFT_MAX_PX * 0.99, 'levels off');
});

test('altitude (E1): the ground stays at 0, a sim point at hand height gets the full lift, heights keep their order', () => {
  for (const x of [0, 300, 2000, 9000]) {
    eq(altY(x, 0), 0, `ground at ${x}`);
    near(altY(x, TUNING.hand.y), TUNING.hand.y + liftPx(x), 1e-9);
    let prev = -Infinity;
    for (let y = 0; y <= 2000; y += 25) { const a = altY(x, y); assert(a > prev, `monotonic at x ${x} y ${y}`); prev = a; }
  }
});

test('altitude (E1): turnFactor peaks at the turn; the camera zooms out with height as well as distance', () => {
  eq(turnFactor(0, 1000), 1); eq(turnFactor(1000, 1000), 0);
  const high = cameraTarget({ flying: true, returning: false, bx: 400, by: 120 + 2200, maxX: 400, ticksToHand: null });
  eq(high.z, ZOOM_MIN);
  const low = cameraTarget({ flying: true, returning: false, bx: 400, by: 120, maxX: 400, ticksToHand: null });
  assert(low.z > 0.8, `low and near stays close: ${low.z}`);
});
