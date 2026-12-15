// Audio (ARCHITECTURE §1, PRD §13/§14): one master gain, three mute sources {sdk, user, ad}; muted if any is on, so
// the SDK's muteAudio always wins over the in-game toggle (AGENTS §6). The AudioContext is created on the first user
// gesture (no autoplay warning at boot) and resumed on touchend/click (iOS). Voices live in audio/Sfx.ts.
import type { AdHooks } from '../sdk/CrazyGamesAdapter';

export type MuteSource = 'sdk' | 'user' | 'ad';
export type MuteSources = Record<MuteSource, boolean>;

/** the mute truth table: any active source mutes */
export function isMuted(s: MuteSources): boolean { return s.sdk || s.user || s.ad; }

export interface AudioCtxLike {
  readonly state: string;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

/** Wrap ad hooks so the `ad` source is on only between adStarted and the ad's end (never on request — AGENTS §6). */
export function adMuteHooks(audio: { setSource(s: MuteSource, on: boolean): void }, hooks: AdHooks): AdHooks {
  return {
    onStart: () => { audio.setSource('ad', true); hooks.onStart?.(); },
    done: (ok, code) => { audio.setSource('ad', false); hooks.done(ok, code); },
  };
}

export class AudioManager<C extends AudioCtxLike = AudioCtxLike> {
  readonly sources: MuteSources = { sdk: false, user: false, ad: false };
  ctx: C | null = null;
  /** called whenever the effective mute changes (master gain ramp) */
  onMuteChange: (muted: boolean) => void = () => undefined;
  /** called once when the context exists (voices are built then) */
  onContext: (ctx: C) => void = () => undefined;
  private suspendedByApp = false;

  constructor(private readonly makeCtx: () => C | null) {}

  get muted(): boolean { return isMuted(this.sources); }
  get state(): string { return this.ctx?.state ?? 'none'; }

  setSource(s: MuteSource, on: boolean): void {
    const before = this.muted;
    this.sources[s] = on;
    if (this.muted !== before) this.onMuteChange(this.muted);
  }

  /** first gesture creates the context; any later touchend/click/key resumes it if the browser suspended it */
  unlock(): void {
    if (!this.ctx) {
      try { this.ctx = this.makeCtx(); } catch { this.ctx = null; }
      if (this.ctx) { this.onContext(this.ctx); this.onMuteChange(this.muted); }
    }
    if (this.ctx && this.ctx.state !== 'running' && !this.suspendedByApp) void this.ctx.resume().catch(() => undefined);
  }

  /** hidden tab / pause: stop the clock; back: resume */
  setSuspended(on: boolean): void {
    this.suspendedByApp = on;
    if (!this.ctx) return;
    if (on) void this.ctx.suspend().catch(() => undefined); else void this.ctx.resume().catch(() => undefined);
  }

  attach(win: Pick<Window, 'addEventListener'>): void {
    const u = (): void => this.unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchend', 'click'] as const) win.addEventListener(ev, u, { capture: true, passive: true });
  }
}
