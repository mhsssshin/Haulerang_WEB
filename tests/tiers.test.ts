// IMPROVEMENTS E17 (tiers.test): nine altitude tiers in the owner's order, measured at the drawn height (render/Altitude altY);
// the sim records the highest one a throw reaches (an event per new tier), the save keeps the best (pre-E17 saves load
// 0), planet gems hang Moon-to-Jupiter high from their own hash after everything else.
import { test, eq, assert } from './lib/t';
import { TIERS, tierAt, PLANET_GEMS, BLACK_HOLE_ALT_PX } from '../src/game/data/altitude';
import { SPACE } from '../src/game/data/space';
import { drawnAlt, liftPx } from '../src/game/sim/Lift';
import { TUNING } from '../src/game/data/tuning';
import { chunkContent } from '../src/game/sim/ChunkSpawner';
import { sanitize } from '../src/core/saveSchema';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver, throwResult } from '../src/game/sim/Flight';
import type { SimEvent } from '../src/game/sim/types';

test('altitude (E17): 9 tiers in the owner order, rising; tierAt at the edges; space = the satellite tier; the black hole beyond the galaxy', () => {
  eq(TIERS.map((t) => t.id).join(','), 'ground,clouds,strato,satellite,moon,mars,jupiter,sun,galaxy');
  for (let i = 1; i < TIERS.length; i++) assert((TIERS[i]?.altPx ?? 0) > (TIERS[i - 1]?.altPx ?? 0), 'rising');
  for (let i = 0; i < TIERS.length; i++) { const a = TIERS[i]?.altPx ?? 0; eq(tierAt(a), i, `at ${a}`); if (i > 0) eq(tierAt(a - 1), i - 1, `below ${a}`); }
  eq(TIERS[3]?.altPx, SPACE.altPx, 'E5 space starts at the satellite tier');
  assert(BLACK_HOLE_ALT_PX > (TIERS[8]?.altPx ?? 0), 'E6 teaser beyond the galaxy start');
  eq(drawnAlt(500, TUNING.hand.y, TUNING.hand.y), TUNING.hand.y + liftPx(500), 'full lift from the hand up');
  eq(drawnAlt(500, 0, TUNING.hand.y), 0, 'none at the ground');
});

function fly(seed: number, levels: Record<string, number>, hold = 36): { ev: SimEvent[]; st: ReturnType<typeof createThrow> } {
  const st = createThrow(seed, loadout({ levels, relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'] }));
  const ev: SimEvent[] = [];
  ev.push(...stepThrow(st, PRESS)); for (let i = 1; i < hold; i++) ev.push(...stepThrow(st, HOLD)); ev.push(...stepThrow(st, RELEASE));
  let k = 0; while (!isOver(st) && k++ < 8000) ev.push(...stepThrow(st, IDLE));
  return { ev, st };
}

test('altitude (E17): one tier event per new tier, rising by one, matching maxAltPx; the result carries the tier; deterministic', () => {
  let best = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const a = fly(seed, { arm: 16, twist: 14, aerofoil: 12, grip: 12, snag: 6, counterweight: 12 }), b = fly(seed, { arm: 16, twist: 14, aerofoil: 12, grip: 12, snag: 6, counterweight: 12 });
    const tiers = a.ev.filter((e): e is Extract<SimEvent, { type: 'tier' }> => e.type === 'tier').map((e) => e.tier);
    tiers.forEach((t, i) => eq(t, i + 1, 'one step at a time'));
    eq(a.st.tier, tiers.length, 'state tier = events');
    eq(a.st.tier, tierAt(a.st.maxAltPx), 'tier of the peak');
    eq(throwResult(a.st).tier, a.st.tier, 'result');
    eq(a.st.maxAltPx, b.st.maxAltPx, 'deterministic');
    best = Math.max(best, a.st.tier);
  }
  assert(best >= 3, `a strong arm reaches space (tier ${best})`);
  const weak = fly(3, { arm: 0, twist: 0, aerofoil: 0, grip: 0, snag: 0, counterweight: 0 }, 12);
  assert(weak.st.tier <= 2, `a weak tap stays low (tier ${weak.st.tier})`);
});

test('altitude (E17): the save keeps bestTier (missing → 0, clamped 0..8)', () => {
  eq(sanitize({ v: 1 }).bestTier, 0, 'pre-E17');
  eq(sanitize({ v: 1, bestTier: 4 }).bestTier, 4);
  eq(sanitize({ v: 1, bestTier: 99 }).bestTier, 8);
  eq(sanitize({ v: 1, bestTier: 'x' }).bestTier, 0);
});

test('altitude (E17): planet gems Moon-to-Jupiter high, from chunk 3, ~perChunk, pure, ids after the rest', () => {
  let n = 0, chunks = 0;
  for (let seed = 1; seed <= 150; seed++) for (let c = 0; c <= 14; c++) {
    const all = chunkContent(seed, c, { relicsRetrieved: 5 }).filter((o) => !o.sky); // E25: appended after the gems
    const gems = all.filter((o) => o.kind === 'planetGem');
    if (c < PLANET_GEMS.firstChunk) { eq(gems.length, 0, 'none early'); continue; }
    chunks++; n += gems.length;
    for (const g of gems) {
      const alt = drawnAlt(g.x, g.y, TUNING.hand.y);
      assert(alt >= PLANET_GEMS.minAltPx - 1e-6 && alt <= PLANET_GEMS.maxAltPx + 1e-6, `band ${alt}`);
      assert(g.id === Math.max(...all.map((o) => o.id)) || gems.some((h) => h.id > g.id), 'ids last');
    }
  }
  const rate = n / chunks;
  assert(rate > PLANET_GEMS.perChunk * 0.75 && rate < PLANET_GEMS.perChunk * 1.25, `rate ${rate.toFixed(2)}`);
});
