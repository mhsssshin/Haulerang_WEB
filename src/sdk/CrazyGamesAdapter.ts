// The only module that touches window.CrazyGames (AGENTS §3, contract in ARCHITECTURE §6). Every call is guarded so
// a misbehaving SDK can never break the game, and every call is logged (`calls`) for tests and QA.
import type { SdkLike, SdkStorage, SdkAdError } from './sdkTypes';
import { createSdkStub } from './SdkStub';

export type AdType = 'midgame' | 'rewarded';
export type AdErrorCode = 'adsDisabled' | 'unfilled' | 'adblock' | 'adCooldown' | 'other' | 'timeout' | 'busy';
export type SdkEnv = 'crazygames' | 'local' | 'disabled' | 'stub';
export type HappyReason = 'relic1' | 'relic2' | 'relic3' | 'relic4' | 'relic5';
export type DeviceType = 'desktop' | 'tablet' | 'mobile';
export interface AdHooks { onStart?(): void; done(ok: boolean, code?: AdErrorCode): void }

export const INIT_TIMEOUT_MS = 9000;
export const AD_GUARD_MS = 60_000;
export const ADBLOCK_CHECK_MS = 3000;
const HAPPY: readonly HappyReason[] = ['relic1', 'relic2', 'relic3', 'relic4', 'relic5'];
const COMPLETION = [20, 40, 60, 80, 100] as const;
const AD_CODES: readonly AdErrorCode[] = ['adsDisabled', 'unfilled', 'adblock', 'adCooldown', 'other'];

/** Everything the adapter needs from the page, injectable for unit tests. */
export interface AdapterHost {
  getSdk(): SdkLike | undefined;
  /** settles when the async SDK <script> has loaded or failed (absent in unit tests) */
  sdkScript?(): Promise<void>;
  query: URLSearchParams;
  language: string;
  localStorage: SdkStorage | null;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
  warn(...a: unknown[]): void;
}

export function browserHost(): AdapterHost {
  let ls: SdkStorage | null = null;
  try { ls = window.localStorage; } catch { ls = null; }
  return {
    getSdk: () => (window as unknown as { CrazyGames?: { SDK?: SdkLike } }).CrazyGames?.SDK,
    // the tag is async, so a slow SDK never holds back the boot screen; init() waits for it here
    sdkScript: () => new Promise((done) => {
      const el = document.getElementById('cgsdk');
      if (!el || el.dataset['s'] !== undefined) { done(); return; }
      el.addEventListener('load', () => done()); el.addEventListener('error', () => done());
    }),
    query: new URLSearchParams(window.location.search),
    language: navigator.language || 'en',
    localStorage: ls,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (h) => window.clearTimeout(h as number),
    warn: (...a) => console.warn('[sdk]', ...a),
  };
}

export class CrazyGamesAdapter {
  readonly calls: string[] = [];
  /** ms since navigation at the first gameplayStart (AGENTS §5 budget ≤ 3 s; e2e E25) */
  firstStartMs: number | null = null;
  private sdk: SdkLike;
  private envValue: SdkEnv = 'stub';
  private playing: boolean | null = null;
  private happyDone = new Set<HappyReason>();
  private completion = 0;
  private adBusy = false;
  private unavailable = false;
  private initDone = false;
  private pendingLoadingStart = false;

  constructor(private readonly host: AdapterHost) {
    this.sdk = createSdkStub(host);
  }

  get env(): SdkEnv { return this.envValue; }
  get adsUnavailable(): boolean { return this.unavailable; }
  get busy(): boolean { return this.adBusy; }

  private log(s: string): void { this.calls.push(s); }
  private guard(what: string, fn: () => void): void {
    try { fn(); } catch (e) { this.host.warn(`${what} threw`, e); }
  }
  private race<T>(p: Promise<T> | T, ms: number): Promise<T> {
    return new Promise<T>((ok, fail) => {
      const t = this.host.setTimeout(() => fail(new Error('timeout')), ms);
      Promise.resolve(p).then((v) => { this.host.clearTimeout(t); ok(v); }, (e: unknown) => { this.host.clearTimeout(t); fail(e); });
    });
  }

