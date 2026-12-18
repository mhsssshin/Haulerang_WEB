// node scripts/check_store.mjs — store asset self-checks (T19, QA #23; docs.crazygames.com/requirements/game-covers):
// covers exist at the exact sizes, the cover title matches src/config.ts GAME_TITLE, 120 px thumbnails written to
// store_assets/.thumbs/ for the legibility look (👁); videos 15–20 s, exact size, no audio, ≤ 50 MB, first frame = cover
// (SSIM ≥ 0.90, compared in RGB), limited-range yuv420p as the portal requires (yuvj420p/pc is rejected). Exit 1 on any failure.
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { findFfmpeg, probe, firstFrameSsim, SSIM_MIN } from './encode_preview.mjs';

/** width/height from a PNG's IHDR */
export function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const COVERS = [['cover_landscape_1920x1080.png', 1920, 1080], ['cover_portrait_800x1200.png', 800, 1200], ['cover_square_800x800.png', 800, 800]];
const VIDEOS = [['preview_landscape_1920x1080.mp4', 1920, 1080, 'cover_landscape_1920x1080.png'], ['preview_portrait_1080x1620.mp4', 1080, 1620, 'src/cover_portrait_1080x1620.png']];

if (process.argv[1] && process.argv[1].endsWith('check_store.mjs')) {
  const fails = [];
  const title = /GAME_TITLE = '([^']+)'/.exec(readFileSync('src/config.ts', 'utf8'))?.[1];
  const coverTitle = /^TITLE = '([^']+)'/m.exec(readFileSync('scripts/art/covers.py', 'utf8'))?.[1];
  if (!title || title !== coverTitle) fails.push(`cover title "${coverTitle}" ≠ GAME_TITLE "${title}"`);
  const ff = findFfmpeg();
  mkdirSync('store_assets/.thumbs', { recursive: true });
  for (const [f, w, h] of COVERS) {
    const path = `store_assets/${f}`;
    if (!existsSync(path)) { fails.push(`${f} missing`); continue; }
    const s = pngSize(readFileSync(path));
    if (!s || s.width !== w || s.height !== h) fails.push(`${f}: ${s?.width}x${s?.height} ≠ ${w}x${h}`);
    execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-i', path, '-vf', 'scale=-1:120:flags=area', `store_assets/.thumbs/${f}`]);
    console.log(`cover ${f}: ${s?.width}x${s?.height}, ${(statSync(path).size / 1024).toFixed(0)} KB, thumb → store_assets/.thumbs/${f}`);
  }
  for (const [f, w, h, cover] of VIDEOS) {
    const path = `store_assets/${f}`;
    if (!existsSync(path)) { fails.push(`${f} missing`); continue; }
    const p = probe(ff, path), mb = statSync(path).size / 1024 / 1024, ssim = firstFrameSsim(ff, path, `store_assets/${cover}`);
    const ok = p.duration >= 15 && p.duration <= 20 && p.width === w && p.height === h && !p.audio && mb <= 50 && ssim >= SSIM_MIN && p.pixFmt === 'yuv420p' && p.range !== 'pc';
    if (!ok) fails.push(f);
    console.log(`video ${f}: ${p.duration.toFixed(2)} s, ${p.width}x${p.height}, ${p.pixFmt}(${p.range}), audio=${p.audio}, ${mb.toFixed(2)} MB, first-frame SSIM ${ssim.toFixed(4)} ${ok ? 'OK' : 'FAIL'}`);
  }
  if (fails.length) { console.error('store FAILED:\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('store OK');
}
