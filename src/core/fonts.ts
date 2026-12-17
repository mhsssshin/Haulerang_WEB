// UI fonts (OFL, subset by scripts/art/fonts.py, licences in src/assets/fonts): Fredoka for Latin and digits in the entry
// chunk, Jua for Hangul in its own chunk, fetched only for Korean. A font that fails to load leaves the system font.
import latin from '../assets/fonts/latin.woff2?inline';

export const FONT = 'HaulLatin, HaulKo, system-ui, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

async function add(family: string, url: string, weight: string): Promise<void> {
  try { document.fonts.add(await new FontFace(family, `url(${url})`, { weight }).load()); } catch { /* keep the fallback */ }
}
export const loadLatin = (): Promise<void> => add('HaulLatin', latin, '400 900');

let ko: Promise<void> | null = null;
export function loadKorean(): Promise<void> {
  ko ??= import('./fontKo').then((m) => add('HaulKo', m.default, '400 900'), () => undefined);
  return ko;
}
