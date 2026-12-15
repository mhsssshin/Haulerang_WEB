import { test, eq, assert } from './lib/t';
import { Fx, MAX_PARTICLES } from '../src/render/Fx';

test('fx: the particle pool never exceeds 300, even under a flood; particles expire', () => {
  const fx = new Fx();
  let peak = 0;
  for (let f = 0; f < 120; f++) {
    fx.snagPop(f * 10, 100, '#fff'); fx.coinStream(100, 100, 1800, 60, 40); fx.scatter(0, 100, 40); fx.hazardPuff(0, 0); fx.ring(0, 0, '#ffd23f');
    fx.update(1 / 60); peak = Math.max(peak, fx.live);
  }
  eq(MAX_PARTICLES, 300); assert(peak <= 300, `peak ${peak}`); eq(peak, 300, 'the flood fills the pool');
  for (let f = 0; f < 180; f++) fx.update(1 / 60);
  eq(fx.live, 0, 'all expired after 3 s');
});
