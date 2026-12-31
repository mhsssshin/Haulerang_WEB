// Optional online leaderboard (ADR 0004, IMPROVEMENTS.md "Supabase 공용 선택형 리더보드"). One shared table for several
// of the owner's games, so this game only ever reads and inserts rows with game_slug 'haulerang'. The key is the
// project's publishable (client) key; the table allows SELECT and INSERT only (no UPDATE/DELETE).
// Scores are client-side and could be forged: there is no server check, and none is attempted here on purpose.
// Every call is best-effort: it never throws, never blocks the game, and is skipped entirely when offline.

export const LEADERBOARD_URL = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
export const LEADERBOARD_KEY = 'sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh';
export const GAME_SLUG = 'haulerang';
// Both rankings are single-throw records, never a run's summed coins. The table's columns are unchanged: each board is
// its own `mode` value (the older 'default'/'daily' rows held run totals and are neither read nor written).
export const LB_MODE_DIST = 'haulerang_dist';
export const LB_MODE_THROW = 'haulerang_throw';
/** C3: the Daily Run distance board, wave = UTC day number. Coins per throw have the all-time board only */
export const LB_MODE_DIST_DAILY = 'haulerang_dist_daily';
/** 'dist': the longest single throw in whole metres; 'throw': the most coins one caught throw banked */
export type Metric = 'dist' | 'throw';
/** `day` is set only on the Daily Run distance board */
export type Board = { metric: Metric; day: number | null };
export const DIST_ALL: Board = { metric: 'dist', day: null };
export const THROW_ALL: Board = { metric: 'throw', day: null };
export function boardFor(metric: Metric, day: number | null = null): Board {
  return metric === 'throw' ? THROW_ALL : day === null ? DIST_ALL : { metric, day };
}
export function boardKey(b: Board): string { return b.metric === 'throw' ? 'throw:all' : b.day === null ? 'dist:all' : `dist:${b.day}`; }
function boardRow(b: Board): { mode: string; wave: number | null } {
  if (b.metric === 'throw') return { mode: LB_MODE_THROW, wave: null };
  return b.day === null ? { mode: LB_MODE_DIST, wave: null } : { mode: LB_MODE_DIST_DAILY, wave: Math.max(0, Math.floor(b.day)) };
}
export const LB_TIMEOUT_MS = 3500;
export const LB_TOP = 20;
export const NICK_MAX = 20;
/** a fresh Top 20 is reused for this long (opening the panel twice does not ask twice) */
export const LB_CACHE_MS = 30_000;

export interface LbEntry { nickname: string; score: number; createdAt: string }
export type TopResult = { ok: true; rows: LbEntry[] } | { ok: false; reason: 'offline' | 'failed' };
export type SubmitResult = { ok: true } | { ok: false; reason: 'offline' | 'failed' | 'invalid' };

/** what the module needs from the page, injectable for unit tests */
export interface LbHost {
  fetch(url: string, init: { method?: string; headers: Record<string, string>; body?: string; signal?: unknown }): Promise<{ status: number; json(): Promise<unknown> }>;
  /** true → no request is made at all (SDK offline mode, navigator.onLine === false, not on CrazyGames) */
  offline(): boolean;
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
  abortController(): { signal: unknown; abort(): void } | null;
  warn(msg: string): void;
}

/** trim, drop control/format characters, collapse runs of spaces, keep at most 20 characters; null when empty */
export function cleanNickname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // line breaks and tabs become spaces; other control and invisible format characters are dropped
  const s = raw.replace(/[\t\n\v\f\r]/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return Array.from(s).slice(0, NICK_MAX).join('').trim();
}

/** a score (metres or coins) as a safe, non-negative integer */
export function cleanScore(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0;
  return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n));
}

/** how a board's score reads: metres carry their unit, coins are the bare number (the UI draws the coin) */
export function formatScore(metric: Metric, score: number): string {
  const n = cleanScore(score).toLocaleString('en-US');
  return metric === 'dist' ? `${n} m` : n;
}

/** rows from the table, defensively: anything malformed is dropped, names are cleaned like our own */
export function parseRows(data: unknown): LbEntry[] {
  if (!Array.isArray(data)) return [];
  const out: LbEntry[] = [];
  for (const r of data) {
    if (typeof r !== 'object' || r === null) continue;
    const o = r as Record<string, unknown>;
    const nickname = cleanNickname(o['nickname']);
    if (!nickname || typeof o['score'] !== 'number') continue;
    out.push({ nickname, score: cleanScore(o['score']), createdAt: typeof o['created_at'] === 'string' ? o['created_at'] : '' });
  }
  return out;
}

