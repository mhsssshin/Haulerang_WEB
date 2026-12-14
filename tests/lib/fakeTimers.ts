// Deterministic timers for unit tests: setTimeout/clearTimeout on a virtual clock advanced by `advance(ms)`.
export interface FakeTimers {
  now: number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
  advance(ms: number): void;
  pending(): number;
}
export function fakeTimers(): FakeTimers {
  let id = 0;
  const q = new Map<number, { at: number; fn: () => void }>();
  const ft: FakeTimers = {
    now: 0,
    setTimeout(fn, ms) { const h = ++id; q.set(h, { at: ft.now + Math.max(0, ms), fn }); return h; },
    clearTimeout(h) { q.delete(h as number); },
    advance(ms) {
      const end = ft.now + ms;
      for (;;) {
        let next: [number, { at: number; fn: () => void }] | null = null;
        for (const e of q) if (e[1].at <= end && (!next || e[1].at < next[1].at || (e[1].at === next[1].at && e[0] < next[0]))) next = e;
        if (!next) break;
        q.delete(next[0]); ft.now = next[1].at; next[1].fn();
      }
      ft.now = end;
    },
    pending: () => q.size,
  };
  return ft;
}
