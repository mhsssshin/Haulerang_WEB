// The look of the buy cue (meta/BuyCue) and of the moment of buying: a red dot, a white pointing finger and a tag on
// the card; a short sparkle pop and Pip's one-liner after the purchase. DOM + CSS only (index.html .hr-evolve …).
import { domEl as el } from './dom';
import { icon } from './icons';

/** hang the "tap to evolve" signal on a card; nothing in it takes the pointer */
export function markCue(card: HTMLElement, label: string): void {
  card.classList.add('hr-evolve');
  const tag = el('span', 'hr-evo'); tag.appendChild(el('i', 'hr-evodot')); tag.appendChild(document.createTextNode(label));
  card.appendChild(tag);
  card.appendChild(icon('finger', 'hr-finger'));
}

export const POP_MS = 800;
export const QUIP_MS = 2200;

/** call after the panel was rebuilt: pops the bought card and says the line */
export function celebrate(root: HTMLElement, cardId: string, line: string): void {
  const card = document.getElementById(cardId);
  if (card) {
    card.classList.add('hr-equip');
    const burst = el('span', 'hr-burst'); burst.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 8; i++) { const s = el('i'); s.style.setProperty('--a', `${i * 45}deg`); burst.appendChild(s); }
    card.appendChild(burst);
    window.setTimeout(() => { burst.remove(); card.classList.remove('hr-equip'); }, POP_MS);
  }
  document.getElementById('buyQuip')?.remove();
  const q = el('div', 'hr-quip', line); q.id = 'buyQuip';
  root.appendChild(q);
  window.setTimeout(() => q.remove(), QUIP_MS);
}
