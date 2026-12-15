// fixture: must be flagged by tests/purity.mjs
export const roll = () => Math.random();
export const now = () => performance.now();
/** a doc comment may say window or Date */
export const host = /* inline */ () => window.location;
