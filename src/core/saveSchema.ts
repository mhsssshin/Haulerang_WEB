// Save schema v1 (ARCHITECTURE §4, key from config.SAVE_KEY): defaults, migration and sanitizing. Pure — the
// SaveManager does the I/O. Sanitize rebuilds the object field by field, so anything not in the schema (an in-flight
// haul, a streak, junk) can never survive a load/save cycle (PRD §7.1).
import {
  RELIC_IDS, UPGRADE_IDS, UPGRADE_MAX, MODEL_IDS, DEFAULT_MODEL, TRAIL_IDS, DEFAULT_TRAIL, LOCALE_IDS, HINT_IDS,
  TAILWIND_MAX_THROWS, type RelicId, type UpgradeId, type ModelId, type TrailId, type LocaleId, type HintId,
} from '../game/data/ids';
import { parseDayKey } from './dayKey';
import { newDistanceRecord, type DistanceRecord } from '../game/meta/DailyDistance';
import { CODEX_IDS, type CodexId } from '../game/data/codex';
import { ITEMS, ITEM_IDS, migrateItemId, type ItemId } from '../game/data/items';
import { TIERS } from '../game/data/altitude';
import { QUESTS } from '../game/data/quests';
import { PERKS, PERK_IDS, XP } from '../game/data/progression';
import { newGrowth, xpToNext, type Growth } from '../game/meta/Progression';

/** 2: `growth` (XP, level, gems, perks) — a v1 save gets the defaults. The type keeps its name, SaveV1. */
export const SAVE_VERSION = 2;
export const SAVE_MAX_BYTES = 16384;

export interface OrderState { id: string; progress: number; done: boolean; claimed: boolean }
export interface SaveV1 {
  v: 2;
  /** XP → level → gems → permanent multipliers (meta/Progression) */
  growth: Growth;
  coins: number;
  bestM: number;
  relics: RelicId[];
  upgrades: Record<UpgradeId, number>;
  models: { owned: ModelId[]; equipped: ModelId };
  trails: { owned: TrailId[]; equipped: TrailId };
  tailwindThrowsLeft: number;
  throwsTotal: number;
  runsTotal: number;
  hintsSeen: HintId[];
  /** E11: codex entries found (a save from before E11 gets its retrieved relics here on load) */
  codex: CodexId[];
  /** E7 ①⑤: Launch Pad items unlocked, the one equipped (rides out every throw), Swap unlocked */
  items: { owned: ItemId[]; equipped: ItemId | null; swap: boolean };
  /** E25: unused items snagged on the last throw's way home: the next throw starts with them, then they are gone */
  carryItems: ItemId[];
  /** IMPROVEMENTS E17: the highest altitude tier ever reached (0 ground … 8 galaxy; a pre-E17 save loads 0) */
  bestTier: number;
  /** offlineProgress: when the player was last here (UTC ms; null = never recorded, so a pre-offline save earns nothing) */
  lastVisitMs: number | null;
  /** offlineProgress: orchard coins waiting for the one-tap claim */
  offlinePending: number;
  orders: { day: string | null; active: OrderState[]; rerolledToday: boolean };
  daily: {
    lastBasketDay: string | null; loginStreak: number; lastSeenDay: string | null;
    /** C3: the UTC day the Daily Run was started (one try a day) */
    dailyRunDay: string | null;
    /** C3: today's wind goal */
    windGoal: { day: string | null; progress: number; done: boolean };
    /** today's distance record and the last day's (meta/DailyDistance); an older save starts empty */
    distance: DistanceRecord;
  };
  settings: { muted: boolean; locale: 'auto' | LocaleId; catchCam: boolean; assist: boolean };
  stats: { catches: number; perfects: number; misses: number; bestStreak: number; bestRunBank: number; bestThrowCoins: number; stretchTicks: number };
  /** UPU 2: the summary's distance goals — how many are paid, and the longest throw (caught or not) */
  quest: { done: number; bestM: number };
  /** a RUN_SUMMARY has been shown: the next one is not the first flight any more */
  summarySeen: boolean;
}

