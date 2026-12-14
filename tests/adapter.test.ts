import { test, eq, assert } from './lib/t';
import { fakeTimers, type FakeTimers } from './lib/fakeTimers';
import { CrazyGamesAdapter, AD_GUARD_MS, type AdapterHost, type AdErrorCode } from '../src/sdk/CrazyGamesAdapter';
import type { SdkLike, SdkAdCallbacks } from '../src/sdk/sdkTypes';
import { memoryBackend } from '../src/core/SaveManager';

/** A fake real SDK whose ad behaviour each test scripts. */
function fakeSdk(over: Partial<{ env: string; ad: (cb: SdkAdCallbacks, t: FakeTimers) => unknown; adblock: boolean; locale: string; device: string; initFails: boolean; initHangs: boolean }>, t: FakeTimers) {
  const log: string[] = [];
  const listeners: Array<(s: { muteAudio?: boolean }) => void> = [];
  const sdk: SdkLike = {
    init: () => (over.initHangs ? new Promise<void>(() => undefined) : over.initFails ? Promise.reject(new Error('boom')) : Promise.resolve()),
    environment: over.env ?? 'crazygames',
    game: {
      loadingStart: () => { log.push('loadingStart'); }, loadingStop: () => { log.push('loadingStop'); },
      gameplayStart: () => { log.push('gameplayStart'); }, gameplayStop: () => { log.push('gameplayStop'); },
      happytime: () => { log.push('happytime'); }, settings: { muteAudio: false },
      addSettingsChangeListener: (fn) => { listeners.push(fn); },
      reportGameCompletedPercentage: (p) => { log.push(`pct${p}`); },
      setGameContext: () => { log.push('ctx'); }, clearGameContext: () => { log.push('ctxClear'); },
    },
    ad: { requestAd: (_type, cb) => (over.ad ? over.ad(cb, t) : undefined), hasAdblock: () => over.adblock === true },
    user: { systemInfo: { locale: over.locale ?? 'ko-KR', device: { type: over.device ?? 'mobile' } } },
    data: memoryBackend(),
  };
  return { sdk, log, listeners };
}
function host(sdk: SdkLike | undefined, t: FakeTimers, query = ''): AdapterHost {
  return { getSdk: () => sdk, query: new URLSearchParams(query), language: 'en-US', localStorage: memoryBackend(), setTimeout: t.setTimeout, clearTimeout: t.clearTimeout, warn: () => undefined };
}
async function ready(over: Parameters<typeof fakeSdk>[0] = {}, query = '') {
  const t = fakeTimers();
  const f = fakeSdk(over, t);
  const a = new CrazyGamesAdapter(host(f.sdk, t, query));
  await a.init();
  return { a, t, f };
}
/** run one ad and collect every done() call */
function runAd(a: CrazyGamesAdapter, t: FakeTimers, type: 'midgame' | 'rewarded' = 'rewarded', ms = AD_GUARD_MS + 5000) {
  const r = { dones: [] as Array<[boolean, AdErrorCode | undefined]>, starts: 0 };
  a.requestAd(type, { onStart: () => { r.starts++; }, done: (ok, code) => { r.dones.push([ok, code]); } });
  t.advance(ms);
  return r;
}
/** same, but lets promise callbacks (a rejecting requestAd) run before the virtual clock moves */
async function runAdAsync(a: CrazyGamesAdapter, t: FakeTimers) {
  const r = { dones: [] as Array<[boolean, AdErrorCode | undefined]>, starts: 0 };
  a.requestAd('rewarded', { onStart: () => { r.starts++; }, done: (ok, code) => { r.dones.push([ok, code]); } });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  t.advance(AD_GUARD_MS + 5000);
  return r;
}

