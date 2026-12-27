// E5: space loot — gold stars and rare comets only in the band above SPACE.altPx of drawn height, from their own hash.
import { test, eq, assert } from './lib/t';
import { chunkContent } from '../src/game/sim/ChunkSpawner';
import { liftPx } from '../src/game/sim/Lift';
import { liftPx as renderLift } from '../src/render/Altitude';
import { SPACE } from '../src/game/data/space';
import { OBJECTS, HAUL_KINDS } from '../src/game/data/objects';

test('space: stars and comets sit at drawn height ≥ SPACE.altPx, from chunk firstChunk on; comets ≤ 1 per cometEvery chunks', () => {
  let stars = 0, comets = 0, chunks = 0;
  for (let seed = 1; seed <= 200; seed++) for (let c = 0; c <= 30; c++) {
    const loot = chunkContent(seed, c, { relicsRetrieved: 5 }).filter((o) => (o.kind === 'star' || o.kind === 'comet') && !o.sky); // E25 star coins hang lower
    if (c >= SPACE.firstChunk) chunks++;
    for (const o of loot) {
      assert(c >= SPACE.firstChunk, `space loot in chunk ${c}`);
      assert(o.y + liftPx(o.x) >= SPACE.altPx + SPACE.marginPx - 1e-6, `drawn height ${(o.y + liftPx(o.x)).toFixed(0)} at ${o.x.toFixed(0)}`);
      if (o.kind === 'star') stars++; else comets++;
    }
    if (c % SPACE.cometEvery === 0) {
      let n = 0;
      for (let k = c; k < c + SPACE.cometEvery; k++) n += chunkContent(seed, k, { relicsRetrieved: 5 }).filter((o) => o.kind === 'comet').length;
      assert(n <= 1, `seed ${seed}: ${n} comets in chunks ${c}–${c + SPACE.cometEvery - 1}`);
    }
  }
  const rate = stars / chunks;
  assert(Math.abs(rate - SPACE.starsPerChunk) < 0.1, `stars per chunk ${rate.toFixed(2)}`);
  assert(comets > 0, 'comets appear');
});

test('space: misty chunks hold none (they are coins); stars and comets are light haul; one lift formula for sim and render', () => {
  for (let seed = 1; seed <= 40; seed++) for (let c = 0; c <= 30; c++) {
    const misty = chunkContent(seed, c, { relicsRetrieved: 0 }).filter((o) => (o.kind === 'star' || o.kind === 'comet') && o.x >= 1000);
    // with no relics, everything past the Orchard is misty
    eq(misty.length, 0, `seed ${seed} chunk ${c}`);
  }
  assert(HAUL_KINDS.includes('star') && HAUL_KINDS.includes('comet'), 'haul kinds');
  assert(OBJECTS.star.mass < OBJECTS.melon.mass && OBJECTS.comet.mass < OBJECTS.melon.mass, 'light');
  for (const x of [0, 300, 1500, 9000]) eq(liftPx(x), renderLift(x), `lift at ${x}`);
});
