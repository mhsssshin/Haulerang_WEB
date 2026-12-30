// UPU benchmark 3, item 3: three card colours by category, and the "now → next" numbers.
import { test, eq, assert } from './lib/t';
import { CATEGORIES, UPGRADE_CATEGORY, PERK_CATEGORY } from '../src/game/data/categories';
import { UPGRADE_IDS, UPGRADE_MAX } from '../src/game/data/ids';
import { PERK_IDS } from '../src/game/data/progression';
import { previewValue } from '../src/game/meta/PreviewFmt';
import { upgradePreview } from '../src/game/meta/Shop';
import { t, type LocaleKey } from '../src/game/data/locales';

const line = (id: (typeof UPGRADE_IDS)[number], level: number): string => {
  const pv = upgradePreview(id, level), a = previewValue(pv.stat, pv.now);
  return pv.next === null ? t('en', `stat.${pv.stat}.max` as LocaleKey, { a }) : t('en', `stat.${pv.stat}` as LocaleKey, { a, b: previewValue(pv.stat, pv.next) });
};

test('cards: two upgrades in each of three colours; every category has a mark and an EN / KO name; perks use all three', () => {
  const ids = Object.keys(CATEGORIES) as Array<keyof typeof CATEGORIES>;
  eq(ids.map((c) => UPGRADE_IDS.filter((u) => UPGRADE_CATEGORY[u] === c)), [['arm', 'twist'], ['aerofoil', 'grip'], ['snag', 'counterweight']]);
  eq(new Set(ids.map((c) => CATEGORIES[c].main)).size, 3);
  eq(new Set(ids.map((c) => CATEGORIES[c].mark)).size, 3);
  for (const c of ids) for (const loc of ['en', 'ko'] as const) assert(t(loc, CATEGORIES[c].nameKey).length > 0, `${loc} ${c}`);
  eq(new Set(PERK_IDS.map((p) => PERK_CATEGORY[p])).size, 3);
});

test('cards: "now → next" in metres or x-multipliers, MAX at the last level', () => {
  eq(line('arm', 0), 'Speed 30 → 38 m/s');
  eq(line('twist', 0), 'Spin time x1.00 → x1.25');
  eq(line('aerofoil', 0), 'Lift x1.00 → x1.05');
  eq(line('grip', 0), 'Reach 9.0 → 9.6 m');
  eq(line('snag', 0), 'Snag 4.2 → 5.1 m');
  eq(line('counterweight', 0), 'Item weight x1.00 → x0.92');
  for (const id of UPGRADE_IDS) assert(line(id, UPGRADE_MAX[id]).endsWith('MAX'), line(id, UPGRADE_MAX[id]));
});
