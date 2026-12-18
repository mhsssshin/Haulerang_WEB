// npm run release (after the build): zips dist/ into release/haulerang-web-v<version>.zip with index.html at the
// zip root and checks the CrazyGames limits (AGENTS §5/§6): relative paths only (no src="/…" or href="/…"), no
// absolute URL except the SDK script, ≤ 1,500 files, ≤ 20 MB initial download (the whole build is loaded at boot).
// Warns above our own targets (≤ 30 files, ≤ 2 MB). Pure Node (zlib), deterministic (sorted entries, fixed date).
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const DIST = 'dist';
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
/** the optional leaderboard endpoint (ADR 0004); must stay identical to LEADERBOARD_URL in src/leaderboard.ts */
const LEADERBOARD_URL = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
const ALLOWED_URLS = new Set([SDK_URL, LEADERBOARD_URL]);
const LIMITS = { files: 1500, bytes: 20 * 1024 * 1024 };
const TARGETS = { files: 30, bytes: 2 * 1024 * 1024 };

const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function listFiles(dir) {
  const out = [];
  const walk = (d) => { for (const name of readdirSync(d)) { const p = join(d, name); if (statSync(p).isDirectory()) walk(p); else out.push(p); } };
  walk(dir);
  return out.map((p) => relative(dir, p).split(sep).join('/')).sort();
}

/** errors for one text file: root-absolute paths and absolute URLs other than the SDK and the leaderboard */
export function pathProblems(name, text) {
  const errs = [];
  for (const m of text.matchAll(/\b(?:src|href)\s*=\s*["'](\/[^"']*)["']/g)) errs.push(`${name}: absolute path ${m[1]}`);
  for (const m of text.matchAll(/url\(\s*["']?(\/[^)"']*)/g)) errs.push(`${name}: absolute url(${m[1]})`);
  for (const m of text.matchAll(/https?:\/\/[^\s"'`)<>]+/g)) if (!ALLOWED_URLS.has(m[0]) && !/^https?:\/\/www\.w3\.org\//.test(m[0])) errs.push(`${name}: external URL ${m[0]}`);
  return errs;
}

/** replaces every local module <script src="./…"> with an inline <script type="module"> holding that file; the SDK tag stays */
export function inlineScripts(html, read) {
  return html.replace(/<script type="module"[^>]*\ssrc="(\.\/[^"]+)"[^>]*><\/script>/g, (_m, src) => {
    const code = read(src).replace(/<\/script/gi, '<\\/script');
    return `<script type="module">${code}</script>`;
  });
}

/** the single file: the entry script runs as soon as it has streamed in (async), and every lazy chunk it import()s sits
 *  behind it as another inline module that hands over its default export, so the game starts before the art has arrived */
export function inlineLazy(html, names, read) {
  const lazy = names.filter((n) => html.includes(`import("./${n}")`));
  if (!lazy.length) return html;
  // an async inline module may run before the rest of the page is parsed: move it from <head> to behind the stage
  const m = /<script type="module">([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('no inlined entry script');
  const boot = `<script>window.__lazy={};${JSON.stringify(lazy)}.forEach(function(n){var r,p=new Promise(function(d){r=d});p.done=r;window.__lazy[n]=p})</script>\n`;
  let entry = m[1], tail = '';
  // small chunks first: the Hangul font must not queue behind a megabyte of art
  for (const n of [...lazy].sort((a, b) => read(a).length - read(b).length)) {
    entry = entry.split(`import("./${n}")`).join(`window.__lazy[${JSON.stringify(n)}]`);
    const code = read(n).replace(/export\s*\{\s*([\w$]+) as default\s*\};?\s*$/, (_m, v) => `window.__lazy[${JSON.stringify(n)}].done({default:${v}});`);
    if (!code.includes('.done({default:')) throw new Error(`${n}: expected a single default export at the end`);
    tail += `<script type="module" async>${code.replace(/<\/script/gi, '<\\/script')}</script>\n`;
  }
  const out = html.replace(m[0], '');
  tail = `${boot}<script type="module" async>${entry}</script>\n${tail}`;
  return out.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `${tail}</body>`);
}

function zip(entries) { // entries: [{ name, data }]
  const local = [], central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(useDeflate ? 8 : 0, 8);
    h.writeUInt16LE(0, 10); h.writeUInt16LE(0x21, 12); // 1980-01-01 00:00 (deterministic)
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nameBuf.length, 26); h.writeUInt16LE(0, 28);
    local.push(h, nameBuf, body);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(useDeflate ? 8 : 0, 10);
    c.writeUInt16LE(0, 12); c.writeUInt16LE(0x21, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

if (process.argv[1] && process.argv[1].endsWith('zip_release.mjs')) {
  if (!existsSync(join(DIST, 'index.html'))) { console.error('release FAILED: dist/index.html missing (run npm run build)'); process.exit(1); }
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const names = listFiles(DIST);
  const entries = names.map((name) => ({ name, data: readFileSync(join(DIST, name)) }));
  const bytes = entries.reduce((a, e) => a + e.data.length, 0);
  const errs = [];
  for (const e of entries) if (/\.(html|css|js|json|svg)$/.test(e.name)) errs.push(...pathProblems(e.name, e.data.toString('utf8')));
  if (!names.includes('index.html')) errs.push('index.html not at the zip root');
  if (names.length > LIMITS.files) errs.push(`${names.length} files > ${LIMITS.files}`);
  if (bytes > LIMITS.bytes) errs.push(`${bytes} bytes > ${LIMITS.bytes}`);
  if (errs.length) { console.error('release FAILED:\n  ' + errs.join('\n  ')); process.exit(1); }
  mkdirSync('release', { recursive: true });
  const out = `release/haulerang-web-v${version}.zip`;
  const z = zip(entries);
  writeFileSync(out, z);
  // single-file variant (IMPROVEMENTS M6: one index.html for the portal upload): the module script inlined, same checks
  const inlined = inlineScripts(readFileSync(join(DIST, 'index.html'), 'utf8'), (src) => readFileSync(join(DIST, src.replace(/^\.\//, '')), 'utf8'));
  const single = inlineLazy(inlined, names.filter((n) => /^assets\/.*\.js$/.test(n)).map((n) => n.slice(7)), (n) => readFileSync(join(DIST, 'assets', n), 'utf8'));
  const singleErrs = pathProblems('single index.html', single);
  if (singleErrs.length || /src="\.\/assets\/|import\("\.\//.test(single)) { console.error('release FAILED (single file):\n  ' + singleErrs.join('\n  ')); process.exit(1); }
  const singleZip = zip([{ name: 'index.html', data: Buffer.from(single, 'utf8') }]);
  writeFileSync(`release/haulerang-web-v${version}-single.zip`, singleZip);
  writeFileSync('release/index.html', single);
  console.log(`release OK (single file): index.html ${(single.length / 1024).toFixed(1)} KB, ${(singleZip.length / 1024).toFixed(1)} KB zipped → release/haulerang-web-v${version}-single.zip, release/index.html`);
  const warn = [names.length > TARGETS.files ? `files ${names.length} > target ${TARGETS.files}` : '', bytes > TARGETS.bytes ? `size > target 2 MB` : ''].filter(Boolean);
  console.log(`release OK: ${names.length} files, ${(bytes / 1024).toFixed(1)} KB unpacked, ${(z.length / 1024).toFixed(1)} KB zipped, index.html at root → ${out}${warn.length ? ' (WARN ' + warn.join(', ') + ')' : ''}`);
}
