import { test, eq } from './lib/t';
import { AudioManager, isMuted, adMuteHooks, type AudioCtxLike, type MuteSource } from '../src/core/AudioManager';
import { CrazyGamesAdapter, type AdapterHost } from '../src/sdk/CrazyGamesAdapter';
import { fakeTimers } from './lib/fakeTimers';

class FakeCtx implements AudioCtxLike {
  state = 'suspended'; resumes = 0;
  resume(): Promise<void> { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  suspend(): Promise<void> { this.state = 'suspended'; return Promise.resolve(); }
}

test('audio: mute truth table — muted if any source {sdk, user, ad} is on; the user toggle can never unmute the SDK', () => {
  const rows: Array<[boolean, boolean, boolean, boolean]> = [];
  for (const sdk of [false, true]) for (const user of [false, true]) for (const ad of [false, true]) rows.push([sdk, user, ad, isMuted({ sdk, user, ad })]);
  eq(rows.map((r) => +r[3]).join(''), '01111111');
  const a = new AudioManager(() => null); const changes: boolean[] = [];
  a.onMuteChange = (m) => changes.push(m);
  a.setSource('sdk', true); a.setSource('user', true); a.setSource('user', false);
  eq([a.muted, changes], [true, [true]], 'user on/off while the SDK mutes: stays muted, no change event');
  a.setSource('sdk', false); eq([a.muted, changes], [false, [true, false]]);
});

test('audio: context only after a gesture; resumes when suspended (iOS touchend); app suspend wins until released', () => {
  let made = 0; const ctx = new FakeCtx();
  const a = new AudioManager<FakeCtx>(() => { made++; return ctx; });
  eq([a.state, made], ['none', 0], 'nothing at boot');
  a.unlock(); eq([a.state, made, ctx.resumes], ['running', 1, 1]);
  void ctx.suspend(); a.unlock(); eq([a.state, made, ctx.resumes], ['running', 1, 2], 'touchend resumes, never a second context');
  a.setSuspended(true); a.unlock(); eq(a.state, 'suspended', 'hidden tab: a stray click does not resume');
  a.setSuspended(false); eq(a.state, 'running');
  const broken = new AudioManager(() => { throw new Error('no audio'); }); broken.unlock(); eq(broken.state, 'none', 'no Web Audio: silent, no crash');
});

test('audio: the ad source mutes only between adStarted and the end of the ad (stub adapter, fake clock)', async () => {
  for (const q of ['adfast=1', 'adfail=1']) {
    const t = fakeTimers();
    const host: AdapterHost = { getSdk: () => undefined, query: new URLSearchParams(`nosdk=1&${q}`), language: 'en', localStorage: null, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout, warn: () => undefined };
    const sdk = new CrazyGamesAdapter(host); await sdk.init();
    const a = new AudioManager(() => null); const timeline: Array<[string, boolean]> = [];
    const log = (s: string): void => { timeline.push([s, a.muted]); };
    const wrapped = adMuteHooks({ setSource: (s: MuteSource, on: boolean) => { a.setSource(s, on); log(`${s}:${on}`); } }, { onStart: () => log('start'), done: (ok) => log(ok ? 'finished' : 'error') });
    sdk.requestAd('rewarded', wrapped); log('requested');
    t.advance(50); log('50ms');
    t.advance(2000); log('end');
    if (q === 'adfast=1') eq(timeline, [['requested', false], ['50ms', false], ['ad:true', true], ['start', true], ['ad:false', false], ['finished', false], ['end', false]]);
    else eq(timeline, [['requested', false], ['50ms', false], ['ad:false', false], ['error', false], ['end', false]], 'adError: never muted');
  }
});
