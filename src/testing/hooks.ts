import { WALLS } from '../game/data/walls';
import type { SlotSymbol } from '../game/data/slot';
import type { ItemId } from '../game/data/items';
import { bouncerIn } from '../game/sim/Bouncers';
import type { SimEvent } from '../game/sim/types';
// window.__hr test hooks (ARCHITECTURE §1 testing/), installed only with ?test=1 (AGENTS §7). Grows with the game.
import { altY, liftPx, throwAltY } from '../render/Altitude';
import { TUNING } from '../game/data/tuning';
import { tierAt } from '../game/data/altitude';
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { SaveManager } from '../core/SaveManager';
import type { Engine } from '../core/Engine';
import type { InputManager, TickInput, UiAction } from '../core/InputManager';
import type { Game } from '../game/Game';
import type { Renderer } from '../render/Renderer';
import type { Stage } from '../core/Stage';
import { adMuteHooks, type AudioManager } from '../core/AudioManager';
import type { Sfx } from '../audio/Sfx';
import type { AdFlow } from '../sdk/AdFlow';
import type { AdSession } from '../game/meta/AdRules';
import type { RankingUi } from '../ui/Leaderboard';
import type { Leaderboard } from '../leaderboard';
import { ticksToHand } from '../game/sim/Catch';
import { HUD_NUMBER_PX, HUD_BODY_PX, hudRects } from '../render/Hud';
import { LOGICAL_H } from '../config';
import { createThrow, stepThrow, endMiss } from '../game/sim/Flight';
import { biomeAtM, RELIC_ORDER } from '../game/data/biomes';
import type { ObjectKind } from '../game/data/types';
import type { RunEventId } from '../game/data/events';

export interface BootInfo {
  adFlow: AdFlow; adSession: AdSession;
  ranking(): RankingUi | null; leaderboard(): Leaderboard | null;
  audio: AudioManager<AudioContext>; getSfx(): Sfx | null;
  sdk: CrazyGamesAdapter; save: SaveManager; day: string;
  engine: Engine; input: InputManager; tickLog: TickInput[]; actions: UiAction[];
  /** ?manual=1: advance n frames of one tick each */
  manualFrame(n: number): void;
  /** ?manual=1: exactly n ticks in n frames, pauses between calls not counted (store recording) */
  manualExact(n: number): void;
  /** draw a frame without advancing time (staged screenshots) */
  redraw(): void;
  artSettled: () => boolean;
  game: Game; renderer: Renderer; stage: Stage;
  perf: { frames: number; renderMs: number; maxRenderMs: number; samples: Float32Array };
}

