// Stand-in SDK for ?nosdk=1, a missing SDK script or a failed init (ARCHITECTURE §6). URL flags make every ad path
// reproducible: ?adfast=1 (0.4 s ads instead of 1.4 s) · ?adfail=1 (unfilled) · ?adblock=1 · ?adsdisabled=1 ·
// ?muteAudio=true · ?device=mobile|tablet|desktop. Storage is the page's localStorage (or nothing → memory).
import type { SdkLike, SdkAdCallbacks, SdkStorage } from './sdkTypes';

export interface StubHost {
  query: URLSearchParams;
  language: string;
  localStorage: SdkStorage | null;
  setTimeout(fn: () => void, ms: number): unknown;
}

export function createSdkStub(h: StubHost): SdkLike {
  const q = h.query;
  const listeners: Array<(s: { muteAudio?: boolean }) => void> = [];
  const settings = { muteAudio: q.get('muteAudio') === 'true' };
  const adMs = q.get('adfast') === '1' ? 400 : 1400;
  const device = q.get('device');
  const stub: SdkLike = {
    init: () => undefined,
    environment: 'stub',
    game: {
      loadingStart: () => undefined, loadingStop: () => undefined, gameplayStart: () => undefined, gameplayStop: () => undefined,
      happytime: () => undefined, settings,
      addSettingsChangeListener: (fn) => { listeners.push(fn); },
      reportGameCompletedPercentage: () => undefined, setGameContext: () => undefined, clearGameContext: () => undefined,
    },
    ad: {
      requestAd: (_type, cb: SdkAdCallbacks) => {
        const err = q.get('adsdisabled') === '1' ? 'adsDisabled' : q.get('adblock') === '1' ? 'adblock' : q.get('adfail') === '1' ? 'unfilled' : null;
        if (err) { h.setTimeout(() => cb.adError?.({ code: err, message: `stub ${err}` }), 150); return; }
        h.setTimeout(() => cb.adStarted?.(), 100);
        h.setTimeout(() => cb.adFinished?.(), adMs);
      },
      hasAdblock: () => q.get('adblock') === '1',
    },
    user: { systemInfo: { locale: h.language, device: { type: device === 'mobile' || device === 'tablet' ? device : 'desktop' } } },
  };
  if (h.localStorage) stub.data = h.localStorage;
  return stub;
}
