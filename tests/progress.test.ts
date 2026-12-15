import { test, eq, assert, near } from './lib/t';
import { loadout, IDLE, HOLD, PRESS, RELEASE } from './lib/loadout';
import { createThrow, stepThrow, isOver, throwResult, perBiomeMetres } from '../src/game/sim/Flight';
import { chunkContent } from '../src/game/sim/ChunkSpawner';
import { windAxAt, updraftColumnX, stepBiomeWind } from '../src/game/sim/Wind';
import { glideEnv } from '../src/game/sim/GlideLine';
import { resolveStats } from '../src/game/sim/stats';
import { applyThrowProgress, completionOf } from '../src/game/meta/Progress';
import { distanceCoins } from '../src/game/meta/Economy';
import { WIND_OF_DAY, WIND_ORDER, windOfDayFor } from '../src/game/data/windOfDay';
import { BIOMES, RELIC_ORDER } from '../src/game/data/biomes';
import { HAUL_KINDS } from '../src/game/data/objects';
import { defaultSave } from '../src/core/saveSchema';
import type { ThrowResult, Loadout } from '../src/game/data/types';
import type { SimEvent } from '../src/game/sim/types';

function result(over: Partial<ThrowResult>): ThrowResult {
  return { seed: 1, endReason: 'caught', caught: true, clutch: false, distanceM: 100, perBiomeM: perBiomeMetres(1000), haul: [], perfectThrow: false, stretchTicks: 0, spinAtEnd: 0.8, ticks: 300, quality: 'good', ...over };
}
function runThrow(l: Loadout, seed = 1): { ev: SimEvent[]; r: ThrowResult } {
  const st = createThrow(seed, l); const ev: SimEvent[] = [];
  ev.push(...stepThrow(st, PRESS)); for (let i = 1; i < 36; i++) ev.push(...stepThrow(st, HOLD)); ev.push(...stepThrow(st, RELEASE));
  while (!isOver(st)) ev.push(...stepThrow(st, IDLE));
  return { ev, r: throwResult(st) };
}

test('data: biomes contiguous, relics inside their biome in order with completion 20..100, model unlocks on relics 2 and 4', () => {
  for (let i = 1; i < BIOMES.length; i++) eq(BIOMES[i]?.startM, BIOMES[i - 1]?.endM, `biome ${i + 1} starts where ${i} ends`);
  eq(RELIC_ORDER.map((r) => r.completionPct), [20, 40, 60, 80, 100]);
  for (const b of BIOMES) if (b.relic) assert(b.relic.atM >= b.startM && b.relic.atM < (b.endM ?? Infinity), `${b.relic.id} inside biome ${b.id}`);
  eq(RELIC_ORDER.map((r) => r.unlocksModel ?? '-'), ['-', 'triWing', '-', 'featherlight', '-']);
  eq(new Set(RELIC_ORDER.map((r) => r.id)).size, 5);
});

test('relic: the next relic stands at its distance and is snagged by passing it; carried relic in ThrowResult', () => {
  const { ev, r } = runThrow(loadout({ levels: { arm: 3, twist: 3 } }));
  assert(r.distanceM > 95, `reached ${r.distanceM.toFixed(0)} m`);
  eq(ev.filter((e) => e.type === 'relicSnag').map((e) => e.type === 'relicSnag' && e.id), ['kite']);
  eq(r.relic, 'kite'); assert(r.haul.some((h) => h.kind === 'relic'), 'relic rides in the haul stack');
  // only the next relic exists: with kite retrieved, chunk 0 has no relic and chunk 2 (290 m) has the weathervane
  eq(chunkContent(1, 0, { relicsRetrieved: 1 }).some((o) => o.kind === 'relic'), false);
  eq(chunkContent(1, 2, { relicsRetrieved: 1 }).filter((o) => o.kind === 'relic').map((o) => o.x), [2900]);
  eq(chunkContent(1, 2, { relicsRetrieved: 0 }).some((o) => o.kind === 'relic'), false, 'relic 2 absent before relic 1');
});

test('relic: carrying it and missing unlocks nothing; catching unlocks exactly once; models on relics 2 and 4', () => {
  const save = defaultSave();
  const miss = applyThrowProgress(save, result({ caught: false, endReason: 'ground', relic: 'kite' }));
  eq([miss.relic, save.relics.length, save.bestM], [null, 0, 0], 'miss: nothing, no PB either');
  const hit = applyThrowProgress(save, result({ relic: 'kite' }));
  eq([hit.relic, hit.relicIndex, hit.completionPct, hit.pb], ['kite', 1, 20, true]);
  const again = applyThrowProgress(save, result({ relic: 'kite' }));
  eq([again.relic, save.relics], [null, ['kite']], 'never twice');
  eq(applyThrowProgress(save, result({ relic: 'bell' })).relic, null, 'out of order ignored');
  const pcts: Array<number | null> = [20];
  for (const id of ['weathervane', 'bell', 'sunCompass', 'starLantern'] as const) {
    const p = applyThrowProgress(save, result({ relic: id, distanceM: 10 }));
    pcts.push(p.completionPct);
    if (id === 'weathervane') eq(p.models, ['triWing']);
    if (id === 'sunCompass') eq(p.models, ['featherlight']);
  }
  eq(pcts, [20, 40, 60, 80, 100], 'completion in order, once each');
  eq(completionOf(save), 100);
  eq(save.models.owned, ['woodie', 'triWing', 'featherlight']);
});