export function installHooks(b: BootInfo): void {
  const api = {
    /** the game runs (hooks are installed at the end of boot); the art may still be the half-size set */
    booted: true,
    /** booted and the full-size art is in (or failed): staged scenes and screenshots are final from here */
    get ready(): boolean { return b.artSettled(); },
    lb: {
      /** the lazy ranking chunk has arrived */
      get loaded(): boolean { return b.ranking() !== null; },
      get online(): boolean { return b.leaderboard()?.online ?? false; },
      /** per record of the summary on screen: 'ask' | 'sending' | 'sent' | 'failed' | 'skipped' | 'none' */
      get post(): { dist: string; throw: string } { const s = b.game.summary, r = b.ranking(); return s && r ? r.postState(s) : { dist: 'none', throw: 'none' }; },
    },
    ads: {
      get state(): string { return b.adFlow.state; },
      get log(): unknown { return b.adFlow.log.slice(); },
      get unavailable(): boolean { return b.adFlow.unavailable; },
      get session(): unknown { return { ...b.adSession }; },
      /** test-only: pretend the session started `sec` earlier (midgame 180 s rule) */
      age(sec: number): void { b.adSession.startMs -= sec * 1000; },
      /** test-only: move the Fetch ad cooldown forward by `sec` */
      cool(sec: number): void { if (b.adSession.lastFetchAdMs !== null) b.adSession.lastFetchAdMs -= sec * 1000; },
    },
    audio: {
      get muted(): boolean { return b.audio.muted; },
      get sources(): Record<string, boolean> { return { ...b.audio.sources }; },
      get state(): string { return b.audio.state; },
      /** master gain target: 0 muted, 0.8 on (null before the first gesture) */
      get gain(): number | null { const s = b.getSfx(); return s ? s.gain : null; },
      suspend: (): Promise<void> | undefined => b.audio.ctx?.suspend(),
      /** test-only ad: logs [event, muted] at request, adStarted and the end */
      adLog: [] as Array<[string, boolean]>,
      testAd(type: 'midgame' | 'rewarded' = 'rewarded'): void {
        const log = this.adLog; log.length = 0;
        b.sdk.requestAd(type, adMuteHooks(b.audio, { onStart: () => log.push(['started', b.audio.muted]), done: (ok) => log.push([ok ? 'finished' : 'error', b.audio.muted]) }));
        log.push(['requested', b.audio.muted]);
      },
    },
    env: b.sdk.env,
    day: b.day,
    sdk: {
      get calls(): string[] { return b.sdk.calls.slice(); },
      get firstStartMs(): number | null { return b.sdk.firstStartMs; },
      get adsUnavailable(): boolean { return b.sdk.adsUnavailable; },
      get muteAudio(): boolean { return b.sdk.muteAudio; },
      get deviceType(): string { return b.sdk.deviceType; },
      get locale(): string { return b.sdk.locale; },
      requestAd: (type: 'midgame' | 'rewarded'): Promise<[boolean, string | undefined]> =>
        new Promise((ok) => b.sdk.requestAd(type, { done: (r, code) => ok([r, code]) })),
      happytime: (reason: string): boolean => b.sdk.happytime(reason),
    },
    get ticks(): number { return b.engine.tickIndex; },
    get paused(): boolean { return b.engine.isPaused; },
    /** ?manual=1 only meaningful: n frames, one tick each */
    step: (n = 1): number => { b.manualFrame(n); return b.engine.tickIndex; },
    stepExact: (n = 1): number => { b.manualExact(n); return b.engine.tickIndex; },
    input: {
      get log(): TickInput[] { return b.tickLog.slice(); },
      get actions(): UiAction[] { return b.actions.slice(); },
      get pendingEvents(): number { return b.input.queue.pending; },
    },
    game: {
      get state(): string { return b.game.state; },
      get phase(): string | null { return b.game.st?.phase ?? null; },
      get x(): number | null { return b.game.st?.x ?? null; },
      get y(): number | null { return b.game.st?.y ?? null; },
      get ticksToHand(): number | null { const st = b.game.st; return st && st.phase === 'RETURN' ? ticksToHand(st) : null; },
      get ghost(): unknown { return b.game.ghost ? { ...b.game.ghost } : null; },
      get ghostDrawn(): boolean { return b.renderer.ghostDrawn; },
      get hint(): string | null { return b.renderer.hintText; },
      get pullTip(): boolean { return b.game.pullTip; },
      get hopped(): number | null { return b.game.st?.hopped ?? null; },
      get lastResult(): unknown { return b.game.lastResult; },
      get streak(): number { return b.game.streak; },
      get catchCam(): boolean { return b.game.catchCamActive(); },
      /** the GOOD / PERFECT window drawn on the glove, and the catch combo badge */
      get catchZone(): unknown { return b.renderer.catchZone ? { ...b.renderer.catchZone } : null; },
      get comboText(): string | null { return b.renderer.comboText; },
      get scale(): number { return b.engine.renderTickScale; },
      get coins(): number { return b.game.save.coins; },
      /** C3: the Daily Run day while one is on; whether it is on offer; the READY goal card's lines */
      get dailyRun(): string | null { return b.game.dailyRun; },
      get dailyOffered(): boolean { return b.game.dailyRunOffered; },
      /** E28: the run event on now, its READY banner, the throw's, and a test-only way to set one */
      get event(): { id: string; left: number; catches: number } | null { const e = b.game.events.current; return e ? { ...e } : null; },
      get eventBanner(): { title: string; sub: string } | null { return b.renderer.eventBanner(b.game); },
      get throwEvent(): string | null { return b.game.st?.event ?? null; },
      setEvent(id: RunEventId | null): void { b.game.events.current = id ? { id, left: 3, catches: 0 } : null; },
      get goals(): string[] { return b.renderer.goalLines(b.game).map((g) => g.text); },
      /** E9: the PB flag label and the goal planted in the field */
      get world(): unknown { return { best: b.renderer.world.bestText, goal: b.renderer.world.goal }; },
      get summary(): unknown { return b.game.summary; },
      get lastBank(): unknown { return b.game.lastBank; },
      get run(): unknown { return { ...b.game.run }; },
      /** E13: the slot while it spins (wind ticks so far), and a test-only fixed line for the spin in progress */
      get windTicks(): number | null { return b.game.st?.windTicks ?? null; },
      forceReels(r: SlotSymbol[]): void { const st = b.game.st; if (st && st.phase === 'WINDUP' && r.length === 3) st.reels = [r[0] ?? 'fire', r[1] ?? 'fire', r[2] ?? 'fire']; },
      /** B2: the free save — whether it is still there, whether it took the last throw, and a test-only way to spend it */
      get save(): { ready: boolean; rescued: boolean } { return { ready: b.game.saveReady, rescued: b.game.rescued }; },
      spendSave(): void { b.game.saveUsed = true; },
      /** test-only: end the current flight next tick with this reason (and sag), through the real finish path */
      forceEnd(reason: 'ground' | 'stall', sagPx?: number): void {
        const st = b.game.st; if (!st || b.game.state !== 'FLIGHT') return;
        if (sagPx !== undefined) st.sagPx = sagPx;
        endMiss(st, reason, []);
      },
    },
    render: {
      get layout(): unknown { return { ...b.stage.layout }; },
      /** E13: the slot panel's box (logical px) while it shows */
      get slotBox(): unknown { return b.renderer.slotBox ? { ...b.renderer.slotBox } : null; },
      /** E1: the camera (world centre, zoom) and the blade's on-screen position in logical px */
      get cam(): { x: number; y: number; z: number; bx: number | null; by: number | null; ay: number | null } {
        const st = b.game.st, cam = b.renderer.cam;
        return { x: cam.x, y: cam.y, z: cam.z, bx: st ? cam.sx(st.x) : null, by: st ? cam.sy(throwAltY(st, st.x, st.y)) : null, ay: st ? throwAltY(st, st.x, st.y) : null };
      },
      get perf(): { frames: number; avgMs: number; maxMs: number; p95Ms: number } {
        const p = b.perf, n = Math.min(p.frames, p.samples.length);
        const sorted = Array.from(p.samples.subarray(0, n)).sort((x, y) => x - y);
        return { frames: p.frames, avgMs: p.frames ? p.renderMs / p.frames : 0, maxMs: p.maxRenderMs, p95Ms: n ? sorted[Math.min(n - 1, Math.floor(n * 0.95))] ?? 0 : 0 };
      },
      /** on-screen CSS px of the HUD number and body fonts at the current size */
      /** persistent HUD boxes (canvas, CSS px) + the round DOM buttons, for the pairwise overlap check (T15) */
      get hudBoxes(): Array<{ id: string; x: number; y: number; w: number; h: number }> {
        const L = b.stage.layout, k = L.h / LOGICAL_H;
        const out = hudRects.map((r) => ({ id: r.id, x: L.x + r.x * k, y: L.y + r.y * k, w: r.w * k, h: r.h * k }));
        // the round buttons, and the bottom-left wind badge (DOM; keeps its old id)
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('.hr-round, .hr-windbadge'))) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden') out.push({ id: el.id === 'windBadge' ? 'footer' : el.id || 'round', x: r.left, y: r.top, w: r.width, h: r.height });
        }
        return out;
      },
      get hudPx(): { number: number; body: number } { const k = b.stage.layout.h / LOGICAL_H; return { number: HUD_NUMBER_PX * k, body: HUD_BODY_PX * k }; },
      get particles(): number { return b.renderer.fx.live; },
      /** 1-B: the route card's marks and the obstacles drawn last frame */
      get forecast(): unknown { return JSON.parse(JSON.stringify(b.renderer.forecast)); },
      /** what the wind drew in the world last frame */
      get wind(): { ribbons: number; tail: number; head: number; columns: number; chevrons: number } { return { ...b.renderer.windDrawn }; },
      /** B3: the session milestone line (orders panel) */
      get sessionChip(): { text: string; done: boolean } | null { return b.renderer.sessionChip ? { ...b.renderer.sessionChip } : null; },
      /** E3: snag combo and overload tell as the renderer sees them */
      get vfx(): { combo: number; overload: number; callout: string | null; walls: number; pip: string | null; space: number; inSpace: boolean; pocket: boolean; load: number; queue: string[]; queueShown: boolean; blackHole: number; buffs: number; rocketTicks: number; maxActive: number; haul: number; bladeR: number; tierPos: number; viewAlt: number; tierShown: number; tierToast: string | null; bestTier: number; pipScale: number; pipAlpha: number; pipLabel: string | null; pipBox: { x: number; y: number; w: number; h: number } | null } { return { combo: b.renderer.combo, overload: b.renderer.overload, callout: b.renderer.calloutText, walls: b.game.st?.wallsBroken ?? 0, pip: b.renderer.pipMood, space: b.renderer.world.space, inSpace: b.renderer.inSpace, pocket: b.renderer.pocketShown, load: b.renderer.load, queue: [...(b.game.st?.queue ?? [])], queueShown: b.renderer.queueShown, blackHole: b.renderer.world.blackHole, buffs: b.renderer.buffsShown, rocketTicks: b.game.st?.rocketTicks ?? 0, maxActive: b.game.st?.maxActiveObjects ?? 0, haul: b.game.st?.haul.length ?? 0, bladeR: b.renderer.bladeR, tierPos: b.renderer.world.tierPos, viewAlt: b.renderer.world.viewAlt, tierShown: b.renderer.tierShown, tierToast: b.renderer.tierToastText, bestTier: b.game.save.bestTier, pipScale: b.renderer.pipView.scale, pipAlpha: b.renderer.pipView.alpha, pipLabel: b.renderer.pipView.label, pipBox: b.renderer.pipView.box }; },
      /** E3 test-only: feed sim events to the renderer and audio as if the sim had sent them (no sim change) */
      inject: (ev: SimEvent[]): void => { b.renderer.onEvents(ev, b.game); },
      /** E10: the ground bouncers of a throw seed (the staged throw uses 1234) */
      pads: (seed: number): Array<{ x: number; kind: string }> => { const out = []; for (let k = 0; k < 8; k++) { const p = bouncerIn(seed, k); if (p) out.push(p); } return out; },
      get cacheRebuilds(): number { return b.renderer.world.rebuilds; },
      /** test-only staged scene: a throw in flight at `m` metres carrying `haul` (no input, no ticks) */
      stage: (o: { m: number; haul?: ObjectKind[]; returning?: boolean; trail?: string; mass?: number; vx?: number; slam?: boolean; queue?: ItemId[]; canSwap?: boolean; buffs?: { rocketTicks?: number; magnetTicks?: number; featherTicks?: number; trisplitTicks?: number; midasTicks?: number; autoReel?: boolean }; alt?: number }): void => {
        const g = b.game;
        const st = createThrow(1234, { ...g.loadout(), relics: RELIC_ORDER.map((r) => r.id) });
        stepThrow(st, { pressed: true, released: false, down: true });
        stepThrow(st, { pressed: false, released: true, down: false });
        st.x = st.maxX = o.m * 10; st.maxX = o.returning ? st.x * 1.25 : st.x; st.vx = o.returning ? -900 : 900;
        st.y = 120 + Math.min(900, 0.18 * st.maxX) * (o.returning ? 0.5 : 1);
        for (const k of o.haul ?? []) st.haul.push({ kind: k, coins: 1, effMass: 0.01, atM: o.m, leg: 'out' });
        if (o.returning) st.phase = 'RETURN';
        st.wallsBroken = WALLS.filter((w) => w.atM * 10 < st.x).length; // E8: a staged throw past a wall has smashed it
        if (o.mass !== undefined) st.m = o.mass;
        if (o.vx !== undefined) st.vx = o.vx;
        if (o.queue) { st.queue = [...o.queue]; st.kept = o.queue.map(() => o.returning === true); } // E7; E25: on the way home they count as snagged there
        if (o.canSwap !== undefined) st.canSwap = o.canSwap; // E7 ⑤
        if (o.buffs) Object.assign(st, o.buffs); // E14: running effects (gauges)
        if (o.alt !== undefined) st.y = Math.max(TUNING.hand.y, o.alt - liftPx(st.x)); // E17: a drawn height (tier screenshots)
        st.maxAltPx = altY(st.x, st.y); st.tier = tierAt(st.maxAltPx); // E17: a staged height is already reached (no tier toast)
        if (o.slam) st.gustVy = -80000; // E10 test: hits the ground on the next tick
        if (o.trail) (g.save.trails as { equipped: string }).equipped = o.trail;
        g.st = st; g.prevX = st.x; g.prevY = st.y; (g as unknown as { state: string }).state = 'FLIGHT';
        b.renderer.resetJuice();
        b.renderer.snapCamera(g);
        b.redraw();
        void biomeAtM;
      },
      redraw: (): void => { if (!b.renderer.coverShot?.cam) b.renderer.snapCamera(b.game); b.redraw(); },
      /** store covers (T19): fixed camera, forced Pip pose, no HUD/ghost; null restores the game view */
      cover: (o: { cam?: { x: number; y: number; z: number }; pose?: 'idle' | 'windup' | 'throw' | 'catch' | 'whiff' | 'miss'; noHud?: boolean } | null): void => { b.renderer.coverShot = o; b.redraw(); },
      resetPerf: (): void => { b.perf.frames = 0; b.perf.renderMs = 0; b.perf.maxRenderMs = 0; },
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
