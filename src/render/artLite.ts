// Reduced art (half size) in the entry chunk, so the first throw never waits for the full set (artFull.ts): the atlas and
// biomes 1–2 only — a throw starts at the hand in biome 1, and biome 3 is ≥ 300 m away (A3: the cold start lost ~38 KB).
// Biomes 3–6 come in artLiteDeep.ts right behind the first frame. Only main.ts imports it.
import sprites from '../assets/lite/sprites.webp?inline';
import far1 from '../assets/lite/far1.webp?inline';
import mid1 from '../assets/lite/mid1.webp?inline';
import ground1 from '../assets/lite/ground1.webp?inline';
import far2 from '../assets/lite/far2.webp?inline';
import mid2 from '../assets/lite/mid2.webp?inline';
import ground2 from '../assets/lite/ground2.webp?inline';

export const ART_LITE: Readonly<Record<string, string>> = { sprites, far1, mid1, ground1, far2, mid2, ground2 };