  /** Real SDK unless ?nosdk=1 or it is missing / fails / times out (9 s) → stub. Never rejects. */
  async init(): Promise<void> {
    const off = this.host.query.get('nosdk') === '1';
    if (!off && this.host.sdkScript) await this.race(this.host.sdkScript(), INIT_TIMEOUT_MS).catch(() => this.host.warn('SDK script timed out'));
    const real = off ? undefined : this.host.getSdk();
    if (real) {
      try {
        await this.race(real.init(), INIT_TIMEOUT_MS);
        const env = real.environment;
        if (env === 'crazygames' || env === 'local') { this.sdk = real; this.envValue = env; }
        else this.envValue = 'disabled'; // outside CrazyGames: keep the stub for ads and storage
      } catch (e) {
        this.host.warn('SDK init failed, using the stub', e);
        this.envValue = 'stub';
      }
    }
    this.log(`init:${this.envValue}`);
    this.initDone = true;
    // loadingStart is logged when the boot starts, but the SDK only accepts calls after init
    if (this.pendingLoadingStart) this.guard('loadingStart', () => this.sdk.game.loadingStart());
    try {
      const has = this.sdk.ad.hasAdblock ? await this.race(this.sdk.ad.hasAdblock(), ADBLOCK_CHECK_MS) : false;
      if (has === true) { this.unavailable = true; this.log('adblock:detected'); }
    } catch { /* unknown → assume ads may work; requestAd reports the truth */ }
  }

  loadingStart(): void {
    this.log('loadingStart');
    if (!this.initDone) { this.pendingLoadingStart = true; return; }
    this.guard('loadingStart', () => this.sdk.game.loadingStart());
  }
  loadingStop(): void { this.log('loadingStop'); this.guard('loadingStop', () => this.sdk.game.loadingStop()); }

  /** Idempotent: only a change sends gameplayStart / gameplayStop. */
  setPlaying(on: boolean): void {
    if (this.playing === on) return;
    this.playing = on;
    this.log(on ? 'gameplayStart' : 'gameplayStop');
    if (on && this.firstStartMs === null && typeof performance !== 'undefined') this.firstStartMs = performance.now();
    this.guard('gameplay', () => (on ? this.sdk.game.gameplayStart() : this.sdk.game.gameplayStop()));
  }
  get isPlaying(): boolean { return this.playing === true; }

  /** Only first relic retrievals (AGENTS §6); other reasons are refused, repeats ignored. */
  happytime(reason: string): boolean {
    if (!(HAPPY as readonly string[]).includes(reason)) { this.log(`happytime:refused:${reason}`); return false; }
    const r = reason as HappyReason;
    if (this.happyDone.has(r)) { this.log(`happytime:repeat:${r}`); return false; }
    this.happyDone.add(r);
    this.log(`happytime:${r}`);
    this.guard('happytime', () => this.sdk.game.happytime());
    return true;
  }
  /** Reasons already celebrated in this save (relics retrieved before this session). */
  restoreHappy(done: readonly HappyReason[]): void { for (const r of done) this.happyDone.add(r); }

  /** 20/40/60/80/100, never decreasing. */
  reportCompletion(pct: number): boolean {
    if (!(COMPLETION as readonly number[]).includes(pct) || pct <= this.completion) { this.log(`completion:ignored:${pct}`); return false; }
    this.completion = pct;
    this.log(`completion:${pct}`);
    this.guard('completion', () => this.sdk.game.reportGameCompletedPercentage?.(pct));
    return true;
  }
  /** Re-report the saved value once on load (AGENTS §6). */
  restoreCompletion(pct: number): void {
    if (!(COMPLETION as readonly number[]).includes(pct)) return;
    this.completion = pct;
    this.log(`completion:${pct}`);
    this.guard('completion', () => this.sdk.game.reportGameCompletedPercentage?.(pct));
  }

