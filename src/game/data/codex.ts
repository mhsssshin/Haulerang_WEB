// E11 (IMPROVEMENTS 2026-12-26): the silhouette codex — every kind of loot as a blank silhouette until it comes home in
// a caught haul (only what you catch is yours), relics once retrieved, and one "?" that stays locked (the E6 teaser).
// A first find pays a small one-off bonus (meta/Codex.ts; the bots pay it too, BALANCE §7j).
import type { ObjectKind } from './types';
import type { RelicId } from './ids';
import { RELIC_IDS } from './ids';

export type CodexId = 'apple' | 'pear' | 'melon' | 'gem' | 'goldenAcorn' | 'star' | 'comet' | 'planetGem' | RelicId | 'mystery';
export type CodexGroup = 'orchard' | 'sky' | 'relic' | 'mystery';
export interface CodexEntry { id: CodexId; group: CodexGroup; coins: number; nameKey: string; draw: ObjectKind | 'mystery' }

const loot = (id: Extract<CodexId, ObjectKind>, group: CodexGroup, coins: number): CodexEntry => ({ id, group, coins, nameKey: `codex.${id}`, draw: id });
export const CODEX: readonly CodexEntry[] = [
  loot('apple', 'orchard', 10), loot('pear', 'orchard', 10), loot('melon', 'orchard', 15), loot('gem', 'orchard', 20), loot('goldenAcorn', 'orchard', 25),
  loot('star', 'sky', 25), loot('comet', 'sky', 40), loot('planetGem', 'sky', 50), // E17 ④
  ...RELIC_IDS.map((r): CodexEntry => ({ id: r, group: 'relic', coins: 50, nameKey: `relic.${r}`, draw: 'relic' })),
  { id: 'mystery', group: 'mystery', coins: 0, nameKey: 'codex.mystery', draw: 'mystery' },
];
export const CODEX_IDS: readonly CodexId[] = CODEX.map((e) => e.id);
/** entries a player can find now (the mystery stays locked until E6) */
export const CODEX_FINDABLE = CODEX.filter((e) => e.group !== 'mystery').length;
/** the codex button shows from this many lifetime throws (never in the way of the first throws) */
export const CODEX_MIN_THROWS = 3;
