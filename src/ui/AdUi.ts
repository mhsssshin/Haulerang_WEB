// Ad UI pieces (AGENTS §6): the blocking spinner, toasts, and the rewarded button — video icon + "Ad" + reward
// text, the same class (size, font, colour) as its non-ad alternative, disabled with a note when ads are off.
import { domButton, domEl } from './dom';

const VIDEO_ICON = '<svg viewBox="0 0 24 24" width="1.1em" height="1.1em" aria-hidden="true" style="vertical-align:-0.18em"><rect x="2" y="5" width="15" height="14" rx="3" fill="currentColor"/><path d="M17 10.5l5-3v9l-5-3z" fill="currentColor"/><path d="M8 9l4.5 3L8 15z" fill="#fff8e8"/></svg>';

export function adButton(cls: string, adLabel: string, reward: string, id: string, fn: () => void, disabled: boolean): HTMLButtonElement {
  const b = domButton(cls, '', id, fn, disabled);
  b.innerHTML = `${VIDEO_ICON} <span class="hr-adtag">${adLabel}</span> `;
  b.appendChild(document.createTextNode(reward));
  b.dataset['ad'] = '1';
  return b;
}

export class AdUi {
  private spinner: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;
  constructor(private readonly root: HTMLElement) {}

  /** full-stage blocker from request until the ad is done (input blocked) */
  setBusy(on: boolean): void {
    if (on && !this.spinner) {
      const s = domEl('div', 'hr-spin'); s.id = 'adSpinner';
      s.appendChild(domEl('div', 'hr-spin-wheel'));
      for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) s.addEventListener(ev, (e) => { e.stopPropagation(); e.preventDefault(); });
      this.root.appendChild(s); this.spinner = s;
    } else if (!on && this.spinner) { this.spinner.remove(); this.spinner = null; }
  }
  toast(text: string): void {
    this.toastEl?.remove();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    const t = domEl('div', 'hr-toast', text); t.id = 'toast'; t.setAttribute('role', 'status');
    this.root.appendChild(t); this.toastEl = t;
    this.toastTimer = window.setTimeout(() => { t.remove(); if (this.toastEl === t) this.toastEl = null; }, 2600);
  }
}