export function defaultSave(): SaveV1 {
  return {
    v: 2, growth: newGrowth(), coins: 0, bestM: 0, relics: [],
    upgrades: { arm: 0, twist: 0, aerofoil: 0, grip: 0, snag: 0, counterweight: 0 },
    models: { owned: [DEFAULT_MODEL], equipped: DEFAULT_MODEL },
    trails: { owned: [DEFAULT_TRAIL], equipped: DEFAULT_TRAIL },
    tailwindThrowsLeft: 0, throwsTotal: 0, runsTotal: 0, hintsSeen: [], codex: [],
    items: { owned: [], equipped: null, swap: false }, carryItems: [], bestTier: 0,
    lastVisitMs: null, offlinePending: 0,
    orders: { day: null, active: [], rerolledToday: false },
    daily: { lastBasketDay: null, loginStreak: 0, lastSeenDay: null, dailyRunDay: null, windGoal: { day: null, progress: 0, done: false }, distance: newDistanceRecord() },
    settings: { muted: false, locale: 'auto', catchCam: true, assist: false },
    stats: { catches: 0, perfects: 0, misses: 0, bestStreak: 0, bestRunBank: 0, bestThrowCoins: 0, stretchTicks: 0 },
    quest: { done: 0, bestM: 0 },
    summarySeen: false,
  };
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const obj = (x: unknown): Obj => (isObj(x) ? x : {});
/** finite number, clamped; integer when `int` */
function num(x: unknown, def: number, min: number, max: number, int = true): number {
  if (typeof x !== 'number' || !Number.isFinite(x)) return def;
  const v = Math.min(max, Math.max(min, x));
  return int ? Math.floor(v) : v;
}
const bool = (x: unknown, def: boolean): boolean => (typeof x === 'boolean' ? x : def);
/** unique members of `allowed`, in first-seen order */
function idList<T extends string>(x: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(x)) return [];
  const out: T[] = [];
  for (const v of x) if (typeof v === 'string' && (allowed as readonly string[]).includes(v) && !out.includes(v as T)) out.push(v as T);
  return out;
}
const day = (x: unknown): string | null => (typeof x === 'string' ? parseDayKey(x) : null);
const BIG = 1e15; // coins etc. stay exact integers in a double

/** Bring an older (or version-less) save to the v1 shape. Unknown future versions keep only what v1 understands. */
export function migrate(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const v = raw['v'];
  if (v === SAVE_VERSION) return raw;
  // v0 / v1 / missing version: same field names, nothing to rename — sanitize keeps what is valid and fills `growth`
  return { ...raw, v: SAVE_VERSION };
}

