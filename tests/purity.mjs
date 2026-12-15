// Sim purity (AGENTS §3, TEST_PLAN §2.1): nothing under src/game/sim/ may reach the DOM, the clock, randomness or the
// SDK. Returns the offending lines; `node tests/purity.mjs <dir>` checks another folder (used to prove the check).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const FORBIDDEN = /Math\.random|\bDate\b|performance\.now|\bwindow\b|\bdocument\b|setTimeout|setInterval|requestAnimationFrame|CrazyGames/;

export function purityViolations(dir = 'src/game/sim') {
  const out = [];
  if (!existsSync(dir)) return out;
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|js|mjs)$/.test(name)) continue;
      // block comments are blanked (keeping line breaks, so line numbers stay right)
      const text = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
      text.split(/\r?\n/).forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, ''); // comments may name what is forbidden
        if (FORBIDDEN.test(code)) out.push(`${p}:${i + 1}: ${line.trim()}`);
      });
    }
  };
  walk(dir);
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('purity.mjs')) {
  const v = purityViolations(process.argv[2]);
  if (v.length) { console.error('sim purity FAILED:\n' + v.join('\n')); process.exit(1); }
  console.log('sim purity OK');
}
