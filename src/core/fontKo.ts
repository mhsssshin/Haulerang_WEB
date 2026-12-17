// Hangul subset as its own chunk (see fonts.ts). One default export: scripts/zip_release.mjs inlines lazy chunks that way.
import url from '../assets/fonts/ko.woff2?inline';

const ko: string = url;
export default ko;
