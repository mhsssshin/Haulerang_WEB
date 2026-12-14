// window.__hr test hooks (ARCHITECTURE §1 testing/), installed only with ?test=1 (AGENTS §7). Grows with the game.
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { SaveManager } from '../core/SaveManager';

export interface BootInfo { sdk: CrazyGamesAdapter; save: SaveManager; day: string }

export function installHooks(b: BootInfo): void {
  const api = {
    ready: true,
    env: b.sdk.env,
    day: b.day,
    sdk: {
      get calls(): string[] { return b.sdk.calls.slice(); },
      get adsUnavailable(): boolean { return b.sdk.adsUnavailable; },
      get muteAudio(): boolean { return b.sdk.muteAudio; },
      get deviceType(): string { return b.sdk.deviceType; },
      get locale(): string { return b.sdk.locale; },
      requestAd: (type: 'midgame' | 'rewarded'): Promise<[boolean, string | undefined]> =>
        new Promise((ok) => b.sdk.requestAd(type, { done: (r, code) => ok([r, code]) })),
      happytime: (reason: string): boolean => b.sdk.happytime(reason),
    },
    save: {
      kind: b.save.kind,
      get data(): unknown { return JSON.parse(b.save.serialize()); },
      setCoins: (n: number): void => { b.save.data.coins = n; },
      flush: (): boolean => b.save.flush(),
    },
  };
  (window as unknown as { __hr: typeof api }).__hr = api;
}
