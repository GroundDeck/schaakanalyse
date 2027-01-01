import { fmtEval, winPct } from '../lib/review.js';

// Getal in een Nederlandse zin: 1,5 in plaats van 1.5
export const nl = v => String(v).replace('.', ',');
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
// Een pagina die eerst gegevens nodig heeft: de vorige pagina blijft staan tot de nieuwe klaar is, zodat er bij wisselen
// niets verspringt. Duurt het langer dan een oogwenk, dan komt `html` (het wachtscherm) er alsnog voor in de plaats.
// Geeft een functie terug: true = deze pagina is nog aan de beurt, false = er is intussen een andere geopend.
export function waitPage(root, html, ms = 250) {
  const turn = root.pageTurn = {};
  const toTop = () => { if (root.toTop) { root.toTop = false; window.scrollTo(0, 0); } }; // gezet door route() in js/main.js
  const show = () => { if (root.pageTurn === turn) { root.innerHTML = html; toTop(); } };
  const t = root.childElementCount ? setTimeout(show, ms) : 0;
  if (!t) show();
  return () => {
    clearTimeout(t);
    if (root.pageTurn !== turn) return false;
    toTop();
    return true;
  };
}
export const skeleton = n => `<div class="skel" aria-hidden="true">${'<i></i>'.repeat(n)}</div>`;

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
  if (a < 50) return 'De stelling is ongeveer gelijk: niemand staat duidelijk voor.';
  if (a < 150) return `${who} staat iets beter.`;
  if (a < 300) return `${who} staat duidelijk beter.`;
  return `${who} staat gewonnen.`;
}
export function evClass(ev) { return winPct(ev) >= 50 ? 'white' : 'black'; }
export { fmtEval };

// SAN met stukicoontjes. Instelling "notation": 'fig' = alleen het icoon, 'both' = icoon + letter (zo leer je
// de letters), 'letters' = Nf3 (zoals in een PGN). Tijdens het verwerken staat er een teken (♘) in de tekst;
// figHtml maakt daar het eigen icoontje van (js/piece-icons.js). Ook een pion krijgt er een: ♙dxe5.
const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
const PAWN_MOVE = /^([a-h][1-8](?:=[^\s]{1,2})?[+#]?[!?]*)([,.;:)]*)$/;
export function notationMode() {
  try { return JSON.parse(localStorage.getItem('sa.notation')) || 'fig'; } catch { return 'fig'; }
}
export function figText(s) {
  const mode = notationMode();
  const raw = String(s ?? '');
  if (mode === 'letters') return raw;
  const f = p => (mode === 'both' ? FIG[p] + p : FIG[p]);
  // Een losse pionzet ("e4") is in een zin vaak een veld. Alleen een icoon als het zeker een zet is:
  // de hele tekst is een zet, of hij staat achter een zetnummer ("8. e4", "8... c6", "1. e4 e5").
  const pawn = t => (PAWN_MOVE.test(t) ? `♙${t}` : t);
  return raw
    .replace(/(?<![♔♕♖♗♘])\b([KQRBN])([a-h]?[1-8]?x?[a-h][1-8])(=[QRBN])?([+#]?)/g, (m, p, rest, promo, chk) => f(p) + rest + (promo ? '=' + f(promo[1]) : '') + chk)
    .replace(/\b([a-h](?:x[a-h])?[18])=([QRBN])/g, (m, sq, p) => `${sq}=${f(p)}`)
    .replace(/(?<![\w♔♕♖♗♘♙])([a-h]x[a-h][1-8])/g, '♙$1')
    .replace(/(\d+\.(?:\.\.)?\s?)([^\s]+)(?:(\s)([^\s]+))?/g, (m, no, a, sp, b) => no + pawn(a) + (sp ? sp + (no.includes('...') ? b : pawn(b)) : ''))
    .replace(/^\s*[a-h][1-8]\S*$/, pawn);
}
// Tekens ♔…♙ (en de zwarte) in kant-en-klare HTML vervangen door de eigen icoontjes
const PIECE_OF = { '♔': 'k', '♕': 'q', '♖': 'r', '♗': 'b', '♘': 'n', '♙': 'p', '♚': 'k', '♛': 'q', '♜': 'r', '♝': 'b', '♞': 'n', '♟': 'p' };
const PIECE_NL = { k: 'koning', q: 'dame', r: 'toren', b: 'loper', n: 'paard', p: 'pion' };
export function pieceIcons(html) {
  return String(html ?? '').replace(/[♔-♟]/g, c => { const p = PIECE_OF[c]; return `<svg class="pc" role="img" aria-label="${PIECE_NL[p]}"><use href="#pc-${p}"/></svg>`; });
}
// Zoveel punten aan stukken meer op het bord. Met een pion erbij, zodat het niet op een ratingverschil lijkt.
export const matDiff = diff => (diff > 0 ? `<span class="matdiff" title="${diff} ${diff === 1 ? 'punt' : 'punten'} aan stukken meer op het bord">${pieceIcons('♙')}+${diff}</span>` : '');
// Hetzelfde, maar met de stukken erbij: wat deze kant meer heeft dan de ander, en wie er in punten voor staat (bij de oefeningen)
const PIECES_NL = { q: 'dames', r: 'torens', b: 'lopers', n: 'paarden', p: 'pionnen' };
export function extraHtml(extra, diff) {
  if (!extra) return '';
  const groups = [...new Set(extra)].map(p => [p, extra.split(p).length - 1]);
  const words = groups.map(([p, n]) => (n > 1 ? `${n} ${PIECES_NL[p]}` : PIECE_NL[p])).join(', ');
  const svg = p => `<svg class="pc" aria-hidden="true"><use href="#pc-${p}"/></svg>`;
  const title = `Heeft meer dan de ander: ${words}${diff > 0 ? `. Samen ${diff} ${diff === 1 ? 'punt' : 'punten'} voor` : ''}`;
  return `<span class="matdiff extra" role="img" aria-label="${title}" title="${title}">${groups.map(([p, n]) => `<i>${svg(p).repeat(n)}</i>`).join('')}${diff > 0 ? `<b>+${diff}</b>` : ''}</span>`;
}
// Ratingverschil door een partij: +8, −7 of ±0 (leeg als het onbekend is)
export const rateDiff = d => (Number.isFinite(d) ? `<b class="rdiff ${d > 0 ? 'up' : d < 0 ? 'down' : ''}" title="Verschil in rating door deze partij">${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}</b>` : '');

export const figHtml = s => pieceIcons(esc(figText(s)));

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
