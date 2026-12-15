// Boot (ARCHITECTURE §1): loadingStart → SDK.init → Save.load (read before write) → Engine.start → loadingStop.
// The title is the live READY screen: one press-and-release throws (PRD §11).
import { FIXED_DT } from './config';
import { CrazyGamesAdapter, browserHost, type HappyReason } from './sdk/CrazyGamesAdapter';
import { SaveManager, pickBackend } from './core/SaveManager';
import { resolveDayKey } from './core/dayKey';
import { hash32 } from './core/rng';
import { Engine, type TickScale } from './core/Engine';
import { Stage } from './core/Stage';
import { InputManager, type TickInput, type UiAction } from './core/InputManager';
import { Game } from './game/Game';
import { pickLocale } from './game/data/locales';
import { windOfDayFor } from './game/data/windOfDay';
import { TUNING } from './game/data/tuning';
import { Renderer, windP } from './render/Renderer';
import { AudioManager } from './core/AudioManager';
import { Sfx } from './audio/Sfx';
import { MuteButton } from './ui/MuteButton';
import { Panels } from './ui/Panels';
import { Workshop } from './ui/Workshop';
import { Pause } from './ui/Pause';
import { Settings, type SettingKey } from './ui/Settings';
import { buyUpgrade, equipModel, equipTrail, buyTailwind } from './game/meta/Shop';
import type { UpgradeId } from './game/data/ids';
import type { AppState } from './game/Game';
import { t } from './game/data/locales';
import { biomeAtM } from './game/data/biomes';
import { installHooks } from './testing/hooks';

