// Pip's one-liners at the moment of a purchase (UPU benchmark 3, item 1): two per card family, shown in turn.
import type { LocaleKey } from './locales';

export type QuipFamily = 'upgrade' | 'model' | 'item' | 'perk';
export const QUIPS: Readonly<Record<QuipFamily, readonly LocaleKey[]>> = {
  upgrade: ['quip.upgrade1', 'quip.upgrade2'],
  model: ['quip.model1', 'quip.model2'],
  item: ['quip.item1', 'quip.item2'],
  perk: ['quip.perk1', 'quip.perk2'],
};
/** the n-th purchase of a visit takes the next line of its family */
export function quipFor(family: QuipFamily, count: number): LocaleKey {
  const list = QUIPS[family];
  return list[count % list.length] ?? 'quip.upgrade1';
}
