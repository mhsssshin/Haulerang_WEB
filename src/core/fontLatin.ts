// Latin subset as its own chunk (see fonts.ts): off the cold-load path (E25), it lands ~0.1 s after the entry chunk while
// the boot screen still covers the game. One default export: scripts/zip_release.mjs inlines lazy chunks that way.
import url from '../assets/fonts/latin.woff2?inline';

const latin: string = url;
export default latin;