/** Top N of one board: each board is one mode (they never mix), the daily board is also one day */
export function topQuery(board: Board = DIST_ALL, limit = LB_TOP): string {
  const q = new URLSearchParams({ select: 'nickname,score,wave,created_at', game_slug: `eq.${GAME_SLUG}` });
  const { mode, wave } = boardRow(board);
  q.set('mode', `eq.${mode}`);
  if (wave !== null) q.set('wave', `eq.${wave}`);
  q.set('order', 'score.desc,created_at.asc'); q.set('limit', String(limit));
  return `${LEADERBOARD_URL}?${q.toString()}`;
}

export class Leaderboard {
  private readonly cache = new Map<string, { at: number; rows: LbEntry[] }>();
  private warned = false;
  constructor(private readonly host: LbHost) {}

  get online(): boolean {
    try { return !this.host.offline(); } catch { return false; }
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: LEADERBOARD_KEY, Authorization: `Bearer ${LEADERBOARD_KEY}`, ...extra };
  }
  /** one line per session at most: a failing leaderboard is not the player's problem */
  private warn(msg: string): void { if (!this.warned) { this.warned = true; this.host.warn(`[leaderboard] ${msg}`); } }

  /** fetch with a hard timeout; resolves null on any failure */
  private async call(url: string, init: { method?: string; headers: Record<string, string>; body?: string }): Promise<{ status: number; json(): Promise<unknown> } | null> {
    let ctrl: { signal: unknown; abort(): void } | null = null;
    try { ctrl = this.host.abortController(); } catch { ctrl = null; }
    let timer: unknown = null;
    const timeout = new Promise<null>((done) => { timer = this.host.setTimeout(() => { ctrl?.abort(); done(null); }, LB_TIMEOUT_MS); });
    try {
      const req = this.host.fetch(url, ctrl ? { ...init, signal: ctrl.signal } : init).then((r) => r, (e: unknown) => { this.warn(e instanceof Error ? e.message : 'request failed'); return null; });
      const r = await Promise.race([req, timeout]);
      if (r === null) this.warn('request timed out or failed');
      return r;
    } catch (e) {
      this.warn(e instanceof Error ? e.message : 'request failed');
      return null;
    } finally { this.host.clearTimeout(timer); }
  }

  /** Top N by score (ties: earlier first) of one board. Cached per board for LB_CACHE_MS unless `fresh`. */
  async fetchTop(fresh = false, board: Board = DIST_ALL): Promise<TopResult> {
    if (!this.online) return { ok: false, reason: 'offline' };
    const hit = this.cache.get(boardKey(board));
    if (!fresh && hit && this.host.now() - hit.at < LB_CACHE_MS) return { ok: true, rows: hit.rows };
    const r = await this.call(topQuery(board), { headers: this.headers() });
    if (!r || r.status < 200 || r.status >= 300) { if (r) this.warn(`top: HTTP ${r.status}`); return { ok: false, reason: 'failed' }; }
    let data: unknown;
    try { data = await r.json(); } catch { this.warn('top: bad JSON'); return { ok: false, reason: 'failed' }; }
    const rows = parseRows(data);
    this.cache.set(boardKey(board), { at: this.host.now(), rows });
    return { ok: true, rows };
  }

  /** one INSERT into a board; the caller makes sure it happens at most once per run */
  async submitScore(nickname: string, score: number, board: Board = DIST_ALL): Promise<SubmitResult> {
    const nick = cleanNickname(nickname);
    if (!nick) return { ok: false, reason: 'invalid' };
    if (!this.online) return { ok: false, reason: 'offline' };
    const { mode, wave } = boardRow(board);
    const body = JSON.stringify({ game_slug: GAME_SLUG, mode, nickname: nick, score: cleanScore(score), wave: wave ?? 0 });
    const r = await this.call(LEADERBOARD_URL, { method: 'POST', headers: this.headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body });
    if (!r || r.status < 200 || r.status >= 300) { if (r) this.warn(`submit: HTTP ${r.status}`); return { ok: false, reason: 'failed' }; }
    this.cache.delete(boardKey(board));
    return { ok: true };
  }
}

