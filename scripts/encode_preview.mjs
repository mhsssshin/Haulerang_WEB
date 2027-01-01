// npm run preview_video (step 2 of 2): store_assets/.frames/<seg>/ (scripts/record_store.mjs video) → the two preview
// videos, then the self-checks (STORE_ASSETS_PLAN §3; docs.crazygames.com/requirements/game-covers):
//   preview_landscape_1920x1080.mp4 — one frame of the landscape cover, then live gameplay from the first throw
//   preview_portrait_1080x1620.mp4  — one frame of the portrait cover, then the full game (1080×608) over a follow-cam
//                                     crop of the same tick (1080×1012): live everywhere, no still backdrop, no black bars
// H.264 yuv420p, CRF 16, no audio stream (-an), +faststart, 30 fps. ffmpeg: $FFMPEG, else `ffmpeg` on PATH, else the
// binary of the Python package imageio-ffmpeg (dev tooling, AGENTS §2).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, renameSync } from 'node:fs';

const OUT = 'store_assets';
const FR = `${OUT}/.frames`;
const SEGS = ['hook', 'catch', 'workshop', 'miss', 'relic'];
const XF = 0.3;            // default cross-fade between segments (s)
const CUT_XF = 0.1;        // the previews cut fast: a 3-frame dissolve
const GAMEPLAY_MAX = 18;   // s; the cover is a single frame on top (CrazyGames: 15–20 s)

export function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return 'ffmpeg';
  const py = spawnSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' });
  if (py.status === 0 && py.stdout.trim()) return py.stdout.trim();
  throw new Error('ffmpeg not found: set FFMPEG, put ffmpeg on PATH, or `pip install imageio-ffmpeg`');
}

