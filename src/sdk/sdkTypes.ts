// The subset of the CrazyGames HTML5 SDK v3 the game uses (docs.crazygames.com/sdk, checked 2026-12-12). The real
// SDK, the stub and the unit-test fakes all implement this shape.
export interface SdkAdError { code?: string; message?: string }
export interface SdkAdCallbacks { adStarted?: () => void; adFinished?: () => void; adError?: (e: SdkAdError) => void }
export interface SdkStorage { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export interface SdkLike {
  init(): Promise<void> | void;
  environment?: string;
  game: {
    loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void; happytime(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(fn: (s: { muteAudio?: boolean }) => void): void;
    reportGameCompletedPercentage?(pct: number): void;
    setGameContext?(ctx: Record<string, string | number>): void;
    clearGameContext?(): void;
    /** true when the game runs in the portal's offline mode; only valid after init() */
    isOfflineMode?: boolean;
  };
  ad: { requestAd(type: 'midgame' | 'rewarded', cb: SdkAdCallbacks): unknown; hasAdblock?(): Promise<boolean> | boolean };
  user?: { systemInfo?: { locale?: string; device?: { type?: string } } };
  data?: SdkStorage;
}