/** the owner's own games portal: the ranking is live there too (the portal build has no SDK, so the stub runs) */
export const OWN_SITES: readonly string[] = ['mhsssshin.github.io'];
export function isOwnSite(hostname: string): boolean { return OWN_SITES.includes(hostname.toLowerCase()); }

/**
 * The page host. Requests only on CrazyGames proper (SDK env 'crazygames', not in its offline mode) and while the
 * browser is online, or on the owner's portal (OWN_SITES); `?nosdk=1` elsewhere, the stub, the local SDK and other sites stay offline. `force` is a QA flag
 * (`?test=1&lb=on`) so e2e can exercise the online paths against a mocked endpoint.
 */
export function browserLbHost(sdk: { env: string; offline: boolean }, force = false): LbHost {
  return {
    fetch: (url, init) => window.fetch(url, init as RequestInit),
    offline: () => (typeof navigator !== 'undefined' && navigator.onLine === false) || (!force && !(sdk.env === 'crazygames' ? !sdk.offline : isOwnSite(location.hostname))),
    now: () => performance.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (h) => { if (h !== null) window.clearTimeout(h as number); },
    abortController: () => (typeof AbortController === 'function' ? new AbortController() : null),
    warn: (m) => console.warn(m),
  };
}

/** last nickname used, remembered on this device only */
export const NICK_KEY = 'haulerang.lb.nick';
export function loadNick(): string {
  try { return cleanNickname(window.localStorage.getItem(NICK_KEY)) ?? ''; } catch { return ''; }
}
export function storeNick(n: string): void {
  try { window.localStorage.setItem(NICK_KEY, n); } catch { /* private mode: just not remembered */ }
}

export type LockState = 'open' | 'sending' | 'sent';

/**
 * What this session has sent, per board and score, so one record is never posted twice from two places. Boards are
 * independent: posting a distance never locks the coin board (or the daily one). A failed post opens again.
 */
export class BestPosts {
  private readonly m = new Map<string, 'sending' | 'sent'>();
  private key(board: Board, score: number): string { return `${boardKey(board)}:${score}`; }
  state(board: Board, score: number): LockState { return this.m.get(this.key(board, score)) ?? 'open'; }
  /** open → sending; false if it is on its way or there already */
  claim(board: Board, score: number): boolean {
    if (this.state(board, score) !== 'open') return false;
    this.m.set(this.key(board, score), 'sending');
    return true;
  }
  /** sending → sent, or back to open when the post failed */
  finish(board: Board, score: number, ok: boolean): void {
    const k = this.key(board, score);
    if (this.m.get(k) !== 'sending') return;
    if (ok) this.m.set(k, 'sent'); else this.m.delete(k);
  }
}

/** a run's place in the post flow; only 'ask' can still send anything */
export type PostState =
  | { kind: 'ask'; draft: string }
  | { kind: 'sending' }
  | { kind: 'sent'; rank: number | null }
  | { kind: 'failed' }
  | { kind: 'skipped' };

/**
 * Once per run: the state lives with the run's Summary object (weakly), so a redrawn summary, a paid offer or a
 * return from the panel finds the same state, and a new run starts fresh. `claim` is the only way to 'sending'.
 */
export class PostLedger<K extends object> {
  private readonly m = new WeakMap<K, PostState>();
  /** the run's state, created on first sight: 'ask' when `eligible`, otherwise 'skipped' */
  state(k: K, eligible: boolean, draft: string): PostState {
    let st = this.m.get(k);
    if (!st) { st = eligible ? { kind: 'ask', draft } : { kind: 'skipped' }; this.m.set(k, st); }
    return st;
  }
  peek(k: K): PostState | undefined { return this.m.get(k); }
  /** ask → sending; false if the run was posted, skipped or is being posted already */
  claim(k: K): boolean {
    if (this.m.get(k)?.kind !== 'ask') return false;
    this.m.set(k, { kind: 'sending' });
    return true;
  }
  /** ask → skipped; false otherwise */
  skip(k: K): boolean {
    if (this.m.get(k)?.kind !== 'ask') return false;
    this.m.set(k, { kind: 'skipped' });
    return true;
  }
  /** sending → sent / failed */
  finish(k: K, st: { kind: 'sent'; rank: number | null } | { kind: 'failed' }): void {
    if (this.m.get(k)?.kind === 'sending') this.m.set(k, st);
  }
}
