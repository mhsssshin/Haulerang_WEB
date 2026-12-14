// One-button input (PRD §4, AGENTS §3/§6). Raw events are queued with their timestamps and consumed at tick
// boundaries: every event that happened before a tick's end belongs to that tick, so the TickInput sequence depends
// only on the real-time input timeline, not on the frame rate. Keys are read by KeyboardEvent.code (layout
// independent); Escape and Ctrl/Cmd+W are never bound; Space/arrows never scroll; no context menu.

export interface TickInput { pressed: boolean; released: boolean; down: boolean }
export type KeyAction = 'button' | 'pause' | 'mute';
export type UiAction = 'pause' | 'mute';

/** physical key → action (by `code`) */
export const KEY_MAP: Readonly<Record<string, KeyAction>> = { Space: 'button', KeyP: 'pause', KeyM: 'mute' };
/** keys whose browser default (scrolling) is always blocked */
export const PREVENT_DEFAULT_CODES: readonly string[] = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'];

export function keyAction(code: string): KeyAction | null { return Object.prototype.hasOwnProperty.call(KEY_MAP, code) ? KEY_MAP[code] ?? null : null; }

interface RawEvent { t: number; down: boolean; src: string }

/** Pure queue: push timestamped source up/down events, drain one TickInput per tick boundary. */
export class InputQueue {
  private q: RawEvent[] = [];
  private held = new Set<string>();

  push(t: number, down: boolean, src: string): void {
    // keep time order even if a browser delivers a slightly older timestamp late
    let i = this.q.length;
    while (i > 0 && (this.q[i - 1]?.t ?? 0) > t) i--;
    this.q.splice(i, 0, { t, down, src });
  }

  /** Consume every event before `boundaryMs` into this tick's input. */
  drainForTick(boundaryMs: number): TickInput {
    let pressed = false, released = false;
    let n = 0;
    for (const e of this.q) {
      if (e.t >= boundaryMs) break;
      n++;
      const wasDown = this.held.size > 0;
      if (e.down) this.held.add(e.src); else this.held.delete(e.src);
      const isDown = this.held.size > 0;
      if (!wasDown && isDown) pressed = true;
      if (wasDown && !isDown) released = true;
    }
    if (n) this.q.splice(0, n);
    return { pressed, released, down: this.held.size > 0 };
  }

  /** release every held source (window blur, ad start): no stuck button */
  releaseAll(t: number): void { for (const s of [...this.held]) this.push(t, false, s); }
  get pending(): number { return this.q.length; }
}

export interface InputTargets {
  win: Window;
  /** the play area: pointer presses on it count as the button */
  playArea: HTMLElement;
}

/** DOM binding around InputQueue. `onAction` gets pause/mute immediately (not tick-quantised). */
export class InputManager {
  readonly queue = new InputQueue();
  onAction: (a: UiAction) => void = () => undefined;
  enabled = true;
  private detachFns: Array<() => void> = [];

  attach({ win, playArea }: InputTargets): void {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions): void => {
      t.addEventListener(type, fn as EventListener, opts);
      this.detachFns.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    on(win, 'keydown', (e: KeyboardEvent) => {
      if (PREVENT_DEFAULT_CODES.includes(e.code)) e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.altKey) return; // never hijack browser shortcuts (Ctrl/Cmd+W …)
      const a = keyAction(e.code);
      if (!a || e.repeat) return;
      if (a === 'button') { if (this.enabled) this.queue.push(e.timeStamp, true, 'key:' + e.code); }
      else this.onAction(a);
    }, { passive: false });
    on(win, 'keyup', (e: KeyboardEvent) => {
      if (PREVENT_DEFAULT_CODES.includes(e.code)) e.preventDefault();
      if (keyAction(e.code) === 'button') this.queue.push(e.timeStamp, false, 'key:' + e.code);
    }, { passive: false });
    on(playArea, 'pointerdown', (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (this.enabled) this.queue.push(e.timeStamp, true, 'ptr:' + e.pointerId);
    }, { passive: false });
    const up = (e: PointerEvent): void => { this.queue.push(e.timeStamp, false, 'ptr:' + e.pointerId); };
    on(win, 'pointerup', up);
    on(win, 'pointercancel', up);
    on(win, 'contextmenu', (e: Event) => { e.preventDefault(); }, { passive: false });
    on(win, 'blur', () => { this.queue.releaseAll(win.performance.now()); });
  }

  detach(): void { for (const f of this.detachFns.splice(0)) f(); }
}
