// Gedeelde onderdelen rond een bord: evaluatiebalk, icoontje op een veld, pijlkleuren.
// Gebruikt door de reviewpagina en het live bord.
import { fmtEval, winPct, CLS, BAD, SPECIAL } from '../lib/review.js';
import { clsIcon } from './icons.js';
import { $, h, figHtml } from './util.js';
import { miniBoardHtml } from './mini-board.js';

export const PREVIEW_BLUE = '#5c8bb0';
export const BRUSHES = {
  best: { key: 'bst', color: '#96bc4b', opacity: 0.9, lineWidth: 12 },
  alt: { key: 'alt', color: PREVIEW_BLUE, opacity: 0.9, lineWidth: 12 },
  bad: { key: 'bad', color: '#fa412d', opacity: 0.88, lineWidth: 10 },
  tactic: { key: 'tac', color: '#ffaa00', opacity: 0.88, lineWidth: 12 },
  plan: { key: 'pln', color: '#1277ee', opacity: 0.85, lineWidth: 11 },
  // zelf tekenen met de rechtermuisknop (met Shift, Alt of allebei een andere kleur): helder genoeg voor een bruin bord
  green: { key: 'g', color: '#14a03a', opacity: 1, lineWidth: 11 },
  red: { key: 'r', color: '#e3241c', opacity: 1, lineWidth: 11 },
  blue: { key: 'b', color: '#1277ee', opacity: 1, lineWidth: 11 },
  yellow: { key: 'y', color: '#ffb300', opacity: 1, lineWidth: 11 },
};
// Gekleurde velden bij de uitleg: rood = doel of gevaar, bruin = eigen stukken die samenwerken.
export const markSquares = squares => new Map(squares.map(([sq, kind]) => [sq, `mark-${kind}`]));
export const EVALBAR_HTML = '<div class="evalbar" id="evalbar" title="Wie staat er beter? Hoe meer wit, hoe beter wit staat. Midden = gelijk. Het getal is het voordeel in pionnen."><div class="fill"></div><span class="num top"></span><span class="num bottom"></span></div>';

export const uciMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const arrow = (u, brush) => ({ orig: u.slice(0, 2), dest: u.slice(2, 4), brush });

// Kolom en rij (0..7, linksboven = 0,0) van een veld, met `orientation` onderaan
export function squarePos(sq, orientation) {
  const f = sq.charCodeAt(0) - 97;
  const r = parseInt(sq[1], 10);
  const white = orientation === 'white';
  return { col: white ? f : 7 - f, row: white ? 8 - r : r - 1 };
}

export function clsBadge(cls, sq, orientation, gold = false) {
  const { col, row } = squarePos(sq, orientation);
  const b = h(`<div class="badge${gold ? ' gold' : ''}">${clsIcon(cls, 40, gold)}</div>`);
  b.style.left = `${(col + 1) * 12.5}%`;
  b.style.top = `${row * 12.5}%`;
  return b;
}

export function paintEvalBar(bar, ev, orientation) {
  const top = $('.num.top', bar);
  const bottom = $('.num.bottom', bar);
  bar.classList.toggle('off', !ev);
  if (!ev) {
    $('.fill', bar).style.height = '50%';
    top.textContent = '';
    bottom.textContent = '';
    return;
  }
  const wp = winPct(ev);
  const flipped = orientation === 'black';
  bar.classList.toggle('flipped', flipped);
  $('.fill', bar).style.height = `${Math.max(2, Math.min(98, wp))}%`;
  const txt = fmtEval(ev).replace('+', '').replace('-M', 'M').replace(/^-/, '');
  const whiteAhead = wp >= 50;
  // het getal staat aan de kant van wie voor staat
  const showBottom = whiteAhead !== flipped;
  top.textContent = showBottom ? '' : txt;
  bottom.textContent = showBottom ? txt : '';
  bottom.style.color = whiteAhead ? '#403d39' : '#fff';
  top.style.color = whiteAhead ? '#403d39' : '#fff';
}

