// Ad flow (ARCHITECTURE §3.3): IDLE → REQUESTED (spinner, input blocked, sim frozen, gameplayStop) → PLAYING on
// adStarted (mute source 'ad') → DONE: reward only on adFinished; adError grants nothing — adsDisabled/adblock make
// rewarded unavailable for the session (buttons disabled + note, no popup), unfilled/other/timeout show a toast,
// adCooldown and any midgame error continue silently. The adapter's 60 s guard guarantees DONE.
import { adMuteHooks, type MuteSource } from '../core/AudioManager';
import type { CrazyGamesAdapter, AdType, AdErrorCode } from './CrazyGamesAdapter';
import type { LocaleKey } from '../game/data/locales';

export type AdFlowState = 'IDLE' | 'REQUESTED' | 'PLAYING';
export interface AdFlowHooks {
  /** spinner + input block + frozen sim while true */
  busy(on: boolean): void;
  toast(key: LocaleKey): void;
}

export class AdFlow {
  state: AdFlowState = 'IDLE';
  /** for tests/QA: every finished ad as [type, ok, code] */
  readonly log: Array<[AdType, boolean, AdErrorCode | null]> = [];
  constructor(private readonly sdk: Pick<CrazyGamesAdapter, 'requestAd' | 'adsUnavailable'>, private readonly audio: { setSource(s: MuteSource, on: boolean): void }, private readonly hooks: AdFlowHooks) {}

  get unavailable(): boolean { return this.sdk.adsUnavailable; }
  get busy(): boolean { return this.state !== 'IDLE'; }

  /** false when another ad is running (nothing happens). `done(true)` only on adFinished. */
  request(type: AdType, done: (ok: boolean) => void): boolean {
    if (this.busy) return false;
    this.state = 'REQUESTED';
    this.hooks.busy(true);
    this.sdk.requestAd(type, adMuteHooks(this.audio, {
      onStart: () => { this.state = 'PLAYING'; },
      done: (ok, code) => {
        this.state = 'IDLE';
        this.log.push([type, ok, code ?? null]);
        this.hooks.busy(false);
        if (!ok && type === 'rewarded') {
          if (code === 'adsDisabled' || code === 'adblock') this.hooks.toast('ad.off');
          else if (code !== 'adCooldown') this.hooks.toast('ad.failed');
        }
        done(ok);
      },
    }));
    return true;
  }
}
