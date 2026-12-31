import { test, eq, assert } from './lib/t';
import { fakeTimers } from './lib/fakeTimers';
import { defaultSave, sanitize, migrate, parseSave, SAVE_MAX_BYTES } from '../src/core/saveSchema';
import { SaveManager, pickBackend, memoryBackend, type StorageBackend } from '../src/core/SaveManager';
import { SAVE_KEY } from '../src/config';

const D = JSON.stringify(defaultSave());
// ≥ 12 sanitize cases (T02): input text → check
const CASES: Array<[string, string | null, (s: ReturnType<typeof parseSave>) => boolean]> = [
  ['missing', null, (s) => JSON.stringify(s) === D],
  ['empty string', '', (s) => JSON.stringify(s) === D],
  ["'{'", '{', (s) => JSON.stringify(s) === D],
  ["'null'", 'null', (s) => JSON.stringify(s) === D],
  ['array', '[1,2,3]', (s) => JSON.stringify(s) === D],
  ['string', '"hi"', (s) => JSON.stringify(s) === D],
  ['negative coins', '{"v":1,"coins":-50}', (s) => s.coins === 0],
  ['NaN-ish coins', '{"v":1,"coins":"12","bestM":null}', (s) => s.coins === 0 && s.bestM === 0],
  ['fractional coins floored', '{"v":1,"coins":12.9}', (s) => s.coins === 12],
  ['unknown upgrade dropped', '{"v":1,"upgrades":{"arm":3,"laser":5}}', (s) => s.upgrades.arm === 3 && !('laser' in s.upgrades)],
  ['level 99 clamped to max', '{"v":1,"upgrades":{"arm":99,"snag":99,"grip":-3}}', (s) => s.upgrades.arm === 16 && s.upgrades.snag === 10 && s.upgrades.grip === 0],
  ['unknown relic dropped, duplicates removed', '{"v":1,"relics":["kite","dragonEgg","kite","bell"]}', (s) => JSON.stringify(s.relics) === '["kite","bell"]'],
  ['equipped model not owned', '{"v":1,"models":{"owned":["woodie"],"equipped":"featherlight"}}', (s) => s.models.equipped === 'woodie'],
  ['owned list without the default model', '{"v":1,"models":{"owned":["triWing"],"equipped":"triWing"}}', (s) => s.models.owned.includes('woodie') && s.models.equipped === 'triWing'],
  ['missing fields filled', '{"v":1,"coins":40}', (s) => s.coins === 40 && s.settings.catchCam === true && s.upgrades.twist === 0 && Array.isArray(s.orders.active)],
  ['old version (v0 / no v)', '{"coins":77,"relics":["kite"]}', (s) => s.v === 2 && s.coins === 77 && s.relics[0] === 'kite'],
  ['bad day keys and locale', '{"v":1,"daily":{"lastBasketDay":"2026-13-40","loginStreak":3},"settings":{"locale":"fr","muted":"yes"}}', (s) => s.daily.lastBasketDay === null && s.daily.loginStreak === 3 && s.settings.locale === 'auto' && s.settings.muted === false],
  ['tailwind clamped 0..3', '{"v":1,"tailwindThrowsLeft":9}', (s) => s.tailwindThrowsLeft === 3],
  ['in-flight haul / streak never kept', '{"v":1,"coins":5,"haul":[{"kind":"melon"}],"streak":4}', (s) => !('haul' in s) && !('streak' in s) && s.coins === 5],
];

test(`save: sanitize table (${CASES.length} cases)`, () => {
  const bad: string[] = [];
  for (const [name, text, check] of CASES) if (!check(parseSave(text))) bad.push(name);
  eq(bad, [], 'failing cases');
  assert(CASES.length >= 12, 'at least 12 cases');
});

test('save: default ≤ 16 KB, roundtrip equal, sanitize is idempotent', () => {
  const d = defaultSave();
  assert(JSON.stringify(d).length <= SAVE_MAX_BYTES, 'default size');
  eq(parseSave(JSON.stringify(d)), d);
  const full = sanitize({ v: 1, coins: 123, bestM: 456.5, relics: ['kite', 'weathervane'], upgrades: { arm: 4, twist: 3, aerofoil: 2, grip: 1, snag: 1, counterweight: 0 },
    models: { owned: ['woodie', 'triWing'], equipped: 'triWing' }, trails: { owned: ['none', 'petals'], equipped: 'petals' }, tailwindThrowsLeft: 2, throwsTotal: 40, runsTotal: 9,
    hintsSeen: ['holdToWind', 'tapToCatch'], orders: { day: '2026-12-12', active: [{ id: 'pears5OneThrow', progress: 3, done: false, claimed: false }], rerolledToday: true },
    daily: { lastBasketDay: '2026-12-12', loginStreak: 2, lastSeenDay: '2026-12-12' }, settings: { muted: true, locale: 'ko', catchCam: false, assist: true },
    stats: { catches: 30, perfects: 4, misses: 10, bestStreak: 6, bestRunBank: 900, stretchTicks: 800 } });
  eq(parseSave(JSON.stringify(full)), full);
  eq(sanitize(sanitize(full)), full);
  eq(migrate({ v: 2, coins: 1 }), { v: 2, coins: 1 });
  eq(migrate({ v: 1, coins: 1 }), { v: 2, coins: 1 }, 'v1 → v2: the same fields, `growth` comes from sanitize');
});

