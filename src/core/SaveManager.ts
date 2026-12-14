// All persistence goes through here (AGENTS §3, ARCHITECTURE §4): backend choice, read-before-write, debounced saves
// with an immediate flush for important moments, and a size guard. The SDK debounces Data writes itself (1 s).
import { SAVE_KEY } from '../config';
import { parseSave, sanitize, defaultSave, SAVE_MAX_BYTES, type SaveV1 } from './saveSchema';
import type { SdkEnv } from '../sdk/CrazyGamesAdapter';

export interface StorageBackend { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export type BackendKind = 'sdk' | 'localStorage' | 'memory';

export function memoryBackend(): StorageBackend {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
}

/**
 * SDK.data for env crazygames/local (localStorage only if that throws), localStorage for stub/disabled, memory when
 * every candidate throws on a probe read (e.g. storage blocked in a sandboxed iframe).
 */
export function pickBackend(env: SdkEnv, sdkData: StorageBackend | null, local: StorageBackend | null): { kind: BackendKind; backend: StorageBackend; firstRead: string | null } {
  const cands: Array<[BackendKind, StorageBackend | null]> = env === 'crazygames' || env === 'local' ? [['sdk', sdkData], ['localStorage', local]] : [['localStorage', local]];
  for (const [kind, b] of cands) {
    if (!b) continue;
    // the probe is the save read itself (SaveManager.load(firstRead)), so boot reads the Data module once
    try { const firstRead = b.getItem(SAVE_KEY); return { kind, backend: b, firstRead }; } catch { /* try the next one */ }
  }
  return { kind: 'memory', backend: memoryBackend(), firstRead: null };
}

export interface SaveTimers { setTimeout(fn: () => void, ms: number): unknown; clearTimeout(h: unknown): void }
export const SAVE_DEBOUNCE_MS = 300;

export class SaveManager {
  data: SaveV1 = defaultSave();
  /** last error worth showing in QA logs ('tooLarge', 'writeFailed') */
  lastError: string | null = null;
  writes = 0;
  private pending: unknown = null;

  constructor(readonly backend: StorageBackend, readonly kind: BackendKind, private readonly timers: SaveTimers) {}

  /** Read before write: load (or default) the save. Never throws. `firstRead` = text already read by pickBackend. */
  load(firstRead?: string | null): SaveV1 {
    let text: string | null = null;
    if (firstRead !== undefined) text = firstRead;
    else try { text = this.backend.getItem(SAVE_KEY); } catch { text = null; }
    this.data = parseSave(text);
    return this.data;
  }

  /** Debounced save (300 ms). */
  save(): void {
    if (this.pending !== null) this.timers.clearTimeout(this.pending);
    this.pending = this.timers.setTimeout(() => { this.pending = null; this.write(); }, SAVE_DEBOUNCE_MS);
  }

  /** Immediate save: catch bank, run end, purchase, claim, page hidden. */
  flush(): boolean {
    if (this.pending !== null) { this.timers.clearTimeout(this.pending); this.pending = null; }
    return this.write();
  }

  serialize(): string { return JSON.stringify(sanitize(this.data)); }

  private write(): boolean {
    const text = this.serialize();
    if (text.length > SAVE_MAX_BYTES) { this.lastError = 'tooLarge'; return false; } // keep the last good save
    try { this.backend.setItem(SAVE_KEY, text); this.writes++; this.lastError = null; return true; }
    catch { this.lastError = 'writeFailed'; return false; }
  }
}