/** Turn anything into a valid SaveV1 (types, clamps, unknown ids dropped, equipped ∈ owned). Never throws. */
export function sanitize(input: unknown): SaveV1 {
  const d = defaultSave();
  const o = obj(input);
  const up = obj(o['upgrades']);
  const upgrades = { ...d.upgrades };
  for (const id of UPGRADE_IDS) upgrades[id] = num(up[id], 0, 0, UPGRADE_MAX[id]);
  const relics = idList(o['relics'], RELIC_IDS);

  const m = obj(o['models']);
  const modelsOwned = idList(m['owned'], MODEL_IDS);
  if (!modelsOwned.includes(DEFAULT_MODEL)) modelsOwned.unshift(DEFAULT_MODEL);
  const mEq = m['equipped'];
  const modelEquipped = typeof mEq === 'string' && (modelsOwned as string[]).includes(mEq) ? (mEq as ModelId) : DEFAULT_MODEL;

  const tr = obj(o['trails']);
  const trailsOwned = idList(tr['owned'], TRAIL_IDS);
  if (!trailsOwned.includes(DEFAULT_TRAIL)) trailsOwned.unshift(DEFAULT_TRAIL);
  const tEq = tr['equipped'];
  const trailEquipped = typeof tEq === 'string' && (trailsOwned as string[]).includes(tEq) ? (tEq as TrailId) : DEFAULT_TRAIL;

  const it = obj(o['items']);
  // E24: unlocks of retired items carry over to their replacements (data/items RETIRED_ITEMS)
  const itemsOwned = idList(Array.isArray(it['owned']) ? it['owned'].map(migrateItemId) : [], ITEM_IDS);
  const iEq = migrateItemId(it['equipped']);
  const itemEquipped: ItemId | null = iEq && itemsOwned.includes(iEq) ? iEq : null;

  // E25: duplicates are fine (two rockets), more than a queue's worth is not
  const carryItems = (Array.isArray(o['carryItems']) ? o['carryItems'] : []).map(migrateItemId).filter((i): i is ItemId => i !== null).slice(0, ITEMS.queueMax);

  const ord = obj(o['orders']);
  const active: OrderState[] = [];
  if (Array.isArray(ord['active'])) {
    for (const a of ord['active'].slice(0, 8)) {
      if (!isObj(a) || typeof a['id'] !== 'string' || !a['id'] || a['id'].length > 64) continue;
      active.push({ id: a['id'], progress: num(a['progress'], 0, 0, BIG, false), done: bool(a['done'], false), claimed: bool(a['claimed'], false) });
    }
  }
  const da = obj(o['daily']);
  const wg = obj(da['windGoal']);
  const di = obj(da['distance']);
  const se = obj(o['settings']);
  const loc = se['locale'];
  const st = obj(o['stats']);
  const qu = obj(o['quest']);
  const gr = obj(o['growth']);
  const pk = obj(gr['perks']);
  const growth = newGrowth();
  growth.level = num(gr['level'], 1, 1, XP.maxLevel);
  growth.xp = num(gr['xp'], 0, 0, xpToNext(growth.level));
  growth.gems = num(gr['gems'], 0, 0, BIG);
  for (const id of PERK_IDS) growth.perks[id] = num(pk[id], 0, 0, PERKS[id].prices.length);
  return {
    v: 2,
    growth,
    coins: num(o['coins'], 0, 0, BIG),
    bestM: num(o['bestM'], 0, 0, 1e7, false),
    relics,
    upgrades,
    models: { owned: modelsOwned, equipped: modelEquipped },
    trails: { owned: trailsOwned, equipped: trailEquipped },
    tailwindThrowsLeft: num(o['tailwindThrowsLeft'], 0, 0, TAILWIND_MAX_THROWS),
    throwsTotal: num(o['throwsTotal'], 0, 0, BIG),
    runsTotal: num(o['runsTotal'], 0, 0, BIG),
    hintsSeen: idList(o['hintsSeen'], HINT_IDS),
    codex: [...new Set<CodexId>([...idList(o['codex'], CODEX_IDS.filter((id) => id !== 'mystery')), ...relics])],
    items: { owned: itemsOwned, equipped: itemEquipped, swap: bool(it['swap'], false) },
    carryItems,
    bestTier: num(o['bestTier'], 0, 0, TIERS.length - 1),
    lastVisitMs: num(o['lastVisitMs'], 0, 0, BIG) || null,
    offlinePending: num(o['offlinePending'], 0, 0, BIG),
    orders: { day: day(ord['day']), active, rerolledToday: bool(ord['rerolledToday'], false) },
    daily: {
      lastBasketDay: day(da['lastBasketDay']), loginStreak: num(da['loginStreak'], 0, 0, 10000), lastSeenDay: day(da['lastSeenDay']),
      dailyRunDay: day(da['dailyRunDay']),
      windGoal: { day: day(wg['day']), progress: num(wg['progress'], 0, 0, 1000), done: bool(wg['done'], false) },
      distance: { day: day(di['day']), bestM: num(di['bestM'], 0, 0, 1e7, false), prevDay: day(di['prevDay']), prevM: num(di['prevM'], 0, 0, 1e7, false) },
    },
    settings: {
      muted: bool(se['muted'], d.settings.muted),
      locale: loc === 'auto' || (typeof loc === 'string' && (LOCALE_IDS as readonly string[]).includes(loc)) ? (loc as 'auto' | LocaleId) : 'auto',
      catchCam: bool(se['catchCam'], d.settings.catchCam),
      assist: bool(se['assist'], d.settings.assist),
    },
    stats: {
      catches: num(st['catches'], 0, 0, BIG), perfects: num(st['perfects'], 0, 0, BIG), misses: num(st['misses'], 0, 0, BIG),
      bestStreak: num(st['bestStreak'], 0, 0, BIG), bestRunBank: num(st['bestRunBank'], 0, 0, BIG), bestThrowCoins: num(st['bestThrowCoins'], 0, 0, BIG), stretchTicks: num(st['stretchTicks'], 0, 0, BIG),
    },
    quest: { done: num(qu['done'], 0, 0, QUESTS.length), bestM: num(qu['bestM'], 0, 0, 1e7) },
    // an older save with a run behind it has had its first flight
    summarySeen: typeof o['summarySeen'] === 'boolean' ? o['summarySeen'] : num(o['runsTotal'], 0, 0, BIG) > 0,
  };
}

/** Parse stored text into a SaveV1: corrupt or missing → defaults (never throws to the player). */
export function parseSave(text: string | null | undefined): SaveV1 {
  if (text == null || text === '') return defaultSave();
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return defaultSave(); }
  return sanitize(migrate(raw));
}
