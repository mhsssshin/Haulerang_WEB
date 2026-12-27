// UI fonts (OFL, subset by scripts/art/fonts.py, licences in src/assets/fonts): Fredoka for Latin and digits and Jua for
// Hangul, each in its own chunk (Hangul fetched only for Korean) so neither sits on the cold-load path (E25). A font that
// fails to load leaves the system font; canvas and DOM text pick a face up when it lands.

export const FONT = 'HaulLatin, HaulKo, system-ui, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

async function add(family: string, url: string, weight: string): Promise<void> {
  try { document.fonts.add(await new FontFace(family, `url(${url})`, { weight }).load()); } catch { /* keep the fallback */ }
}
let latin: Promise<void> | null = null;
export function loadLatin(): Promise<void> {
  latin ??= import('./fontLatin').then((m) => add('HaulLatin', m.default, '400 900'), () => undefined);
  return latin;
}

let ko: Promise<void> | null = null;
export function loadKorean(): Promise<void> {
  ko ??= import('./fontKo').then((m) => add('HaulKo', m.default, '400 900'), () => undefined);
  return ko;
}