export function gameOverText(chess) {
  if (chess.isCheckmate()) return 'Schaakmat!';
  if (chess.isStalemate()) return 'Pat: remise. De speler aan zet kan niets doen, maar staat niet schaak.';
  if (chess.isInsufficientMaterial()) return 'Remise: te weinig materiaal om mat te geven.';
  if (chess.isThreefoldRepetition()) return 'Remise door herhaling van zetten.';
  return null;
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// Grafiek van de partij. De spiegeling volgt het bord: jouw kleur (`me`) staat onderin, net als bij de evaluatiebalk.
// Aanwijzen met de muis of slepen met een vinger laat eerst zien naar welke zet je gaat; klikken of loslaten gaat erheen.
export function graphSvg(review, { width, height, ply = null, me = null, game = null, onPick }) {
  const W = Math.max(200, Math.round(width));
  const H = Math.round(height);
  const { wps, moves } = review;
  const n = wps.length - 1 || 1;
  const x = i => (i / n) * W;
  const black = me === 'b';
  const y = wp => (black ? (wp / 100) * H : H - (wp / 100) * H);
  const dotY = wp => Math.max(5, Math.min(H - 5, y(wp))); // een stip aan de rand helemaal in beeld houden
  const pts = wps.map((wp, i) => `${x(i).toFixed(1)},${y(wp).toFixed(1)}`).join(' ');
  const special = m => m.special || ([...BAD, ...SPECIAL].includes(m.cls) && m.cls !== 'inaccuracy');
  const dots = moves.map((m, i) => (special(m)
    ? `<circle cx="${x(i + 1).toFixed(1)}" cy="${dotY(wps[i + 1]).toFixed(1)}" r="4.5" fill="${CLS[m.cls].color}" stroke="${m.special ? '#ffd25e' : '#262522'}" stroke-width="${m.special ? 2 : 1.5}"/>` : '')).join('');
  const cur = ply === null ? '' : `<line x1="${x(ply)}" x2="${x(ply)}" y1="0" y2="${H}" stroke="#5f9b34" stroke-width="2"/>`;
  const white = black ? 0 : H; // de rand waar wit staat
  const box = h(`<div class="graph-box"><svg class="graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" height="${H}" role="img" aria-label="Verloop van de partij">
    <polygon points="0,${white} ${pts} ${W},${white}" fill="#e9e5db"/>
    <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#888" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>
    ${cur}${dots}</svg><div class="graph-at hidden"><i></i></div><div class="graph-tip hidden"></div></div>`);
  const svg = box.firstElementChild;
  const at = $('.graph-at', box);
  const tip = $('.graph-tip', box);
  let shown = -1;

  // De zet onder de aanwijzer; vlak bij een gekleurde stip wint die stip
  const plyAt = e => {
    const rect = svg.getBoundingClientRect();
    const px = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const step = rect.width / n;
    const i = Math.round(px / step);
    let best = i;
    let dist = e.pointerType === 'mouse' ? 6 : 13;
    moves.forEach((m, k) => {
      const d = Math.abs((k + 1) * step - px);
      if (special(m) && d < dist) { best = k + 1; dist = d; }
    });
    return best;
  };
  const hide = () => { shown = -1; at.classList.add('hidden'); tip.classList.add('hidden'); };
  const show = i => {
    if (i === shown) return;
    shown = i;
    const m = moves[i - 1];
    const gm = game?.moves?.[i - 1];
    const fen = gm?.fenAfter || (i === 0 ? game?.moves?.[0]?.fenBefore : null);
    at.style.left = tip.style.left = `${(i / n) * 100}%`;
    at.firstChild.style.top = `${dotY(wps[i])}px`;
    at.firstChild.style.background = m ? CLS[m.cls]?.color : '#fff';
    tip.innerHTML = `${fen ? `<div class="mini">${miniBoardHtml(fen, { orientation: black ? 'black' : 'white', lastMove: gm ? [gm.from, gm.to] : [] })}</div>` : ''}
      <div class="gt-text">${m ? `${clsIcon(m.cls, 20, m.special)}<b>${figHtml(`${m.moveNo}${m.color === 'w' ? '.' : '...'} ${m.san}`)}</b>` : '<b>Begin</b>'}</div>`;
    at.classList.remove('hidden');
    tip.classList.remove('hidden');
    // binnen de grafiek houden, ook aan de randen
    const half = tip.offsetWidth / 2;
    const px = (i / n) * box.clientWidth;
    tip.style.left = `${Math.max(half, Math.min(box.clientWidth - half, px))}px`;
  };
  const inside = e => { const r = svg.getBoundingClientRect(); return e.clientY > r.top - 24 && e.clientY < r.bottom + 24; };
  let held = false; // een vinger die op de grafiek begon
  svg.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    held = true;
    svg.setPointerCapture(e.pointerId);
    show(plyAt(e));
  });
  svg.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' && !held) return;
    if (inside(e)) show(plyAt(e)); else hide(); // wegslepen = toch niet
  });
  svg.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse' ? e.button !== 0 : !held) return;
    held = false;
    const ok = inside(e);
    const i = plyAt(e);
    hide();
    if (ok) onPick(i);
  });
  svg.addEventListener('pointercancel', () => { held = false; hide(); });
  svg.addEventListener('pointerleave', () => { if (!held) hide(); });
  return box;
}

// Laat de uitleg passen in een vak met een vaste hoogte (telefoon): eerst wat kleinere letters.
// Past het dan nog niet, dan zoveel regels als er passen, met een knop voor de hele uitleg.
// Die klapt het vak naar beneden open, over het bord heen. owner.readAll onthoudt dat het open is.
export function fitCloud(box, owner) {
  const txt = $('.txt', box);
  $('.more-text', box)?.remove();
  box.classList.remove('open');
  if (!txt) return;
  txt.classList.remove('cut');
  txt.style.cssText = '';
  const tooLong = () => txt.scrollHeight > txt.clientHeight + 1;
  for (const size of [14, 13.5, 13, 12.5]) {
    if (!tooLong()) return;
    txt.style.fontSize = `${size}px`;
  }
  if (!tooLong()) return;
  const more = h(`<button type="button" class="more-text" aria-expanded="${!!owner.readAll}">${owner.readAll ? 'Lees minder' : 'Lees alles'}</button>`);
  more.addEventListener('click', () => {
    const bubble = $('.bubble', box);
    const from = bubble.offsetHeight;
    owner.readAll = !owner.readAll;
    fitCloud(box, owner);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bubble.animate([from, bubble.offsetHeight].map(y => ({ height: `${y}px`, minHeight: 0, overflow: 'hidden' })), { duration: 160, easing: 'ease-out' });
  });
  txt.after(more);
  txt.style.fontSize = '13.5px';
  if (owner.readAll) return void box.classList.add('open');
  const line = parseFloat(getComputedStyle(txt).lineHeight);
  const room = txt.clientHeight;
  txt.classList.add('cut');
  const lines = Math.floor((room + 1) / line);
  if (lines) txt.style.webkitLineClamp = lines; else txt.style.display = 'none';
}
