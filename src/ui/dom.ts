// Small DOM helpers shared by the panels: buttons never pass a press to the throw input (which listens on the
// canvas) and drop focus after a click so Space can never re-click them.
export function domEl<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
export function domButton(cls: string, label: string, id: string, fn: () => void, disabled = false): HTMLButtonElement {
  const b = domEl('button', cls, label); b.type = 'button'; b.id = id; b.disabled = disabled;
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); if (!b.disabled) fn(); });
  return b;
}