test('save: an older save has no best single throw: it starts at 0, the rest is kept; junk is 0', () => {
  for (const v of [1, 2]) {
    const old = parseSave(JSON.stringify({ v, coins: 77, bestM: 1728.4, stats: { catches: 30, bestRunBank: 900, bestStreak: 6 } }));
    eq([old.stats.bestThrowCoins, old.stats.bestRunBank, old.stats.catches, old.stats.bestStreak, old.coins, old.bestM], [0, 900, 30, 6, 77, 1728.4], `v${v}`);
  }
  const of = (x: unknown): number => sanitize({ v: 2, stats: { bestThrowCoins: x } }).stats.bestThrowCoins;
  eq([of(1234), of(12.9), of(-5), of('99'), of(Number.NaN), of(null)], [1234, 12, 0, 0, 0, 0]);
});

test('save: backend picks SDK.data on crazygames/local, localStorage on stub, memory when both throw', () => {
  const ok = (): StorageBackend => memoryBackend();
  const throwing: StorageBackend = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => undefined };
  const sdk = ok(), local = ok();
  eq(pickBackend('crazygames', sdk, local).kind, 'sdk');
  assert(pickBackend('local', sdk, local).backend === sdk, 'local env uses SDK.data');
  eq(pickBackend('stub', sdk, local).kind, 'localStorage');
  eq(pickBackend('disabled', sdk, local).kind, 'localStorage');
  eq(pickBackend('crazygames', throwing, local).kind, 'localStorage');
  eq(pickBackend('crazygames', throwing, throwing).kind, 'memory');
  eq(pickBackend('stub', null, throwing).kind, 'memory');
  eq(pickBackend('stub', null, null).kind, 'memory');
  sdk.setItem(SAVE_KEY, '{"v":1,"coins":5}');
  const picked = pickBackend('local', sdk, local);
  eq(new SaveManager(picked.backend, picked.kind, fakeTimers()).load(picked.firstRead).coins, 5, 'probe read is the load');
});

test('save: debounce 300 ms, flush writes now, size guard keeps the last good save', () => {
  const t = fakeTimers();
  const b = memoryBackend();
  const sm = new SaveManager(b, 'memory', t);
  sm.load();
  sm.data.coins = 10; sm.save(); sm.data.coins = 20; sm.save();
  eq(b.getItem(SAVE_KEY), null, 'nothing written before 300 ms');
  t.advance(299); eq(b.getItem(SAVE_KEY), null);
  t.advance(1); eq(JSON.parse(b.getItem(SAVE_KEY) ?? '{}').coins, 20); eq(sm.writes, 1, 'two saves → one write');
  sm.data.coins = 30; sm.save(); assert(sm.flush(), 'flush'); eq(JSON.parse(b.getItem(SAVE_KEY) ?? '{}').coins, 30);
  t.advance(1000); eq(sm.writes, 2, 'flush cancelled the pending debounce');
  const before = b.getItem(SAVE_KEY);
  // force an oversize payload through serialize() to exercise the guard
  const big = sm.serialize.bind(sm); sm.serialize = () => big() + ' '.repeat(SAVE_MAX_BYTES);
  assert(!sm.flush() && sm.lastError === 'tooLarge', 'oversize refused');
  eq(b.getItem(SAVE_KEY), before, 'last good save kept');
});

test('save: load reads before write; a throwing read gives defaults', () => {
  const b = memoryBackend(); b.setItem(SAVE_KEY, '{"v":1,"coins":99}');
  const sm = new SaveManager(b, 'memory', fakeTimers());
  eq(sm.load().coins, 99);
  const bad = new SaveManager({ getItem: () => { throw new Error('x'); }, setItem: () => undefined, removeItem: () => undefined }, 'memory', fakeTimers());
  eq(JSON.stringify(bad.load()), D);
});