test('misty zone: before relic b, biome b+1 pays distance × 0.25 and spawns no coins; after retrieval it is normal', () => {
  const per = perBiomeMetres(2000); // 100 m of Orchard, 100 m of Meadows
  // coinMul per biome (BALANCE §4.3, T17 retune): Orchard 0.65, Meadows 4.2, Cliffs 4.2, Canyon 8.5
  near(distanceCoins(per, 0), 100 * 0.4 * 0.65 + 100 * 0.4 * 4.2 * 0.25, 1e-9, 'relic 1 missing → Meadows misty');
  near(distanceCoins(per, 1), 100 * 0.4 * 0.65 + 100 * 0.4 * 4.2, 1e-9, 'after the kite');
  // 1,000 m with 2 relics: Orchard 100, Meadows 200, Cliffs 400 normal; Canyon 300 m misty until the bell
  near(distanceCoins(perBiomeMetres(10000), 2), 26 + 200 * 0.4 * 4.2 + 400 * 0.4 * 4.2 + 300 * 0.4 * 8.5 * 0.25, 1e-9, 'Canyon misty until the bell');
  let misty = 0, clear = 0;
  for (let seed = 1; seed <= 30; seed++) for (const c of [1, 2]) {
    misty += chunkContent(seed, c, { relicsRetrieved: 0 }).filter((o) => HAUL_KINDS.includes(o.kind)).length;
    clear += chunkContent(seed, c, { relicsRetrieved: 1 }).filter((o) => HAUL_KINDS.includes(o.kind)).length;
  }
  eq(misty, 0); assert(clear > 100, `coins after retrieval: ${clear}`);
});

test('biome wind: sea bands ±40 px/s² only in the Cliffs; updraft columns in the Canyon; sag × 0.85 Canyon, × 0.6 Cloud Isles', () => {
  const seen = new Set<number>();
  for (let x = 3000; x < 7000; x += 250) { const a = windAxAt(5, x); seen.add(a); }
  eq([...seen].sort(), [-40, 40]);
  for (const x of [0, 1500, 2999, 7000, 12000, 20000]) eq(windAxAt(5, x), 0, `no sea wind at ${x}`);
  eq(windAxAt(5, 3100), windAxAt(5, 3400), 'same 50 m band'); 
  eq(updraftColumnX(5, 3), null); const cx = updraftColumnX(5, 8);
  assert(cx !== null && cx >= 8000 && cx < 9000, 'one column per Canyon chunk');
  const st = createThrow(5, loadout()); st.x = cx ?? 0; stepBiomeWind(st); eq(st.updraftTicks, 90);
  st.x = 15000; eq(glideEnv(st).sagMul, 0.6); st.x = 10000; eq(glideEnv(st).sagMul, 0.85); st.x = 5000; eq(glideEnv(st).sagMul, 1);
  const empty = createThrow(5, loadout(), { world: false }); empty.x = 3100; stepBiomeWind(empty); eq(empty.windAx, 0, 'empty world: no wind');
});

test('wind of the day: pure function of the UTC day key (golden 10 dates); changes only its documented values', () => {
  const golden: Array<[string, string]> = [['2026-12-12', 'calm'], ['2026-12-13', 'tailwind'], ['2026-12-14', 'updraft'], ['2026-12-15', 'gusty'], ['2026-12-31', 'dew'], ['2027-01-01', 'dew'], ['2027-02-28', 'gusty'], ['2027-03-01', 'calm'], ['2028-02-29', 'tailwind'], ['2030-07-04', 'gusty']];
  for (const [d, w] of golden) { eq(windOfDayFor(d), w, d); eq(windOfDayFor(d), windOfDayFor(d)); }
  eq(WIND_ORDER, ['calm', 'tailwind', 'gusty', 'updraft', 'dew']);
  eq(Object.fromEntries(WIND_ORDER.map((w) => [w, WIND_OF_DAY[w].mods])), {
    calm: {}, tailwind: { v0Mul: 1.08 }, gusty: { gustMul: 2, coinMul: 1.15 }, updraft: { sagMul: 0.8 }, dew: { fruitValueMul: 1.2 },
  }, 'documented values (PRD §10)');
  for (const w of WIND_ORDER) {
    const s = resolveStats(loadout({ windOfDay: w })), calm = resolveStats(loadout());
    eq({ ...s, v0Mul: 0 }, { ...calm, v0Mul: 0 }, `${w}: only v0Mul may differ in stats`);
    near(s.v0Mul, w === 'tailwind' ? 1.08 : 1, 1e-12);
    const st = createThrow(1, loadout({ windOfDay: w })); st.x = 500;
    near(glideEnv(st).sagMul, w === 'updraft' ? 0.8 : 1, 1e-12, `${w} sag`);
  }
});
