// Boot (ARCHITECTURE §1): loadingStart → SDK.init → Save.load (read before write) → loadingStop → READY.
// Until the engine and READY screen exist (T03/T06) the READY stand-in is a placeholder frame with the title.
import { GAME_TITLE, LOGICAL_W, LOGICAL_H } from './config';
import { CrazyGamesAdapter, browserHost, type HappyReason } from './sdk/CrazyGamesAdapter';
import { SaveManager, pickBackend } from './core/SaveManager';
import { resolveDayKey } from './core/dayKey';
import { installHooks } from './testing/hooks';

function drawPlaceholder(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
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
}

async function boot(): Promise<void> {
  const host = browserHost();
  const test = host.query.get('test') === '1';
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
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save.flush(); });

  const canvas = document.getElementById('stage');
  if (canvas instanceof HTMLCanvasElement) drawPlaceholder(canvas);
  sdk.loadingStop();
  sdk.setPlaying(true); // the title is the live READY screen (AGENTS §6)
  if (test) installHooks({ sdk, save, day });
}

void boot();
