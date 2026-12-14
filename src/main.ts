// Boot (ARCHITECTURE §1): loadingStart → SDK.init → Save.load (read before write) → Engine.start → loadingStop.
// Until the sim and READY screen exist (T04–T06) the frame is a placeholder: sky, ground, the title and a dot that
// lights while the one button is held (tick-quantised input).
import { GAME_TITLE, LOGICAL_W, LOGICAL_H, FIXED_DT } from './config';
import { CrazyGamesAdapter, browserHost, type HappyReason } from './sdk/CrazyGamesAdapter';
import { SaveManager, pickBackend } from './core/SaveManager';
import { resolveDayKey } from './core/dayKey';
import { Engine } from './core/Engine';
import { Stage } from './core/Stage';
import { InputManager, type TickInput, type UiAction } from './core/InputManager';
import { installHooks } from './testing/hooks';

function drawPlaceholder(ctx: CanvasRenderingContext2D, held: boolean): void {
  const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
  sky.addColorStop(0, '#7cc6f2');
  sky.addColorStop(1, '#dff3ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  ctx.fillStyle = '#6fbf5a';
  ctx.fillRect(0, LOGICAL_H - 120, LOGICAL_W, 120);
  ctx.fillStyle = '#1d3b5c';
  ctx.font = '700 96px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(GAME_TITLE, LOGICAL_W / 2, LOGICAL_H / 2 - 40);
  ctx.fillStyle = held ? '#ffb020' : 'rgba(29,59,92,0.25)';
  ctx.beginPath(); ctx.arc(LOGICAL_W / 2, LOGICAL_H / 2 + 60, 16, 0, Math.PI * 2); ctx.fill();
}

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

  const canvas = document.getElementById('stage');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#stage missing');
  const stage = new Stage(canvas, document.getElementById('ui'), window);
  const input = new InputManager();
  input.attach({ win: window, playArea: canvas });

  let last: TickInput = { pressed: false, released: false, down: false };
  const tickLog: TickInput[] = [];
  const actions: UiAction[] = [];
  let paused = false;
  const engine = new Engine(
    { raf: (cb) => window.requestAnimationFrame(cb), cancel: (h) => window.cancelAnimationFrame(h as number) },
    {
      tick: (_i, boundary) => { last = input.queue.drainForTick(boundary); if (test) { tickLog.push(last); if (tickLog.length > 600) tickLog.shift(); } },
      render: () => { if (!stage.contextLost) drawPlaceholder(stage.begin('#000'), last.down); },
    },
  );
  const setPaused = (p: boolean): void => { paused = p; engine.setPaused(p); sdk.setPlaying(!p); };
  input.onAction = (a) => {
    actions.push(a);
    if (a === 'pause') setPaused(!paused);
    if (a === 'mute') { save.data.settings.muted = !save.data.settings.muted; save.save(); }
  };
  // hidden tab: freeze the loop (the platform reports the blur itself, so no gameplayStop here — AGENTS §6)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { save.flush(); engine.setPaused(true); }
    else engine.setPaused(paused);
  });

  if (!manual) engine.start(); else engine.frame(performance.now());
  sdk.loadingStop();
  sdk.setPlaying(true); // the title is the live READY screen (AGENTS §6)
  if (test) installHooks({ sdk, save, day, engine, input, tickLog, actions, manualFrame: (n) => { for (let i = 0; i < n; i++) engine.frame(performance.now() + (i + 1) * FIXED_DT * 1000); } });
}

void boot();
