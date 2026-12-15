// The in-game sound toggle (T10): a DOM button over the canvas (crisp at DPR 1, never reaches the throw input,
// which listens on the canvas only). It shows the effective state, so it reads "muted" while the SDK mutes.
const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const WAVES = '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>';
const CROSS = '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';

export class MuteButton {
  readonly el: HTMLButtonElement;
  constructor(parent: HTMLElement, private readonly labels: { mute: string; unmute: string }, onToggle: () => void) {
    const b = document.createElement('button');
    b.id = 'muteBtn'; b.type = 'button';
    b.style.cssText = 'position:absolute;right:1.2%;bottom:2.2%;width:clamp(36px,4.2vmin*1.6,64px);aspect-ratio:1;border-radius:50%;border:3px solid #2f2338;background:#fff8e8;color:#2f2338;display:grid;place-items:center;cursor:pointer;padding:0;';
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); onToggle(); b.blur(); });
    parent.appendChild(b);
    this.el = b;
  }
  show(muted: boolean): void {
    this.el.innerHTML = `<svg viewBox="0 0 24 24" width="60%" height="60%" aria-hidden="true">${SPEAKER}${muted ? CROSS : WAVES}</svg>`;
    const label = muted ? this.labels.unmute : this.labels.mute;
    this.el.setAttribute('aria-label', label); this.el.title = label;
    this.el.dataset['muted'] = muted ? '1' : '0';
  }
}
