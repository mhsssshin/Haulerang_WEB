// E11: the codex — first finds from caught hauls and retrieved relics, a one-off bonus each, the mystery locked; old
// saves load with their relics already found; junk ids are dropped.
import { test, eq } from './lib/t';
import { discover } from '../src/game/meta/Codex';
import { defaultSave, sanitize, migrate } from '../src/core/saveSchema';
import { CODEX, CODEX_FINDABLE } from '../src/game/data/codex';
import type { ThrowResult, HaulItem } from '../src/game/data/types';

const haul = (...k: HaulItem['kind'][]): HaulItem[] => k.map((kind) => ({ kind, coins: 1, effMass: 0.01, atM: 10, leg: 'out' }));
const res = (caught: boolean, h: HaulItem[]): ThrowResult => ({ seed: 1, endReason: caught ? 'caught' : 'ground', caught, clutch: false, distanceM: 40, perBiomeM: {} as ThrowResult['perBiomeM'], haul: h, perfectThrow: false, stretchTicks: 0, spinAtEnd: 0.5, ticks: 300 });

test('codex: a caught haul finds its kinds once, pays the bonus once; a miss finds nothing; relics once retrieved', () => {
  const s = defaultSave();
  eq(discover(s, res(false, haul('apple'))), { found: [], coins: 0 }, 'a dropped haul is not yours');
  eq(discover(s, res(true, haul('apple', 'apple', 'pear'))), { found: ['apple', 'pear'], coins: 20 });
  eq(s.coins, 20);
  eq(discover(s, res(true, haul('apple', 'melon'))), { found: ['melon'], coins: 15 }, 'apple already found');
  s.relics.push('kite');
  eq(discover(s, res(true, [])), { found: ['kite'], coins: 50 });
  eq(s.codex, ['apple', 'pear', 'melon', 'kite']);
  eq(CODEX_FINDABLE, CODEX.length - 1, 'the mystery is not findable yet');
});

test('codex: save — an old save gets its retrieved relics as found (no bonus), junk and the mystery are dropped', () => {
  const old = sanitize(migrate({ v: 1, coins: 5, relics: ['kite', 'bell'], throwsTotal: 40 }));
  eq(old.codex, ['kite', 'bell']); eq(old.coins, 5);
  const junk = sanitize(migrate({ v: 1, codex: ['apple', 'nope', 'mystery', 'apple', 7], relics: [] }));
  eq(junk.codex, ['apple']);
  eq(sanitize(JSON.parse(JSON.stringify(junk))).codex, ['apple'], 'round trip');
});
