// Boot screen (index.html #boot): painted by the HTML itself, before any script has arrived. Its bar moves by CSS
// transforms only, so it keeps moving while the main thread parses or decodes. Here: fill it up, fade, remove.
const FILL_MS = 180, FADE_MS = 240;

export function finishBoot(doc: Document = document): void {
  const boot = doc.getElementById('boot');
  if (!boot) return;
  boot.style.pointerEvents = 'none'; // the READY screen below is live already: the first press must reach it
  for (const el of Array.from(boot.querySelectorAll<HTMLElement>('.bt-move'))) {
    const now = getComputedStyle(el).transform;
    el.style.animation = 'none'; el.style.transform = now;
    void el.offsetWidth; // commit the frozen position, so the last stretch is a transition and not a jump
    el.style.transition = `transform ${FILL_MS}ms ease-out`; el.style.transform = 'translateX(0)';
  }
  boot.style.transition = `opacity ${FADE_MS}ms ease-in ${FILL_MS}ms`; boot.style.opacity = '0';
  window.setTimeout(() => boot.remove(), FILL_MS + FADE_MS);
}