/** probe with ffmpeg alone (no ffprobe in imageio-ffmpeg): duration s, WxH, audio stream present, pixel format + range */
export function parseProbe(stderr) {
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr);
  const v = /Stream #\S+.*Video: .*?, (\d{2,5})x(\d{2,5})/.exec(stderr);
  const fmt = /Video: [^\n]*?, (yuv\w+)\(([a-z\/]+)/.exec(stderr);
  return {
    duration: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : NaN,
    width: v ? Number(v[1]) : 0, height: v ? Number(v[2]) : 0,
    audio: /Stream #\S+.*Audio:/.test(stderr),
    pixFmt: fmt ? fmt[1] : '',
    range: fmt ? fmt[2].split('/')[0] : '',
  };
}
export const probe = (ff, file) => parseProbe(spawnSync(ff, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr);
/** SSIM of the video's first frame against a still, compared in RGB so a YUV range difference is not counted as an error.
 *  Re-encoding the same cover scores ≈ 0.93–0.95 here (chroma is subsampled), a different frame of the game scores far lower. */
export const SSIM_MIN = 0.9;
export function firstFrameSsim(ff, video, still) {
  const r = spawnSync(ff, ['-hide_banner', '-i', video, '-i', still, '-filter_complex', '[0:v]trim=end_frame=1,setpts=PTS-STARTPTS,format=rgb24[a];[1:v]format=rgb24[b];[a][b]ssim', '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /SSIM .*All:([\d.]+)/.exec(r.stderr);
  return m ? Number(m[1]) : 0;
}

/** CrazyGames only accepts limited-range H.264: re-encode the finished file yuvj420p(pc) → yuv420p(tv), same size/fps */
export function normalizeRange(ff, file) {
  const tmp = file.replace(/\.mp4$/, '.tv.mp4');
  execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-i', file,
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-color_range', 'tv', '-colorspace', 'bt470bg', '-r', '30', '-an', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  renameSync(tmp, file);
  return file;
}

/** filter graph: segments cross-faded (each trimmed so the gameplay ≤ GAMEPLAY_MAX), as [g] */
export function gameplayGraph(counts, firstInput, xf = XF, label = (i) => `${firstInput + i}:v`) {
  const lens = counts.map((n) => n / 30);
  const budget = GAMEPLAY_MAX;
  let total = lens.reduce((a, b) => a + b, 0) - xf * (lens.length - 1);
  // trim the longest segment(s) evenly if over budget
  const cut = Math.max(0, total - budget);
  const trimmed = lens.map((l) => Math.max(1.2, l - cut * (l / lens.reduce((a, b) => a + b, 0))));
  total = trimmed.reduce((a, b) => a + b, 0) - xf * (trimmed.length - 1);
  // frames are full-range JPEG: convert to the limited range the portal requires, once
  const parts = trimmed.map((l, i) => `[${label(i)}]trim=duration=${l.toFixed(3)},setpts=PTS-STARTPTS,scale=in_range=full:out_range=tv,format=yuv420p,setsar=1,settb=AVTB,fps=30[s${i}]`);
  let prev = 's0', off = trimmed[0] ?? 0;
  for (let i = 1; i < trimmed.length; i++) {
    const o = off - xf;
    parts.push(`[${prev}][s${i}]xfade=transition=fade:duration=${xf}:offset=${o.toFixed(3)}[x${i}]`);
    prev = `x${i}`; off = o + (trimmed[i] ?? 0);
  }
  parts.push(`[${prev}]null[g]`);
  return { graph: parts.join(';'), seconds: total, lastStart: total - (trimmed.at(-1) ?? 0) };
}

function encode(ff, mode) {
  const counts = SEGS.map((s) => readdirSync(`${FR}/${s}`).filter((f) => /^f\d+\.jpg$/.test(f)).length);
  const landscape = mode === 'landscape';
  const inputs = SEGS.flatMap((s) => (landscape ? ['f'] : ['f', 'p']).flatMap((k) => ['-framerate', '30', '-i', `${FR}/${s}/${k}%04d.jpg`]));
  const cover = landscape ? `${OUT}/cover_landscape_1920x1080.png` : `${OUT}/src/cover_portrait_1080x1620.png`;
  const out = landscape ? `${OUT}/preview_landscape_1920x1080.mp4` : `${OUT}/preview_portrait_1080x1620.mp4`;
  // portrait: stack the two shots of each tick before the cross-fades
  const stacks = landscape ? '' : SEGS.map((_, i) => `[${1 + 2 * i}:v]scale=1080:608:flags=lanczos[a${i}];[${2 + 2 * i}:v]scale=1080:1012:flags=lanczos[b${i}];[a${i}][b${i}]vstack[st${i}];`).join('');
  const { graph } = gameplayGraph(counts, 1, CUT_XF, landscape ? undefined : (i) => `st${i}`);
  // first frame = the cover (portal requirement), one frame only so the throw starts at once
  const tail = `[0:v]trim=end_frame=1,setpts=PTS-STARTPTS,scale=out_range=tv,format=yuv420p,setsar=1,settb=AVTB,fps=30[c];[c][g]concat=n=2:v=1:a=0[v]`;
  const args = ['-hide_banner', '-loglevel', 'error', '-y',
    '-loop', '1', '-framerate', '30', '-t', '1', '-i', cover,
    ...inputs,
    '-filter_complex', `${stacks}${graph};${tail}`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt470bg', '-r', '30', '-an', '-movflags', '+faststart', out];
  execFileSync(ff, args, { stdio: 'inherit' });
  if (probe(ff, out).range === 'pc') normalizeRange(ff, out);
  return { out, cover };
}

if (process.argv[1] && process.argv[1].endsWith('encode_preview.mjs')) {
  for (const s of SEGS) if (!existsSync(`${FR}/${s}/f0000.jpg`)) { console.error(`missing frames for ${s}: node scripts/record_store.mjs video ${s}`); process.exit(1); }
  const ff = findFfmpeg();
  const fails = [];
  const only = process.argv[2]; // `landscape` or `portrait`: that one alone, so the two can encode at the same time
  for (const mode of ['landscape', 'portrait'].filter((m) => !only || m === only)) {
    const { out, cover } = encode(ff, mode);
    const p = probe(ff, out);
    const mb = statSync(out).size / 1024 / 1024;
    const ssim = firstFrameSsim(ff, out, cover);
    const [w, h] = mode === 'landscape' ? [1920, 1080] : [1080, 1620];
    const ok = p.duration >= 15 && p.duration <= 20 && p.width === w && p.height === h && !p.audio && mb <= 50 && ssim >= SSIM_MIN && p.pixFmt === 'yuv420p' && p.range !== 'pc';
    if (!ok) fails.push(out);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${out}: ${p.duration.toFixed(2)} s, ${p.width}x${p.height}, ${p.pixFmt}(${p.range}), audio=${p.audio}, ${mb.toFixed(2)} MB, first-frame SSIM vs cover ${ssim.toFixed(4)}`);
  }
  if (fails.length) process.exit(1);
}
