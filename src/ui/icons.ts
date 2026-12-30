// Flat SVG icons for the DOM panels (one outline colour, so they read at 821×462). Decorative: always next to text.
import { domEl } from './dom';

const L = 'stroke="#4a2c16" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
const ICONS = {
  arm: `<path d="M3 20c0-6 1-11 4-15l4 1-1 4c3-2 7-1 9 2 2 4 0 8-4 8z" fill="#ffb37a" ${L}/><path d="M10 10c-1 2-1 3 0 5" fill="none" ${L}/>`,
  twist: `<path d="M12 4a8 8 0 1 1-7.5 5.2" fill="none" stroke="#4a2c16" stroke-width="5" stroke-linecap="round"/><path d="M12 4a8 8 0 1 1-7.5 5.2" fill="none" stroke="#5cc8f2" stroke-width="2.4" stroke-linecap="round"/><path d="M1.5 10.5l3-6 4.5 5z" fill="#5cc8f2" ${L}/>`,
  aerofoil: `<path d="M2 17C5 8 12 4 22 4c-1 3-3 4-5 5 1 0 2 0 3-.2-1.500 2.700-3.500 3.700-6 4.200 1 .2 1.600.2 2.500 0C14 17 8 18 2 17z" fill="#fff" ${L}/><path d="M5 15c3-3 6-5 10-6" fill="none" ${L}/>`,
  grip: `<path d="M6 21v-5L3.500 11.500c-.7-1.500 1.300-2.600 2.300-1.200L7.500 12V5c0-1.700 2.500-1.700 2.500 0V3.700c0-1.700 2.600-1.700 2.600 0V5c0-1.600 2.600-1.600 2.600 0v2c0-1.500 2.500-1.500 2.500 0v8c0 2-1 3-1.700 4v2z" fill="#c9783a" ${L}/><path d="M6 18h10" fill="none" ${L}/>`,
  snag: `<path d="M14 3v10a5 5 0 0 1-10 0v-1" fill="none" stroke="#4a2c16" stroke-width="5" stroke-linecap="round"/><path d="M14 3v10a5 5 0 0 1-10 0v-1" fill="none" stroke="#c7ced8" stroke-width="2.400" stroke-linecap="round"/><circle cx="18" cy="7" r="3.500" fill="#ff5b4a" ${L}/>`,
  counterweight: `<path d="M8.500 8a3.500 3.500 0 1 1 7 0" fill="none" ${L}/><path d="M6 8h12l3 12H3z" fill="#9aa7b8" ${L}/><path d="M9 14h6" fill="none" ${L}/>`,
  star: `<path d="M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.9z" fill="#ffd23f" ${L}/>`,
  bulb: `<path d="M12 2.500a6.500 6.500 0 0 1 4 11.600c-1 .9-1.200 1.600-1.200 2.900H9.200c0-1.300-.2-2-1.200-2.900A6.500 6.500 0 0 1 12 2.500z" fill="#ffe680" ${L}/><path d="M9.500 20.500h5" fill="none" ${L}/>`,
  lock: `<path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" ${L}/><rect x="5" y="11" width="14" height="9.500" rx="2" fill="#cfc8d8" ${L}/>`,
  hold: `<path d="M9 13V5.500c0-1.800 2.800-1.800 2.800 0V11l5 1c1.700.4 2.400 1.400 2.100 3l-1 6H10l-4.500-6c-1-1.500.8-2.800 2-1.700z" fill="#fff" ${L}/><path d="M5.500 6a5 5 0 0 1 9.800 0" fill="none" stroke="#f08a1c" stroke-width="2" stroke-linecap="round"/>`,
  finger: `<path d="M9.5 3.200c0-1.800 3-1.800 3 0V11l5.200 1c1.800.4 2.600 1.500 2.300 3.200l-1 6.300h-8.500l-4.800-6.300c-1.100-1.500.9-3 2.200-1.800l1.600 1.500z" fill="#fff" ${L}/>`,
  gem: `<path d="M6 4h12l4.5 6L12 21.500 1.500 10z" fill="#5cd6ff" ${L}/><path d="M1.500 10h21M8 10l4 11.500L16 10l-2-6M8 10l2-6" fill="none" ${L}/>`,
  release: `<path d="M4 18c0-8 5-13 14-13 2.500 0 2.500 3.500 0 3.800-6 .5-9.500 3.700-10.200 9.400C7.400 20.700 4 20.500 4 18z" fill="#f2913a" ${L}/><path d="M14 14h6M12.500 18h5" fill="none" stroke="#f08a1c" stroke-width="2" stroke-linecap="round"/>`,
} as const;
export type IconId = keyof typeof ICONS;

export function icon(id: IconId, cls = 'hr-ico'): HTMLElement {
  const s = domEl('span', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[id]}</svg>`;
  return s;
}
