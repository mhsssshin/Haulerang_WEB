// The painted art at full size (scripts/art, ADR 0002) as data URIs, in its own chunk: main.ts fetches it after the first
// frame. The single-file release inlines this chunk behind the game script (scripts/zip_release.mjs), so keep one default export.
import sprites from '../assets/sprites.webp?inline';
import far1 from '../assets/far1.webp?inline';
import mid1 from '../assets/mid1.webp?inline';
import ground1 from '../assets/ground1.webp?inline';
import far2 from '../assets/far2.webp?inline';
import mid2 from '../assets/mid2.webp?inline';
import ground2 from '../assets/ground2.webp?inline';
import far3 from '../assets/far3.webp?inline';
import mid3 from '../assets/mid3.webp?inline';
import ground3 from '../assets/ground3.webp?inline';
import far4 from '../assets/far4.webp?inline';
import mid4 from '../assets/mid4.webp?inline';
import ground4 from '../assets/ground4.webp?inline';
import far5 from '../assets/far5.webp?inline';
import mid5 from '../assets/mid5.webp?inline';
import ground5 from '../assets/ground5.webp?inline';
import far6 from '../assets/far6.webp?inline';
import mid6 from '../assets/mid6.webp?inline';

const full: Readonly<Record<string, string>> = {
  sprites, far1, mid1, ground1, far2, mid2,
  ground2, far3, mid3, ground3, far4, mid4,
  ground4, far5, mid5, ground5, far6, mid6,
};
export default full;
