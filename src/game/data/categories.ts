// Card colours (UPU benchmark 3, item 3): three fixed categories. Each card shows the colour AND the category's mark and
// name, so it still reads without colour.
import type { LocaleKey } from './locales';
import type { UpgradeId } from './ids';
import type { PerkId } from './progression';

export type CategoryId = 'throw' | 'catch' | 'haul';

export interface CategoryDef {
  nameKey: LocaleKey;
  /** shape shown beside the name */
  mark: string;
  /** border / icon ring, icon background, text */
  main: string; soft: string; dark: string;
}

export const CATEGORIES: Readonly<Record<CategoryId, CategoryDef>> = {
  /** how far it flies */
  throw: { nameKey: 'cat.throw', mark: '▲', main: '#ee7a1e', soft: '#ffe2c4', dark: '#8a3d08' },
  /** getting it back */
  catch: { nameKey: 'cat.catch', mark: '●', main: '#2f8fd8', soft: '#d6ecff', dark: '#14568a' },
  /** what it brings home */
  haul: { nameKey: 'cat.haul', mark: '■', main: '#3f9a3a', soft: '#dcf3d4', dark: '#1f6420' },
};

export const UPGRADE_CATEGORY: Readonly<Record<UpgradeId, CategoryId>> = {
  arm: 'throw', twist: 'throw', grip: 'catch', aerofoil: 'catch', snag: 'haul', counterweight: 'haul',
};

/** the gem perk cards borrow the same three colours: orange, blue, green */
export const PERK_CATEGORY: Readonly<Record<PerkId, CategoryId>> = { income: 'throw', xp: 'catch', cost: 'haul' };
