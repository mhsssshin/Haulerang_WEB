import { test, eq } from './lib/t';
import { AdFlow } from '../src/sdk/AdFlow';
import type { AdHooks, AdErrorCode } from '../src/sdk/CrazyGamesAdapter';

function fakeSdk(script: (h: AdHooks) => void) {
  const s = { adsUnavailable: false, requests: 0, requestAd: (_t: 'midgame' | 'rewarded', h: AdHooks) => { s.requests++; script(h); } };
  return s;
}
function flow(script: (h: AdHooks) => void) {
  const sdk = fakeSdk(script); const ev: string[] = []; const mute: string[] = [];
  const f = new AdFlow(sdk, { setSource: (s, on) => mute.push(`${s}:${on}`) }, { busy: (on) => ev.push(on ? 'busy' : 'free'), toast: (k) => ev.push(`toast:${k}`) });
  return { f, sdk, ev, mute };
}

test('ad flow: busy from request to done; reward only on adFinished; mute only between adStarted and done', () => {
  let hooks: AdHooks | null = null;
  const { f, ev, mute } = flow((h) => { hooks = h; });
  const got: boolean[] = [];
  eq(f.request('rewarded', (ok) => got.push(ok)), true);
  eq([f.state, ev, mute], ['REQUESTED', ['busy'], []], 'requested: spinner on, not muted');
  eq(f.request('rewarded', () => got.push(true)), false, 'a second request while busy does nothing');
  (hooks as AdHooks | null)?.onStart?.(); eq([f.state, mute], ['PLAYING', ['ad:true']]);
  (hooks as AdHooks | null)?.done(true); eq([f.state, ev, mute, got], ['IDLE', ['busy', 'free'], ['ad:true', 'ad:false'], [true]]);
});

test('ad flow: adError grants nothing; notes per code; midgame errors and adCooldown are silent', () => {
  const cases: Array<['midgame' | 'rewarded', AdErrorCode, string[]]> = [
    ['rewarded', 'unfilled', ['busy', 'free', 'toast:ad.failed']], ['rewarded', 'other', ['busy', 'free', 'toast:ad.failed']],
    ['rewarded', 'timeout', ['busy', 'free', 'toast:ad.failed']], ['rewarded', 'adsDisabled', ['busy', 'free', 'toast:ad.off']],
    ['rewarded', 'adblock', ['busy', 'free', 'toast:ad.off']], ['rewarded', 'adCooldown', ['busy', 'free']],
    ['midgame', 'adCooldown', ['busy', 'free']], ['midgame', 'unfilled', ['busy', 'free']], ['midgame', 'adsDisabled', ['busy', 'free']],
  ];
  for (const [type, code, want] of cases) {
    const { f, ev, mute } = flow((h) => h.done(false, code));
    const got: boolean[] = [];
    f.request(type, (ok) => got.push(ok));
    eq([ev, got, mute.includes('ad:true'), f.state], [want, [false], false, 'IDLE'], `${type} ${code}: never muted without adStarted`);
  }
});
