// IMPROVEMENTS E15: fruit in lines and arcs (5–8 of one kind, their own hash after everything else) and a wider base
// snag radius. Pure, inside the chunk and the band, none in the mist or the first metres, older ids untouched.
import { test, eq, assert } from './lib/t';
import { chunkContent, ID_STRIDE, SPAWN_MIN_X_PX } from '../src/game/sim/ChunkSpawner';
import { BIOMES } from '../src/game/data/biomes';
import { TUNING } from '../src/game/data/tuning';
import { UPGRADES } from '../src/game/data/upgrades';
import { OBJECTS } from '../src/game/data/objects';
import { loadout, IDLE, PRESS, HOLD, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver } from '../src/game/sim/Flight';

/** runs of one kind with equal x gaps = the clusters (scattered fruit never sit exactly gapPx apart in a row) */
function clustersOf(seed: number, c: number, relics = 5): Array<{ kind: string; xs: number[]; ys: number[] }> {
  const spec = BIOMES[0]?.spawn.clusters; if (!spec) return [];
  const all = chunkContent(seed, c, { relicsRetrieved: relics }).filter((o) => o.kind !== 'planetGem' && !o.sky); // E17 gems and the E25 sky lane come after the clusters
  const firstCluster = all.findIndex((o, i) => i > 0 && o.kind === all[i - 1]?.kind && Math.abs(o.x - (all[i - 1]?.x ?? 0) - spec.gapPx) < 1e-6 && o.id === (all[i - 1]?.id ?? 0) + 1);
  if (firstCluster < 0) return [];
  const out: Array<{ kind: string; xs: number[]; ys: number[] }> = [];
  for (let i = firstCluster - 1; i < all.length; i++) {
    const o = all[i]; if (!o) continue;
    const last = out[out.length - 1];
    if (last && last.kind === o.kind && Math.abs(o.x - (last.xs[last.xs.length - 1] ?? 0) - spec.gapPx) < 1e-6) { last.xs.push(o.x); last.ys.push(o.y); }
    else out.push({ kind: o.kind, xs: [o.x], ys: [o.y] });
  }
  return out;
}

test('clusters (E15): lines/arcs of 5–8 one kind, inside the chunk and band, ~perChunk a chunk, pure; base fruit ×2+', () => {
  const spec = BIOMES[0]?.spawn.clusters; assert(!!spec, 'clusters on');
  let n = 0, chunks = 0, fruitWith = 0, fruitScatter = 0;
  for (let seed = 1; seed <= 120; seed++) for (let c = 3; c <= 20; c++) {
    const full = chunkContent(seed, c, { relicsRetrieved: 5 });
    eq(JSON.stringify(full), JSON.stringify(chunkContent(seed, c, { relicsRetrieved: 5 })), 'pure');
    const all = full.filter((o) => !o.sky); // E25: the sky lane is not the band
    chunks++;
    const cl = clustersOf(seed, c);
    for (const k of cl) {
      assert(k.xs.length >= (spec?.size[0] ?? 5) && k.xs.length <= (spec?.size[1] ?? 8), `size ${k.xs.length}`);
      assert(['apple', 'pear'].includes(k.kind), k.kind);
      assert((k.xs[0] ?? 0) >= c * TUNING.chunkLengthPx && (k.xs[k.xs.length - 1] ?? 0) <= (c + 1) * TUNING.chunkLengthPx, 'inside its chunk');
      for (const y of k.ys) assert(y >= TUNING.hand.y - 60 - 1e-6, `in band ${y}`);
      n++;
    }
    const fruit = all.filter((o) => o.kind === 'apple' || o.kind === 'pear').length;
    fruitWith += fruit; fruitScatter += fruit - cl.reduce((a, k) => a + k.xs.length, 0);
    assert(all.every((o, i) => i === 0 || o.id > (all[i - 1]?.id ?? -1) || o.id % ID_STRIDE === 999 || (all[i - 1]?.id ?? 0) % ID_STRIDE === 999), 'ids rise (cluster ids come last)');
  }
  const rate = n / chunks;
  assert(rate > (spec?.perChunk ?? 1) * 0.8 && rate < (spec?.perChunk ?? 1) * 1.15, `rate ${rate.toFixed(2)}`);
  assert(fruitWith / fruitScatter >= 2, `fruit ×${(fruitWith / fruitScatter).toFixed(2)}`);
  eq(chunkContent(9, 1, { relicsRetrieved: 0 }).filter((o) => o.x < SPAWN_MIN_X_PX).length, 0, 'none in the first metres');
  for (let seed = 1; seed <= 20; seed++) eq(chunkContent(seed, 2, { relicsRetrieved: 0 }).filter((o) => o.kind === 'apple' || o.kind === 'pear').length, 0, 'a misty biome stays fruitless (no clusters either)');
});

test('clusters (E15): snag Lv 0 is 42 px (3× an apple) and the table keeps rising; a long throw stays ≤ 120 objects', () => {
  const sp = UPGRADES.snag.stats[0], tab = sp && 'table' in sp ? sp.table : [];
  eq(tab[0], 42); assert((tab[0] ?? 0) >= OBJECTS.apple.radiusPx * 3, '3× apple');
  for (let i = 1; i < tab.length; i++) assert((tab[i] ?? 0) > (tab[i - 1] ?? 0), 'monotone');
  let worst = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const st = createThrow(seed, loadout({ levels: { arm: 16, twist: 14, aerofoil: 12, grip: 12, snag: 10, counterweight: 12 }, relics: ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'] }));
    stepThrow(st, PRESS); for (let i = 1; i < 36; i++) stepThrow(st, HOLD); stepThrow(st, RELEASE);
    let k = 0; while (!isOver(st) && k++ < 6000) stepThrow(st, IDLE);
    worst = Math.max(worst, st.maxActiveObjects);
  }
  assert(worst <= 120, `max active ${worst}`);
});
