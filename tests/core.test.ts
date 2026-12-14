import { test, eq, assert } from './lib/t';
import { mulberry32, hash32 } from '../src/core/rng';
import { dayKey, parseDayKey, resolveDayKey } from '../src/core/dayKey';

test('rng: mulberry32 is reproducible, in [0,1), and seeds differ', () => {
  const a = mulberry32(7), b = mulberry32(7), c = mulberry32(8);
  const sa = Array.from({ length: 1000 }, a), sb = Array.from({ length: 1000 }, b), sc = Array.from({ length: 5 }, c);
  eq(sa, sb);
  assert(sa.every((v) => v >= 0 && v < 1), 'range');
  assert(sc[0] !== sa[0], 'different seed, different stream');
  const mean = sa.reduce((x, y) => x + y, 0) / sa.length;
  assert(Math.abs(mean - 0.5) < 0.05, `mean ${mean}`);
  eq(mulberry32(1)().toFixed(10), '0.6270739406', 'golden first value of seed 1 (reference mulberry32)');
});

test('rng: hash32 is stable, order- and boundary-sensitive', () => {
  eq(hash32(1, 2), hash32(1, 2));
  assert(hash32(1, 2) !== hash32(2, 1), 'order');
  assert(hash32('ab', 'c') !== hash32('a', 'bc'), 'separator');
  assert(Number.isInteger(hash32('2026-12-12')) && hash32('2026-12-12') >= 0, 'uint32');
  const buckets = new Array(8).fill(0);
  for (let i = 0; i < 8000; i++) buckets[hash32(42, i) % 8]++;
  assert(buckets.every((n) => n > 850 && n < 1150), `spread ${buckets}`);
});

test('dayKey: UTC boundaries (23:59:59.999 / 00:00), leap years, epoch', () => {
  const at = (iso: string): number => Date.parse(iso); // test-side only: the module itself uses no Date
  eq(dayKey(at('2026-12-12T23:59:59.999Z')), '2026-12-12');
  eq(dayKey(at('2026-12-13T00:00:00.000Z')), '2026-12-13');
  eq(dayKey(at('2028-02-29T12:00:00Z')), '2028-02-29');
  eq(dayKey(at('2100-03-01T00:00:00Z')), '2100-03-01');
  eq(dayKey(0), '1970-01-01');
  eq(dayKey(-1), '1969-12-31');
  for (let d = 0; d < 3000; d += 37) { const ms = Date.UTC(2024, 0, 1) + d * 86400000 + 43200000; eq(dayKey(ms), new Date(ms).toISOString().slice(0, 10)); }
});

test('dayKey: same answer in any local time zone (no local-time API used)', () => {
  // the same UTC instant is 2026-12-13 in Kiritimati (UTC+14) and 2026-12-12 in Honolulu (UTC-10): the key is UTC
  const ms = Date.parse('2026-12-12T20:00:00Z');
  eq(dayKey(ms), '2026-12-12');
  const src = dayKey.toString() + parseDayKey.toString();
  assert(!/getDate|getMonth|getFullYear|getHours|toLocale|new Date|Date\./.test(src), 'module uses no Date/local-time API');
});

test('dayKey: ?day= override only when allowed and valid', () => {
  const now = Date.parse('2026-12-15T10:00:00Z');
  eq(resolveDayKey(now, '2026-12-12', true), '2026-12-12');
  eq(resolveDayKey(now, '2026-12-12', false), '2026-12-15');
  eq(resolveDayKey(now, '2026-02-30', true), '2026-12-15');
  eq(resolveDayKey(now, 'yesterday', true), '2026-12-15');
  eq(parseDayKey('2024-02-29'), '2024-02-29');
  eq(parseDayKey('2023-02-29'), null);
});
