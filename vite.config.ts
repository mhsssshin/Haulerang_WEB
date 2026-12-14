// AGENTS §2: relative paths, no inlined assets, no sourcemaps, ES2019 output.
// (a config file needs a default export; src/ modules use named exports only, AGENTS §4)
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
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
