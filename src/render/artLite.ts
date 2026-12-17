// Reduced art (half size, deeper biomes 3/8) in the entry chunk, so the first throw never waits for the full set (artFull.ts). Only main.ts imports it.
import sprites from '../assets/lite/sprites.webp?inline';
import far1 from '../assets/lite/far1.webp?inline';
import mid1 from '../assets/lite/mid1.webp?inline';
import ground1 from '../assets/lite/ground1.webp?inline';
import far2 from '../assets/lite/far2.webp?inline';
import mid2 from '../assets/lite/mid2.webp?inline';
import ground2 from '../assets/lite/ground2.webp?inline';
import far3 from '../assets/lite/far3.webp?inline';
import mid3 from '../assets/lite/mid3.webp?inline';
import ground3 from '../assets/lite/ground3.webp?inline';
import far4 from '../assets/lite/far4.webp?inline';
import mid4 from '../assets/lite/mid4.webp?inline';
import ground4 from '../assets/lite/ground4.webp?inline';
import far5 from '../assets/lite/far5.webp?inline';
import mid5 from '../assets/lite/mid5.webp?inline';
import ground5 from '../assets/lite/ground5.webp?inline';
import far6 from '../assets/lite/far6.webp?inline';
import mid6 from '../assets/lite/mid6.webp?inline';

export const ART_LITE: Readonly<Record<string, string>> = {
  sprites, far1, mid1, ground1, far2, mid2,
  ground2, far3, mid3, ground3, far4, mid4,
  ground4, far5, mid5, ground5, far6, mid6,
};
