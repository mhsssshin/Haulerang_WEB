// Settings (T13, PRD §13): sound, catch cam, catch assist, language (auto / English / 한국어). Every change is
// written to the save at once. The SDK's muteAudio still wins over the sound toggle (AudioManager).
import { t, type LocaleKey } from '../game/data/locales';
import type { LocaleId } from '../game/data/ids';
import type { SaveV1 } from '../core/saveSchema';
import { domButton, domEl } from './dom';

export type SettingKey = 'muted' | 'catchCam' | 'assist';
export interface SettingsActions { toggle(k: SettingKey): void; language(l: SaveV1['settings']['locale']): void; back(): void }

export class Settings {
  private el: HTMLElement | null = null;
  constructor(private readonly root: HTMLElement, public locale: LocaleId, private readonly save: SaveV1, private readonly act: SettingsActions) {}
  private tr(k: LocaleKey): string { return t(this.locale, k); }

  show(): void {
    this.hide();
    const s = this.save.settings;
    const p = domEl('div', 'hr-panel'); p.id = 'settingsPanel';
    p.appendChild(domEl('h2', undefined, this.tr('btn.settings')));
    const rows = domEl('div', 'hr-set');
    const toggle = (k: SettingKey, label: LocaleKey, on: boolean): void => {
      rows.appendChild(domEl('span', undefined, this.tr(label)));
      const b = domButton(`hr-tog${on ? ' on' : ''}`, this.tr(on ? 'set.on' : 'set.off'), `set_${k}`, () => { this.act.toggle(k); this.show(); });
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      rows.appendChild(b);
    };
    toggle('muted', 'set.sound', !s.muted);
    toggle('catchCam', 'set.catchCam', s.catchCam);
    toggle('assist', 'set.assist', s.assist);
    rows.appendChild(domEl('span', undefined, this.tr('set.language')));
    const langs = domEl('div', 'hr-langs');
    for (const [id, key] of [['auto', 'set.langAuto'], ['en', 'set.langEn'], ['ko', 'set.langKo']] as const) {
      langs.appendChild(domButton(`hr-tog${s.locale === id ? ' on' : ''}`, this.tr(key), `lang_${id}`, () => { this.act.language(id); }));
    }
    rows.appendChild(langs);
    p.appendChild(rows);
    const r = domEl('div', 'hr-btnrow');
    r.appendChild(domButton('hr-btn', this.tr('btn.back'), 'btnSettingsBack', () => this.act.back()));
    p.appendChild(r);
    this.root.appendChild(p);
    this.el = p;
  }
  hide(): void { this.el?.remove(); this.el = null; }
  get shown(): boolean { return this.el !== null; }
}
