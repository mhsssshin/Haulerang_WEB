// E27: on the Run Summary one press is enough — Space, a click or a tap anywhere off the controls starts the next run and
// the same press launches its throw. Buttons, the offer row, the ranking strip and text fields keep their own presses.
import type { InputQueue } from '../core/InputManager';

/** a late catch press right after the panel opens must not skip it */
export const RETRY_ARM_MS = 350;
/** what keeps its own press */
const CONTROLS = 'button, input, textarea, select, a, label, #offer, #lbStrip, #sumBuy';
// E28 review: with an ad offer (#offer) up, presses inside it are its own, but one just outside it (panel gap, backdrop)
// still retries and drops the offer. Left as is: arming differently while an offer shows would change the ad flow.

export interface QuickRetryTargets {
  win: Window;
  canvas: HTMLElement;
  queue: InputQueue;
  /** the summary is up and nothing covers it (no ad, no overlay, not paused) */
  ready(): boolean;
  retry(): void;
}

/** has the summary been up long enough? `seenMs` is when it was first on screen (null = not up) */
export function retryArmed(seenMs: number | null, nowMs: number): boolean {
  return seenMs !== null && nowMs - seenMs >= RETRY_ARM_MS;
}

export function bindQuickRetry({ win, canvas, queue, ready, retry }: QuickRetryTargets): void {
  const doc = win.document;
  let panel: Element | null = null, seenMs: number | null = null;
  // the panel is rebuilt on redraws (offer paid, language): only its first appearance starts the clock
  new MutationObserver(() => {
    const now = doc.getElementById('summary');
    if (now && !panel) seenMs = win.performance.now();
    if (!now) seenMs = null;
    panel = now;
  }).observe(doc.body, { subtree: true, childList: true });
  const armed = (): boolean => ready() && retryArmed(seenMs, win.performance.now());

  // Space: InputManager (attached first) has queued this very press already, so READY throws with it
  win.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !armed()) return;
    if (e.target instanceof Element && e.target.closest(CONTROLS)) return;
    retry();
  });
  win.addEventListener('pointerdown', (e) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || !armed() || !(e.target instanceof Element)) return;
    const el = e.target;
    const backdrop = el === canvas || el === doc.body || el === doc.documentElement || el.id === 'ui';
    if (!backdrop && (!el.closest('#summary') || el.closest(CONTROLS))) return;
    // a press on the canvas is queued by InputManager; one on the panel or around the canvas is queued here
    if (el !== canvas) queue.push(e.timeStamp, true, 'ptr:' + e.pointerId);
    retry();
  });
}
