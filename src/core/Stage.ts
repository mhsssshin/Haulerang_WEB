// 16:9 stage (ARCHITECTURE §5): 1280×720 logical canvas letterboxed into the viewport, backing store = CSS size ×
// min(DPR, cap) so it never exceeds 2560×1440 physical pixels; follows resize, visualViewport and DPR changes;
// reports context loss/restore so offscreen caches can be rebuilt (AGENTS §5).
import { LOGICAL_W, LOGICAL_H, BACKING_MAX_W, BACKING_MAX_H } from '../config';

export interface StageLayout {
  /** CSS px of the letterboxed canvas */
  x: number; y: number; w: number; h: number;
  /** backing store size in physical px */
  bw: number; bh: number;
  /** logical px → backing px */
  scale: number;
}

/** Pure layout for a viewport of cssW×cssH at device pixel ratio `dpr`. */
export function computeLayout(cssW: number, cssH: number, dpr: number): StageLayout {
  const vw = Math.max(1, cssW), vh = Math.max(1, cssH);
  const fit = Math.min(vw / LOGICAL_W, vh / LOGICAL_H);
  const w = Math.max(1, Math.floor(LOGICAL_W * fit)), h = Math.max(1, Math.floor(LOGICAL_H * fit));
  const x = Math.floor((vw - w) / 2), y = Math.floor((vh - h) / 2);
  const ratio = Math.max(0.5, Math.min(dpr > 0 ? dpr : 1, BACKING_MAX_W / w, BACKING_MAX_H / h));
  const bw = Math.min(BACKING_MAX_W, Math.max(1, Math.round(w * ratio)));
  const bh = Math.min(BACKING_MAX_H, Math.max(1, Math.round(h * ratio)));
  return { x, y, w, h, bw, bh, scale: bw / LOGICAL_W };
}

export class Stage {
  layout: StageLayout = computeLayout(LOGICAL_W, LOGICAL_H, 1);
  onResize: (l: StageLayout) => void = () => undefined;
  onContextRestored: () => void = () => undefined;
  contextLost = false;
  readonly ctx: CanvasRenderingContext2D;
  private dprQuery: MediaQueryList | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly ui: HTMLElement | null, private readonly win: Window) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D unavailable');
    this.ctx = ctx;
    const relayout = (): void => this.resize();
    win.addEventListener('resize', relayout);
    win.visualViewport?.addEventListener('resize', relayout);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(relayout).observe(win.document.documentElement);
    canvas.addEventListener('contextlost', (e) => { e.preventDefault(); this.contextLost = true; });
    canvas.addEventListener('contextrestored', () => { this.contextLost = false; this.resize(); this.onContextRestored(); });
    this.resize();
  }

  private watchDpr(): void {
    this.dprQuery?.removeEventListener('change', this.dprChanged);
    this.dprQuery = this.win.matchMedia(`(resolution: ${this.win.devicePixelRatio}dppx)`);
    this.dprQuery.addEventListener('change', this.dprChanged);
  }
  private readonly dprChanged = (): void => { this.resize(); };

  resize(): void {
    const vv = this.win.visualViewport;
    const cssW = vv ? vv.width : this.win.innerWidth, cssH = vv ? vv.height : this.win.innerHeight;
    const l = computeLayout(cssW, cssH, this.win.devicePixelRatio || 1);
    this.layout = l;
    const st = this.canvas.style;
    st.left = `${l.x}px`; st.top = `${l.y}px`; st.width = `${l.w}px`; st.height = `${l.h}px`;
    if (this.canvas.width !== l.bw || this.canvas.height !== l.bh) { this.canvas.width = l.bw; this.canvas.height = l.bh; }
    if (this.ui) { const u = this.ui.style; u.left = `${l.x}px`; u.top = `${l.y}px`; u.width = `${l.w}px`; u.height = `${l.h}px`; u.right = 'auto'; u.bottom = 'auto'; u.fontSize = `${(l.h / LOGICAL_H) * 16}px`; }
    this.watchDpr();
    this.onResize(l);
  }

  /** Start a frame: opaque clear, logical-pixel transform (AGENTS §5: every frame starts from a cleared canvas). */
  begin(clear = '#000'): CanvasRenderingContext2D {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = clear;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.layout.scale, 0, 0, this.layout.scale, 0, 0);
    return c;
  }
}
