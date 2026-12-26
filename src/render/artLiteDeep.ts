// Reduced art for biomes 3–6 (IMPROVEMENTS A3): out of the entry chunk, fetched right after the first frame and installed
// between flights unless the full set (artFull.ts) is already in. The single-file release inlines it behind the game
// script (scripts/zip_release.mjs), so keep one default export.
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

const deep: Readonly<Record<string, string>> = { far3, mid3, ground3, far4, mid4, ground4, far5, mid5, ground5, far6, mid6 };
export default deep;
