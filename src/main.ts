// Boot (ARCHITECTURE §1). T01: draws a placeholder frame with the title from config; the real boot order
// (loadingStart → SDK.init → Save.load → Engine.start → loadingStop) is wired in T02/T03.
import { GAME_TITLE, LOGICAL_W, LOGICAL_H } from './config';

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

const canvas = document.getElementById('stage');
if (canvas instanceof HTMLCanvasElement) drawPlaceholder(canvas);