async function boot(): Promise<void> {
  const host = browserHost();
  const test = host.query.get('test') === '1';
  const manual = test && host.query.get('manual') === '1';
  const sdk = new CrazyGamesAdapter(host);
  sdk.loadingStart();
  await sdk.init();
  const { kind, backend, firstRead } = pickBackend(sdk.env, sdk.storage(), host.localStorage);
  const save = new SaveManager(backend, kind, { setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (h) => window.clearTimeout(h as number) });
  const data = save.load(firstRead);
  // relics already retrieved: their happytime is spent, and completion is re-reported (AGENTS §6)
  sdk.restoreHappy(data.relics.map((_, i) => `relic${i + 1}` as HappyReason));
  if (data.relics.length > 0) sdk.restoreCompletion(Math.min(5, data.relics.length) * 20);
  const day = resolveDayKey(Date.now(), host.query.get('day'), test);
  // run seed: fixed with ?seed= in tests, otherwise from the boot time (the sim itself never reads a clock)
  const seedQ = Number(host.query.get('seed'));
  const runSeed = test && Number.isFinite(seedQ) && host.query.get('seed') !== null ? seedQ >>> 0 : hash32(Date.now() % 2147483647, Math.floor(performance.now()));

  const canvas = document.getElementById('stage');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#stage missing');
  const stage = new Stage(canvas, document.getElementById('ui'), window);
  const input = new InputManager();
  input.attach({ win: window, playArea: canvas });
  const renderer = new Renderer();
  renderer.locale = pickLocale(sdk.locale, data.settings.locale);
  // offscreen caches are rebuilt after context loss, resize and a return to the tab (AGENTS §5)
  stage.onContextRestored = () => renderer.world.invalidate();
  stage.onResize = () => renderer.world.invalidate();

  // audio (T10): mute sources {sdk, user, ad}; the SDK setting always wins (AGENTS §6)
  const audio = new AudioManager<AudioContext>(() => {
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const C = W.AudioContext ?? W.webkitAudioContext;
    return C ? new C() : null;
  });
  let sfx: Sfx | null = null;
  audio.onContext = (ctx) => { sfx = new Sfx(ctx); };
  const uiRoot = document.getElementById('ui');
  // mobile layout from the SDK device type, never from touch support (AGENTS §6)
  if (uiRoot && sdk.deviceType !== 'desktop') uiRoot.classList.add('hr-mobile');
  const muteBtn = uiRoot ? new MuteButton(uiRoot, { mute: t(renderer.locale, 'ui.mute'), unmute: t(renderer.locale, 'ui.unmute') }, () => toggleMute()) : null;
  audio.onMuteChange = (m) => { sfx?.setMuted(m); muteBtn?.show(m); };
  audio.setSource('sdk', sdk.muteAudio);
  audio.setSource('user', data.settings.muted);
  muteBtn?.show(audio.muted);
  sdk.onSettingsChange((s) => audio.setSource('sdk', s.muteAudio));
  audio.attach(window);
  const toggleMute = (): void => { data.settings.muted = !data.settings.muted; audio.setSource('user', data.settings.muted); save.save(); };

  const tickLog: TickInput[] = [];
  const actions: UiAction[] = [];
  const perf = { frames: 0, renderMs: 0, maxRenderMs: 0 };
  let paused = false;
  /** hit-stop left, in rendered frame seconds (frame time, so ?manual=1 stepping sees it too) */
  let hitStopLeft = 0;
  /** relic slow-mo left (real seconds): render 0.3× for 0.8 s (BALANCE Tuning.slowMo) */
  let relicSlowLeft = 0;
  const game = new Game(data, runSeed, {
    onSaveDirty: () => save.save(),
    onProgress: (p) => {
      // first retrieval of relic 1–5 only (AGENTS §6): happytime + completion; saved immediately
      if (p.relic) sfx?.fanfare();
      if (p.relic && p.relicIndex) { relicSlowLeft = TUNING.slowMo.relicRealSec; sdk.happytime(`relic${p.relicIndex}`); if (p.completionPct) sdk.reportCompletion(p.completionPct); save.flush(); }
      renderer.onProgress(p);
    },
    onStateChange: (s) => onState(s),
    onEvents: (ev, g) => {
      renderer.onEvents(ev, g);
      sfx?.onEvents(ev);
      if (ev.some((e) => e.type === 'caught')) hitStopLeft = 4 * FIXED_DT; // hit-stop 4 ticks (render)
    },
  }, windOfDayFor(day));
  const engine = new Engine(
    { raf: (cb) => window.requestAnimationFrame(cb), cancel: (h) => window.cancelAnimationFrame(h as number) },
    {
      tick: (_i, boundary) => {
        const inp = input.queue.drainForTick(boundary);
        game.step(inp);
        if (test) { tickLog.push(inp); if (tickLog.length > 600) tickLog.shift(); }
      },
      render: (alpha, dt) => {
        if (stage.contextLost) return;
        const t0 = performance.now();
        // render tick scale: hit-stop 0, catch cam 0.6, else 1 (sim results never depend on it — T05 tests)
        let scale: TickScale = game.catchCamActive() ? (TUNING.catchCamScale as TickScale) : 1;
        if (relicSlowLeft > 0) { scale = TUNING.slowMo.relicScale as TickScale; relicSlowLeft -= dt; }
        if (hitStopLeft > 0) { scale = 0; hitStopLeft -= dt; }
        engine.renderTickScale = scale;
        renderer.draw(stage.begin('#000'), game, alpha, dt, scale, paused);
        if (sfx) {
          const st = game.st, flying = game.state === 'FLIGHT' && st && st.phase !== 'WINDUP';
          const winding = game.state === 'WINDUP' && st;
          sfx.frame(winding ? windP(st.windTicks) : null, flying && st ? st.s : null, flying && st ? Math.min(1, Math.hypot(st.vx, st.vy) / 1800) : 0, biomeAtM(Math.max(0, renderer.cam.x) / 10).id);
        }
        const ms = performance.now() - t0;
        perf.frames++; perf.renderMs += ms; if (ms > perf.maxRenderMs) perf.maxRenderMs = ms;
      },
    },
  );
  // gameplayStart on READY/FLIGHT (+ resume), gameplayStop on RUN_SUMMARY / WORKSHOP / PAUSED (AGENTS §6)
  const inMenu = (s: AppState): boolean => s === 'RUN_SUMMARY' || s === 'WORKSHOP';
  const panels = uiRoot ? new Panels(uiRoot, renderer.locale, {
    throwAgain: () => game.throwAgain(),
    openWorkshop: (focus) => { wsFocus = focus ?? null; game.openWorkshop(); },
  }) : null;
  // Workshop: every purchase / equip is saved immediately (T12, E17)
  let wsFocus: UpgradeId | null = null;
  let workshop: Workshop | null = null;
  const shopDone = (ok: boolean): void => { if (ok) { save.flush(); renderer.world.invalidate(); } workshop?.render(); };
  let ctxSet = false;
  function onState(s: AppState): void {
    sdk.setPlaying(!paused && !inMenu(s));
    panels?.showReadyButton(s === 'READY' && game.save.throwsTotal > 0);
    if (pause) pause.button.style.display = inMenu(s) ? 'none' : '';
    if (s === 'RUN_SUMMARY' && game.summary) { panels?.showSummary(game.summary, game.save.upgrades); sdk.setContext({ screen: 'summary', runBank: game.summary.runBank, distanceM: Math.round(game.summary.distanceM) }); }
    else panels?.hideSummary();
    if (s === 'WORKSHOP' && uiRoot) {
      workshop?.remove();
      workshop = new Workshop(uiRoot, renderer.locale, game.save, {
        buy: (id) => shopDone(buyUpgrade(game.save, id).ok),
        equipModel: (id) => shopDone(equipModel(game.save, id)),
        equipTrail: (id) => shopDone(equipTrail(game.save, id)),
        buyTailwind: () => shopDone(buyTailwind(game.save).ok),
        back: () => game.closeWorkshop(),
      }, wsFocus);
      wsFocus = null;
      sdk.setContext({ screen: 'workshop', coins: game.save.coins });
    } else { workshop?.remove(); workshop = null; }
    if (inMenu(s)) ctxSet = true;
    else if (ctxSet) { sdk.clearContext(); ctxSet = false; }
    save.save();
  }
  const setPaused = (p: boolean): void => {
    paused = p; engine.setPaused(p); audio.setSuspended(p); sdk.setPlaying(!p && !inMenu(game.state));
    if (p) { input.queue.releaseAll(performance.now()); pause?.show(); engine.frame(performance.now()); }
    else { pause?.hide(); settings?.hide(); }
  };
  // pause works in play states only; menus (summary, workshop) are already stopped
  const togglePause = (): void => { if (!inMenu(game.state) || paused) setPaused(!paused); };
  const pause = uiRoot ? new Pause(uiRoot, renderer.locale, { toggle: togglePause, resume: () => setPaused(false), settings: () => { pause?.hide(); settings?.show(); } }) : null;
  const settings = uiRoot ? new Settings(uiRoot, renderer.locale, game.save, {
    toggle: (k: SettingKey) => {
      if (k === 'muted') { toggleMute(); save.flush(); }
      else { game.save.settings[k] = !game.save.settings[k]; save.flush(); }
    },
    language: (l) => { game.save.settings.locale = l; save.flush(); applyLocale(); settings?.show(); },
    back: () => { settings?.hide(); pause?.show(); },
  }) : null;
  // language: every label is rebuilt from the locale table
  function applyLocale(): void {
    const loc = pickLocale(sdk.locale, game.save.settings.locale);
    renderer.locale = loc;
    if (panels) { panels.locale = loc; panels.relabel(); }
    if (pause) { pause.locale = loc; pause.label(); }
    if (settings) settings.locale = loc;
    muteBtn?.setLabels({ mute: t(loc, 'ui.mute'), unmute: t(loc, 'ui.unmute') });
    if (game.state === 'RUN_SUMMARY' && game.summary) panels?.showSummary(game.summary, game.save.upgrades);
  }
  input.onAction = (a) => {
    actions.push(a);
    if (a === 'pause') togglePause();
    if (a === 'mute') toggleMute();
  };
  // hidden tab: freeze the loop (the platform reports the blur itself, so no gameplayStop here — AGENTS §6)
  document.addEventListener('visibilitychange', () => {
    // no gameplayStop here: the platform reports the blur itself; held buttons are released so nothing sticks
    if (document.visibilityState === 'hidden') { save.flush(); input.queue.releaseAll(performance.now()); engine.setPaused(true); audio.setSuspended(true); }
    else { renderer.world.invalidate(); engine.setPaused(paused); audio.setSuspended(paused); }
  });

  // ?manual=1: a virtual clock that only moves when the test steps it (input events are stamped in real time,
  // so the virtual clock never runs behind the real one)
  let vclock = performance.now();
  const manualFrame = (n: number): void => {
    for (let i = 0; i < n; i++) { vclock = Math.max(vclock, performance.now()) + FIXED_DT * 1000; engine.frame(vclock); }
  };
  if (!manual) engine.start(); else engine.frame(vclock);
  sdk.loadingStop();
  sdk.setPlaying(true); // the title is the live READY screen (AGENTS §6)
  panels?.showReadyButton(game.save.throwsTotal > 0);
  const redraw = (): void => { engine.frame(vclock); };
  if (test) installHooks({ audio, getSfx: () => sfx, sdk, save, day, engine, input, tickLog, actions, manualFrame, redraw, game, renderer, stage, perf });
}

void boot();
