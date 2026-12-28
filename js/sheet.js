// Venster over de pagina heen: onderaan op een telefoon, midden in beeld op een groter scherm.
// Voor vragen, menu's en formulieren, zodat de pagina eronder niet verspringt.
import { $, h } from './util.js';
import { ICON } from './icons.js';

export function openSheet(root, title, body, onClose) {
  const dlg = h(`<dialog class="sheet" aria-label="${title.replace(/<[^>]*>/g, '')}"><div class="sheet-in"><div class="sheet-head"><h2>${title}</h2><button type="button" class="icon-only" aria-label="Sluiten">${ICON.close}</button></div></div></dialog>`);
  $('.sheet-in', dlg).append(body);
  $('.sheet-head button', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // naast het venster getikt
  dlg.addEventListener('close', () => { dlg.remove(); onClose?.(); });
  root.append(dlg);
  dlg.showModal();
  return dlg;
}

export function menuItem(icon, label, sub, fn) {
  const b = h(`<button type="button" class="menu-item">${icon}<span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`);
  b.addEventListener('click', fn);
  return b;
}

// Korte melding onderin, met hooguit één knop
export function toast(root, text, action = null) {
  $('.toast', root)?.remove();
  const el = h(`<div class="toast" role="status"><span>${text}</span></div>`);
  if (action) {
    const b = h(`<button type="button">${action[0]}</button>`);
    b.addEventListener('click', () => { el.remove(); action[1](); });
    el.append(b);
  }
  root.append(el);
  setTimeout(() => el.remove(), 7000);
}
