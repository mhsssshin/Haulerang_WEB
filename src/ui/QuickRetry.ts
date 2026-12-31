// The Run Summary closes by its buttons only. The one shortcut is Space: it works once the summary has been up long enough
// that the catch press cannot skip it, never while a control has focus, and the same press launches the next throw.
// A click or a tap outside the buttons does nothing.
/** how long the summary must be on screen before Space may close it */
export const RETRY_ARM_MS = 1200;
/** what keeps its own press */
const CONTROLS = 'button, input, textarea, select, a, label';

export interface QuickRetryTargets {
  win: Window;
  /** the summary is up and nothing covers it (no ad, no overlay, not paused) */
  ready(): boolean;
  retry(): void;
}

/** has the summary been up long enough? `seenMs` is when it was first on screen (null = not up) */
export function retryArmed(seenMs: number | null, nowMs: number): boolean {
  return seenMs !== null && nowMs - seenMs >= RETRY_ARM_MS;
}

export function bindQuickRetry({ win, ready, retry }: QuickRetryTargets): void {
  const doc = win.document;
  let panel: Element | null = null, seenMs: number | null = null;
  // the panel is rebuilt on redraws (language, ads gone): only its first appearance starts the clock
  new MutationObserver(() => {
    const now = doc.getElementById('summary');
    if (now && !panel) seenMs = win.performance.now();
    if (!now) seenMs = null;
    panel = now;
  }).observe(doc.body, { subtree: true, childList: true });

  // InputManager (attached first) has queued this very press already, so READY throws with it
  win.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!ready() || !retryArmed(seenMs, win.performance.now()) || doc.getElementById('rankPanel')) return;
    if (e.target instanceof Element && e.target.closest(CONTROLS)) return;
    retry();
  });
}
