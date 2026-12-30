// Paints a card with its category (data/categories): CSS variables for border / tile / text, and the mark + name tag.
import { CATEGORIES, type CategoryId } from '../game/data/categories';
import { t } from '../game/data/locales';
import type { LocaleId } from '../game/data/ids';

export function paintCategory(card: HTMLElement, id: CategoryId): void {
  const c = CATEGORIES[id];
  card.dataset['cat'] = id;
  card.style.setProperty('--cat', c.main);
  card.style.setProperty('--cat-soft', c.soft);
  card.style.setProperty('--cat-dark', c.dark);
}

export function categoryTag(locale: LocaleId, id: CategoryId): HTMLElement {
  const c = CATEGORIES[id], e = document.createElement('span');
  e.className = 'hr-cat';
  e.textContent = `${c.mark} ${t(locale, c.nameKey)}`;
  return e;
}