  setContext(ctx: Record<string, string | number>): void { this.log('context:set'); this.guard('setGameContext', () => this.sdk.game.setGameContext?.(ctx)); }
  clearContext(): void { this.log('context:clear'); this.guard('clearGameContext', () => this.sdk.game.clearGameContext?.()); }

  /** SDK offline mode (valid after init); the leaderboard makes no request while it is on */
  get offline(): boolean {
    try { return this.sdk.game.isOfflineMode === true; } catch { return false; }
  }
  get muteAudio(): boolean {
    try { return this.sdk.game.settings?.muteAudio === true; } catch { return false; }
  }
  onSettingsChange(fn: (s: { muteAudio: boolean }) => void): void {
    this.guard('addSettingsChangeListener', () => this.sdk.game.addSettingsChangeListener?.((s) => { this.log(`settings:muteAudio=${s.muteAudio === true}`); fn({ muteAudio: s.muteAudio === true }); }));
  }
  get locale(): string {
    let l: string | undefined;
    try { l = this.sdk.user?.systemInfo?.locale; } catch { l = undefined; }
    return l || this.host.language || 'en';
  }
  /** From systemInfo.device.type — never touch detection (AGENTS §6). */
  get deviceType(): DeviceType {
    let t: string | undefined;
    try { t = this.sdk.user?.systemInfo?.device?.type; } catch { t = undefined; }
    return t === 'mobile' || t === 'tablet' ? t : 'desktop';
  }

  /**
   * One ad. `done` fires exactly once on every path: adFinished (ok), adError (code), a throwing SDK ('other'),
   * the 60 s guard ('timeout'), another ad in progress ('busy'), ads known to be unavailable.
   */
  requestAd(type: AdType, hooks: AdHooks): void {
    this.log(`requestAd:${type}`);
    if (this.adBusy) { this.log('ad:busy'); hooks.done(false, 'busy'); return; }
    if (this.unavailable && type === 'rewarded') { this.log('ad:unavailable'); hooks.done(false, 'adblock'); return; }
    this.adBusy = true;
    let finished = false, started = false;
    const finish = (ok: boolean, code?: AdErrorCode): void => {
      if (finished) { this.log('ad:lateCallbackIgnored'); return; }
      finished = true;
      this.host.clearTimeout(guardTimer);
      this.adBusy = false;
      if (!ok && (code === 'adsDisabled' || code === 'adblock')) this.unavailable = true;
      try { hooks.done(ok, code); } catch (e) { this.host.warn('ad done() threw', e); }
    };
    const guardTimer = this.host.setTimeout(() => { this.log('adTimeout'); finish(false, 'timeout'); }, AD_GUARD_MS);
    const onError = (e: SdkAdError | unknown): void => {
      const raw = typeof e === 'object' && e !== null && 'code' in e ? String((e as SdkAdError).code) : 'other';
      const code = (AD_CODES as readonly string[]).includes(raw) ? (raw as AdErrorCode) : 'other';
      this.log(`adError:${code}`);
      finish(false, code);
    };
    try {
      const r = this.sdk.ad.requestAd(type, {
        adStarted: () => {
          if (finished || started) return;
          started = true; this.log('adStarted');
          try { hooks.onStart?.(); } catch (e) { this.host.warn('ad onStart threw', e); }
        },
        adFinished: () => { if (!finished) this.log('adFinished'); finish(true); },
        adError: onError,
      });
      if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).then(undefined, onError);
    } catch (e) { this.host.warn('requestAd threw', e); onError({ code: 'other' }); }
  }

  /** The Data module on crazygames/local, the stub's localStorage otherwise (null = none); reads/writes are logged. */
  storage(): SdkStorage | null {
    const s = this.sdk.data;
    if (!s) return null;
    return {
      getItem: (k) => { this.log('data.getItem'); return s.getItem(k); },
      setItem: (k, v) => { this.log('data.setItem'); s.setItem(k, v); },
      removeItem: (k) => { this.log('data.removeItem'); s.removeItem(k); },
    };
  }
}
