// E11: the codex panel — every entry as a card: found ones in colour with their name, the rest as black silhouettes
// ("???" and what a first find pays), the mystery "?" always locked with a hint (the E6 teaser). Opened from READY
// (a menu: gameplayStop), never requests an ad.
import { domButton as button, domEl as el } from './dom';
import { t, type LocaleKey } from '../game/data/locales';
import { CODEX, CODEX_FINDABLE, type CodexEntry } from '../game/data/codex';
import { drawItem } from '../render/Items';
import type { SaveV1 } from '../core/saveSchema';
import type { LocaleId } from '../game/data/ids';

export interface CodexActions { back(): void }

const PX = 72;
function art(e: CodexEntry, found: boolean): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = PX * 2; cv.height = PX * 2; cv.className = 'hr-cxart';
  const c = cv.getContext('2d');
  if (!c) return cv;
  c.scale(2, 2);
  if (e.draw === 'mystery') {
    c.fillStyle = '#2f2338'; c.beginPath(); c.arc(PX / 2, PX / 2, PX * 0.36, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c58cff'; c.font = `900 ${PX * 0.5}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', PX / 2, PX / 2 + 2);
    return cv;
  }
  drawItem(c, e.draw, PX / 2, PX / 2, e.draw === 'relic' ? PX * 0.22 : PX * 0.3);
  if (!found) { c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2f2338'; c.fillRect(0, 0, PX, PX); } // the silhouette
  return cv;
}

export class CodexPanel {
  readonly el: HTMLElement;
  constructor(root: HTMLElement, locale: LocaleId, s: SaveV1, act: CodexActions) {
    const tr = (k: string, p?: Record<string, string | number>): string => t(locale, k as LocaleKey, p);
    const p = el('div', 'hr-panel hr-codex'); p.id = 'codexPanel';
    const n = s.codex.length;
    p.appendChild(el('h2', undefined, tr('codex.title', { n, t: CODEX_FINDABLE })));
    const grid = el('div', 'hr-cxgrid');
    for (const e of CODEX) {
      const found = (s.codex as string[]).includes(e.id);
      const card = el('div', 'hr-cxcard' + (found ? ' found' : '') + (e.group === 'mystery' ? ' mystery' : '')); card.id = `codex_${e.id}`;
      card.appendChild(art(e, found));
      card.appendChild(el('div', 'hr-cxname', found ? tr(e.nameKey) : '???'));
      card.appendChild(el('div', 'hr-cxsub', e.group === 'mystery' ? tr('codex.mysteryHint') : found ? tr(`codex.group.${e.group}`) : tr('codex.reward', { n: e.coins })));
      grid.appendChild(card);
    }
    p.appendChild(grid);
    const r = el('div', 'hr-btnrow');
    r.appendChild(button('hr-btn', tr('btn.back'), 'btnCodexBack', () => act.back()));
    p.appendChild(r);
    root.appendChild(p);
    this.el = p;
  }
  remove(): void { this.el.remove(); }
}
