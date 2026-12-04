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
  const pawns = (a / 100).toFixed(1).replace('.', ',').replace(',0', '');
  const p = `${pawns} ${pawns === '1' ? 'pion' : 'pionnen'}`;
  if (a < 50) return 'De stelling is ongeveer gelijk: niemand staat duidelijk voor.';
  if (a < 150) return `${who} staat iets beter: ongeveer alsof ${who.toLowerCase()} ${p} meer heeft.`;
  if (a < 300) return `${who} staat duidelijk beter: ongeveer alsof ${who.toLowerCase()} ${p} meer heeft.`;
  return `${who} staat gewonnen: ongeveer alsof ${who.toLowerCase()} ${p} meer heeft (een paard of loper is 3).`;
}
export function evClass(ev) { return winPct(ev) >= 50 ? 'white' : 'black'; }
export { fmtEval };

// SAN met stukfiguurtjes. Instelling "notation": 'both' = ♘Nf3 (icoon + letter, zo leer je de letters),
// 'fig' = ♘f3, 'letters' = Nf3 (zoals in een PGN).
const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
export function notationMode() {
  try { return JSON.parse(localStorage.getItem('sa.notation')) || 'both'; } catch { return 'both'; }
}
export function figText(s) {
  const mode = notationMode();
  if (mode === 'letters') return String(s ?? '');
  const f = p => (mode === 'both' ? FIG[p] + p : FIG[p]);
  return String(s ?? '')
    .replace(/(?<![♔♕♖♗♘])\b([KQRBN])([a-h]?[1-8]?x?[a-h][1-8])(=[QRBN])?([+#]?)/g, (m, p, rest, promo, chk) => f(p) + rest + (promo ? '=' + f(promo[1]) : '') + chk)
    .replace(/\b([a-h](?:x[a-h])?[18])=([QRBN])/g, (m, sq, p) => `${sq}=${f(p)}`);
}

// Een zet in gewone woorden: "Nxe4+" -> "Paard slaat op e4, schaak"
const PIECE_WORD = { K: 'Koning', Q: 'Dame', R: 'Toren', B: 'Loper', N: 'Paard' };
export function sanWords(san) {
  const s = String(san ?? '').replace(/[!?]+$/, '');
  const chk = /#$/.test(s) ? ', schaakmat' : /\+$/.test(s) ? ', schaak' : '';
  if (/^O-O-O/.test(s)) return `Lange rokade (koning en toren aan de damekant)${chk}`;
  if (/^O-O/.test(s)) return `Korte rokade (koning en toren aan de koningskant)${chk}`;
  const m = /^([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([QRBN]))?[+#]?$/.exec(s);
  if (!m) return '';
  let t = `${m[1] ? PIECE_WORD[m[1]] : 'Pion'} ${m[3] ? 'slaat op' : 'naar'} ${m[4]}`;
  if (m[5]) t += ` en wordt een ${PIECE_WORD[m[5]].toLowerCase()}`;
  return t + chk;
}
