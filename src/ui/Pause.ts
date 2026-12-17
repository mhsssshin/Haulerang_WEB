// Pause (T13): the pause button (always on during play) and the PAUSED overlay (Resume / Settings). KeyP and the
// button toggle it; a hidden tab only freezes the loop (main.ts) — the platform reports blur itself (AGENTS §6).
import { t, type LocaleKey } from '../game/data/locales';
import type { LocaleId } from '../game/data/ids';
import { domButton, domEl } from './dom';
import { icon } from './icons';

const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="55%" height="55%" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2" fill="currentColor"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" fill="currentColor"/></svg>';

export interface PauseActions { toggle(): void; resume(): void; settings(): void }

export class Pause {
  readonly button: HTMLButtonElement;
  private overlay: HTMLElement | null = null;
  constructor(private readonly root: HTMLElement, public locale: LocaleId, private readonly act: PauseActions, private readonly mobile = false) {
    const b = domButton('hr-round', '', 'pauseBtn', () => act.toggle());
    b.innerHTML = PAUSE_ICON;
    root.appendChild(b);
    this.button = b;
    this.label();
  }
  private tr(k: LocaleKey): string { return t(this.locale, k); }
  label(): void { this.button.setAttribute('aria-label', this.tr('ui.pause')); this.button.title = this.tr('ui.pause'); }

  show(): void {
    this.hide();
    const p = domEl('div', 'hr-panel'); p.id = 'pausePanel';
    p.appendChild(domEl('h2', undefined, this.tr('hud.paused')));
    // the controls, always one press away (the coach only covers the first throws)
    const how = domEl('div', 'hr-how'); how.id = 'howTo';
    for (const [n, ic, step, text] of [[1, 'hold', 'coach.step.hold', this.mobile ? 'coach.holdSub.mobile' : 'coach.holdSub.desktop'], [2, 'release', 'coach.step.release', 'coach.releaseSub'], [3, 'grip', 'coach.step.catch', 'tip.noTap']] as const) {
      const c = domEl('div', 'hr-howstep'); c.appendChild(icon(ic, 'hr-ico hr-ictile'));
      c.appendChild(domEl('b', undefined, `${n}. ${this.tr(step)}`)); c.appendChild(domEl('span', 'hr-cap', this.tr(text)));
      how.appendChild(c);
    }
    p.appendChild(domEl('div', 'hr-howtitle', this.tr('how.title'))); p.appendChild(how);
    const r = domEl('div', 'hr-btnrow');
    r.appendChild(domButton('hr-btn', this.tr('btn.resume'), 'btnResume', () => this.act.resume()));
    r.appendChild(domButton('hr-btn alt', this.tr('btn.settings'), 'btnSettings', () => this.act.settings()));
    p.appendChild(r);
    this.root.appendChild(p);
    this.overlay = p;
  }
  hide(): void { this.overlay?.remove(); this.overlay = null; }
  get shown(): boolean { return this.overlay !== null; }
}