test('adapter: env from the real SDK; ?nosdk, missing SDK, failing or hanging init → stub', async () => {
  eq((await ready({ env: 'crazygames' })).a.env, 'crazygames');
  eq((await ready({ env: 'local' })).a.env, 'local');
  eq((await ready({ env: 'disabled' })).a.env, 'disabled');
  eq((await ready({}, 'nosdk=1')).a.env, 'stub');
  eq((await ready({ initFails: true })).a.env, 'stub');
  const t = fakeTimers(); const f = fakeSdk({ initHangs: true }, t);
  const a = new CrazyGamesAdapter(host(f.sdk, t)); const p = a.init(); t.advance(9000); await p;
  eq(a.env, 'stub', '9 s init race');
  const none = new CrazyGamesAdapter(host(undefined, t)); await none.init(); eq(none.env, 'stub');
  eq(none.calls[0], 'init:stub');
});

test('adapter: setPlaying is idempotent; loading calls pass through', async () => {
  const { a, f } = await ready();
  a.loadingStart(); a.loadingStop();
  a.setPlaying(true); a.setPlaying(true); a.setPlaying(false); a.setPlaying(false); a.setPlaying(true);
  eq(f.log, ['loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'gameplayStart']);
});

test('adapter: happytime only for relic1..5, each once; restore marks earlier ones done', async () => {
  const { a, f } = await ready();
  assert(!a.happytime('pb'), 'PB refused'); assert(!a.happytime('perfect'), 'perfect refused');
  assert(a.happytime('relic1')); assert(!a.happytime('relic1'), 'repeat ignored');
  a.restoreHappy(['relic2']); assert(!a.happytime('relic2'), 'restored');
  assert(a.happytime('relic3'));
  eq(f.log.filter((x) => x === 'happytime').length, 2);
  assert(a.calls.includes('happytime:refused:pb') && a.calls.includes('happytime:repeat:relic1'), 'logged');
});

test('adapter: completion 20/40/60/80/100 monotonic, restore re-reports', async () => {
  const { a, f } = await ready();
  a.restoreCompletion(40);
  assert(!a.reportCompletion(20) && !a.reportCompletion(40) && !a.reportCompletion(50));
  assert(a.reportCompletion(60) && a.reportCompletion(100));
  eq(f.log.filter((x) => x.startsWith('pct')), ['pct40', 'pct60', 'pct100']);
});

test('adapter: done() exactly once on every ad path (finished, each error code, throw, reject, timeout, busy)', async () => {
  const paths: Array<[string, Parameters<typeof fakeSdk>[0]['ad'], [boolean, AdErrorCode | undefined], number]> = [
    ['finished', (cb, t) => { t.setTimeout(() => cb.adStarted?.(), 100); t.setTimeout(() => cb.adFinished?.(), 2000); }, [true, undefined], 1],
    ['finished twice + late error', (cb, t) => { t.setTimeout(() => { cb.adStarted?.(); cb.adStarted?.(); cb.adFinished?.(); cb.adFinished?.(); cb.adError?.({ code: 'other' }); }, 100); }, [true, undefined], 1],
    ...(['adsDisabled', 'unfilled', 'adblock', 'adCooldown', 'other'] as const).map((code) => [`adError ${code}`, (cb: SdkAdCallbacks, t: FakeTimers) => { t.setTimeout(() => cb.adError?.({ code }), 50); }, [false, code], 0] as [string, Parameters<typeof fakeSdk>[0]['ad'], [boolean, AdErrorCode | undefined], number]),
    ['unknown error code → other', (cb, t) => { t.setTimeout(() => cb.adError?.({ code: 'weird' }), 50); }, [false, 'other'], 0],
    ['requestAd throws', () => { throw new Error('sdk bug'); }, [false, 'other'], 0],
    ['requestAd rejects', () => Promise.reject({ code: 'unfilled' }), [false, 'unfilled'], 0],
    ['never answers → 60 s timeout', () => undefined, [false, 'timeout'], 0],
    ['answers after the timeout', (cb, t) => { t.setTimeout(() => cb.adFinished?.(), AD_GUARD_MS + 1000); }, [false, 'timeout'], 0],
  ];
  for (const [name, ad, want, starts] of paths) {
    const { a, t } = await ready({ ad });
    const r = await runAdAsync(a, t);
    eq(r.dones.length, 1, `${name}: done count`);
    eq(r.dones[0], want, name);
    eq(r.starts, starts, `${name}: onStart count`);
    assert(!a.busy, `${name}: not busy after`);
  }
  // busy: a second request while one is running ends at once with 'busy'; the first still ends once
  const { a, t } = await ready({ ad: (cb, tt) => { tt.setTimeout(() => cb.adFinished?.(), 1000); } });
  const d1: unknown[] = [], d2: unknown[] = [];
  a.requestAd('midgame', { done: (ok, c) => d1.push([ok, c]) });
  a.requestAd('rewarded', { done: (ok, c) => d2.push([ok, c]) });
  eq(d2, [[false, 'busy']]); t.advance(2000); eq(d1, [[true, undefined]]);
});

test('adapter: adsDisabled / adblock / hasAdblock → adsUnavailable; rewarded then refused without the SDK', async () => {
  let n = 0;
  const { a, t } = await ready({ ad: (cb, tt) => { n++; tt.setTimeout(() => cb.adError?.({ code: 'adsDisabled' }), 10); } });
  runAd(a, t); assert(a.adsUnavailable, 'after adsDisabled');
  const r = runAd(a, t); eq(r.dones, [[false, 'adblock']]); eq(n, 1, 'SDK not asked again for rewarded');
  assert((await ready({ adblock: true })).a.adsUnavailable, 'hasAdblock() true');
  assert(!(await ready({ adblock: false })).a.adsUnavailable);
});

test('adapter: locale, device type and settings come from the SDK', async () => {
  const { a, f } = await ready({ locale: 'ko-KR', device: 'tablet' });
  eq(a.locale, 'ko-KR'); eq(a.deviceType, 'tablet');
  eq((await ready({ device: 'smart-fridge' })).a.deviceType, 'desktop');
  eq((await ready({ locale: '' })).a.locale, 'en-US', 'falls back to the browser language');
  const seen: boolean[] = []; a.onSettingsChange((s) => seen.push(s.muteAudio));
  f.listeners.forEach((fn) => fn({ muteAudio: true })); eq(seen, [true]);
});

test('adapter: stub honours ?adfast, ?adfail, ?adblock, ?adsdisabled, ?muteAudio, ?device', async () => {
  const stub = async (q: string) => { const t = fakeTimers(); const a = new CrazyGamesAdapter(host(undefined, t, 'nosdk=1&' + q)); await a.init(); return { a, t }; };
  { const { a, t } = await stub('adfast=1'); const r = runAd(a, t, 'rewarded', 450); eq(r.dones, [[true, undefined]]); eq(r.starts, 1); }
  { const { a, t } = await stub(''); const r = runAd(a, t, 'rewarded', 1000); eq(r.dones, [], 'normal stub ad still running at 1.0 s'); t.advance(500); eq(r.dones, [[true, undefined]]); }
  { const { a, t } = await stub('adfail=1'); eq(runAd(a, t).dones, [[false, 'unfilled']]); assert(!a.adsUnavailable); }
  { const { a } = await stub('adblock=1'); assert(a.adsUnavailable, 'adblock flag'); }
  { const { a, t } = await stub('adsdisabled=1'); eq(runAd(a, t, 'midgame').dones, [[false, 'adsDisabled']]); assert(a.adsUnavailable); }
  { const { a } = await stub('muteAudio=true&device=mobile'); assert(a.muteAudio); eq(a.deviceType, 'mobile'); }
  { const { a } = await stub(''); assert(!a.muteAudio); eq(a.deviceType, 'desktop'); eq(a.env, 'stub'); }
});

test('adapter: storage() is the SDK Data module on crazygames/local and logs reads/writes', async () => {
  const { a } = await ready({ env: 'local' });
  const s = a.storage(); assert(s !== null);
  s.setItem('k', 'v'); eq(s.getItem('k'), 'v');
  assert(a.calls.includes('data.setItem') && a.calls.includes('data.getItem'));
});
