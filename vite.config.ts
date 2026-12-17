// AGENTS §2: relative paths, no inlined assets, no sourcemaps, ES2019 output.
// (a config file needs a default export; src/ modules use named exports only, AGENTS §4)
// @ts-expect-error the repo carries no @types/node (dev tooling stays minimal, AGENTS §2)
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** the boot screen's pictures sit inside index.html: it must show before any other request is answered */
const bootArt = {
  name: 'boot-art',
  transformIndexHtml: { order: 'pre' as const, handler: (html: string): string => html.replace(/boot:(\w+)\.webp/g, (_m, n: string) => `data:image/webp;base64,${readFileSync(`src/assets/boot/${n}.webp`).toString('base64')}`) },
};

export default defineConfig({
  base: './',
  plugins: [bootArt],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false,
    target: 'es2019',
    // the modulepreload polyfill would add a fetch() helper to the bundle; the game has a single entry chunk
    modulePreload: { polyfill: false },
  },
  server: { port: 5173 },
});
