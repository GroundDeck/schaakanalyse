import { fmtEval, winPct } from '../lib/review.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function fmtClock(sec) {
  if (sec === null || sec === undefined) return '';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return sec < 20 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(s)).padStart(2, '0')}`;
}
export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
}

// Evaluatie in gewone woorden (voor beginners)
export function evalWords(ev) {
  if (!ev) return '';
  if (ev.mate === 0) return ev.winner === 'w' ? 'Wit heeft gewonnen (mat).' : 'Zwart heeft gewonnen (mat).';
  if (ev.draw) return 'Remise.';
  if (ev.mate !== undefined && ev.mate !== null) {
    const who = ev.mate > 0 ? 'Wit' : 'Zwart';
    return `${who} kan mat geven in ${Math.abs(ev.mate)} ${Math.abs(ev.mate) === 1 ? 'zet' : 'zetten'}.`;
  }
  const cp = ev.cp ?? 0;
  const who = cp > 0 ? 'Wit' : 'Zwart';
  const a = Math.abs(cp);
  const pawns = (a / 100).toFixed(1).replace('.', ',');
  if (a < 50) return 'De stelling is ongeveer gelijk.';
  if (a < 150) return `${who} staat iets beter (ongeveer ${pawns} pion voordeel).`;
  if (a < 400) return `${who} staat duidelijk beter (ongeveer ${pawns} pionnen voordeel).`;
  return `${who} staat gewonnen (ongeveer ${pawns} pionnen voordeel).`;
}
export function evClass(ev) { return winPct(ev) >= 50 ? 'white' : 'black'; }
export { fmtEval };

// SAN met stukfiguurtjes (♘f3 i.p.v. Nf3): duidelijker voor beginners, zoals op grote schaaksites.
const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
export function figText(s) {
  return String(s ?? '')
    .replace(/\b([KQRBN])([a-h]?[1-8]?x?[a-h][1-8])(=[QRBN])?([+#]?)/g, (m, p, rest, promo, chk) => FIG[p] + rest + (promo ? '=' + FIG[promo[1]] : '') + chk)
    .replace(/\b([a-h](?:x[a-h])?[18])=([QRBN])/g, (m, sq, p) => `${sq}=${FIG[p]}`);
}
