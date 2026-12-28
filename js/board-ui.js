// Gedeelde onderdelen rond een bord: evaluatiebalk, icoontje op een veld, pijlkleuren.
// Gebruikt door de reviewpagina en het live bord.
import { fmtEval, winPct, CLS, BAD, SPECIAL } from '../lib/review.js';
import { clsIcon } from './icons.js';
import { $, h } from './util.js';

export const PREVIEW_BLUE = '#5c8bb0';
export const BRUSHES = {
  best: { key: 'bst', color: '#96bc4b', opacity: 0.9, lineWidth: 12 },
  alt: { key: 'alt', color: PREVIEW_BLUE, opacity: 0.9, lineWidth: 12 },
  bad: { key: 'bad', color: '#fa412d', opacity: 0.7, lineWidth: 10 },
  tactic: { key: 'tac', color: '#ffaa00', opacity: 0.8, lineWidth: 12 },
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

export function clsBadge(cls, sq, orientation) {
  const { col, row } = squarePos(sq, orientation);
  const b = h(`<div class="badge">${clsIcon(cls, 40)}</div>`);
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

// Verloop van de partij: hoe meer wit, hoe beter wit staat. Stippen = bijzondere zetten en fouten.
// Op de echte pixelmaat (anders worden de stippen uitgerekt tot ovalen). ply = null: geen streep bij de huidige zet.
export function graphSvg(review, { width, height, ply = null, onPick }) {
  const W = Math.max(200, Math.round(width));
  const H = Math.round(height);
  const { wps, moves } = review;
  const n = wps.length - 1 || 1;
  const x = i => (i / n) * W;
  const y = wp => H - (wp / 100) * H;
  const dotY = wp => Math.max(5, Math.min(H - 5, y(wp))); // een stip aan de rand helemaal in beeld houden
  const pts = wps.map((wp, i) => `${x(i).toFixed(1)},${y(wp).toFixed(1)}`).join(' ');
  const dots = moves.map((m, i) => ([...BAD, ...SPECIAL].includes(m.cls) && m.cls !== 'inaccuracy'
    ? `<circle cx="${x(i + 1).toFixed(1)}" cy="${dotY(wps[i + 1]).toFixed(1)}" r="4" fill="${CLS[m.cls].color}" stroke="#262522" stroke-width="1"/>` : '')).join('');
  const cur = ply === null ? '' : `<line x1="${x(ply)}" x2="${x(ply)}" y1="0" y2="${H}" stroke="#5f9b34" stroke-width="2"/>`;
  const svg = h(`<svg class="graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" height="${H}" role="img" aria-label="Verloop van de partij">
    <polygon points="0,${H} ${pts} ${W},${H}" fill="#e9e5db"/>
    <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#888" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>
    ${cur}${dots}</svg>`);
  svg.addEventListener('click', e => {
    const rect = svg.getBoundingClientRect();
    onPick(Math.round(((e.clientX - rect.left) / rect.width) * n));
  });
  return svg;
}
