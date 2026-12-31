// Maia: een klein neuraal netwerk dat voorspelt welke zet een mens van een bepaald niveau hier zou doen. Geleerd van miljoenen
// partijen op Lichess (McIlroy-Young e.a., https://github.com/CSSLab/maia-chess, GPL-3.0). Geen zoekboom: het kijkt één keer
// naar het bord en geeft elke zet een kans. De gewichten staan in data/maia/, gemaakt met scripts/maia.py.
// Werkt zonder extra bibliotheek, in Node en browser. Eén zet kost ongeveer 30 miljoen vermenigvuldigingen.
import { Chess } from '../vendor/chess.js';
import { fenKey } from './game.js';

const PLANES = 112; // 8 stellingen terug x 13 vlakken, en 8 vlakken met rokade, kleur en de 50-zettenteller
const F = 64; // kanalen
const BLOCKS = 6;
const SE = 8;
const MOVES = 80; // 56 richtingen als de dame, 8 paardsprongen, 9 promoties en 7 ongebruikt
const TYPES = 'pnbrqk';

// ---------- het netwerk ----------
export function readNet(buffer) {
  const bytes = new Uint8Array(buffer);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'MAIA') throw new Error('Geen Maia-bestand');
  let at = 4;
  const floats = n => { const v = new Float32Array(buffer.slice(at, at + n * 4)); at += n * 4; return v; };
  const conv = (out, inp) => {
    const scale = floats(out);
    const bias = floats(out);
    const q = new Int8Array(buffer, at, out * inp * 9);
    at += q.length;
    const w = new Float32Array(q.length);
    for (let i = 0; i < w.length; i++) w[i] = q[i] * scale[(i / (inp * 9)) | 0];
    return { out, inp, bias, w };
  };
  const net = { input: conv(F, PLANES), blocks: [] };
  for (let b = 0; b < BLOCKS; b++) net.blocks.push({ a: conv(F, F), b: conv(F, F), w1: floats(F * SE), b1: floats(SE), w2: floats(SE * F * 2), b2: floats(F * 2) });
  net.policy1 = conv(F, F);
  net.policy = conv(MOVES, F);
  if (at !== bytes.length) throw new Error('Maia-bestand niet compleet');
  return net;
}

// 3x3-laag op een bord van 8x8; x = Float32Array(kanalen * 64). Met een rand van nullen eromheen, zodat elk veld hetzelfde gaat.
function conv3({ out, inp, bias, w }, x) {
  const pad = new Float32Array(inp * 100);
  const used = [];
  for (let c = 0; c < inp; c++) {
    let any = false;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const v = x[c * 64 + r * 8 + f]; if (v) { any = true; pad[c * 100 + (r + 1) * 10 + f + 1] = v; } }
    if (any) used.push(c);
  }
  const y = new Float32Array(out * 64);
  for (let o = 0; o < out; o++) {
    const base = o * 64;
    y.fill(bias[o], base, base + 64);
    for (const c of used) {
      const k = (o * inp + c) * 9;
      const w0 = w[k], w1 = w[k + 1], w2 = w[k + 2], w3 = w[k + 3], w4 = w[k + 4], w5 = w[k + 5], w6 = w[k + 6], w7 = w[k + 7], w8 = w[k + 8];
      for (let r = 0, j = base; r < 8; r++) for (let f = 0, p = c * 100 + (r + 1) * 10 + 1; f < 8; f++, p++, j++) {
        y[j] += w0 * pad[p - 11] + w1 * pad[p - 10] + w2 * pad[p - 9] + w3 * pad[p - 1] + w4 * pad[p] + w5 * pad[p + 1] + w6 * pad[p + 9] + w7 * pad[p + 10] + w8 * pad[p + 11];
      }
    }
  }
  return y;
}
const relu = x => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; };

// Squeeze-excitation: elk kanaal harder of zachter zetten, naar wat er op het hele bord te zien is
function squeeze({ w1, b1, w2, b2 }, x) {
  const mean = new Float32Array(F);
  for (let c = 0; c < F; c++) { let s = 0; for (let i = 0; i < 64; i++) s += x[c * 64 + i]; mean[c] = s / 64; }
  const mid = new Float32Array(SE);
  for (let j = 0; j < SE; j++) { let s = b1[j]; for (let c = 0; c < F; c++) s += w1[j * F + c] * mean[c]; mid[j] = Math.max(0, s); }
  for (let c = 0; c < F; c++) {
    let g = b2[c], add = b2[F + c];
    for (let j = 0; j < SE; j++) { g += w2[c * SE + j] * mid[j]; add += w2[(F + c) * SE + j] * mid[j]; }
    g = 1 / (1 + Math.exp(-g));
    for (let i = c * 64; i < c * 64 + 64; i++) x[i] = x[i] * g + add;
  }
  return x;
}
export function forward(net, planes) {
  let x = relu(conv3(net.input, planes));
  for (const b of net.blocks) {
    const y = squeeze(b, conv3(b.b, relu(conv3(b.a, x))));
    for (let i = 0; i < y.length; i++) y[i] += x[i];
    x = relu(y);
  }
  return conv3(net.policy, relu(conv3(net.policy1, x)));
}

// ---------- bord -> invoer ----------
// fens = de stellingen van de partij, de oudste eerst en de huidige als laatste. Alles gezien door wie aan zet is.
export function encode(fens) {
  const x = new Float32Array(PLANES * 64);
  const now = fens.at(-1).split(' ');
  const me = now[1];
  const keys = fens.map(fenKey);
  const start = /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w/.test(fens[0]);
  for (let t = 0; t < 8; t++) {
    let i = fens.length - 1 - t;
    if (i < 0) { if (start) break; i = 0; } // begon de partij in een losse stelling? Dan die herhalen
    const board = fens[i].split(' ')[0].split('/');
    for (let row = 0; row < 8; row++) {
      let file = 0;
      for (const ch of board[row]) {
        if (+ch) { file += +ch; continue; }
        const low = ch.toLowerCase();
        const color = ch === low ? 'b' : 'w';
        const rank = me === 'w' ? 7 - row : row; // zwart ziet het bord ondersteboven
        x[(t * 13 + (color === me ? 0 : 6) + TYPES.indexOf(low)) * 64 + rank * 8 + file] = 1;
        file++;
      }
    }
    if (keys.indexOf(keys[i]) < i) x.fill(1, (t * 13 + 12) * 64, (t * 13 + 13) * 64);
  }
  const full = (plane, v) => x.fill(v, (104 + plane) * 64, (105 + plane) * 64);
  const [mine, theirs] = me === 'w' ? ['QK', 'qk'] : ['qk', 'QK'];
  [...mine, ...theirs].forEach((c, i) => { if (now[2].includes(c)) full(i, 1); });
  if (me === 'b') full(4, 1);
  full(5, +now[4] || 0);
  full(7, 1);
  return x;
}

// Waar staat een zet in de uitvoer? Richting en afstand (of paardsprong, of promotie) kiest het vlak, het beginveld de plek.
const DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
export function moveIndex(uci, black) {
  const rank = c => (black ? 8 - c : c - 1);
  const f0 = uci.charCodeAt(0) - 97, r0 = rank(+uci[1]);
  const df = uci.charCodeAt(2) - 97 - f0, dr = rank(+uci[3]) - r0;
  let plane;
  if (uci[4] && uci[4] !== 'n') plane = 64 + (df + 1) * 3 + 'rbq'.indexOf(uci[4]);
  else {
    const jump = JUMPS.findIndex(([a, b]) => a === df && b === dr);
    const steps = Math.max(Math.abs(df), Math.abs(dr));
    plane = jump >= 0 ? 56 + jump : DIRS.findIndex(([a, b]) => a * steps === df && b * steps === dr) * 7 + steps - 1;
  }
  return plane * 64 + r0 * 8 + f0;
}

// Kansen voor elke zet die mag: [{ uci, p }], de waarschijnlijkste eerst.
// heat = hoe slordig: 1 = zoals het netwerk het leerde, hoger = vaker een andere zet (voor lagere niveaus)
// cut = laat zetten weg die minder dan dit deel van de kans van de beste zet hebben (0 = alles mag)
export function humanMoves(net, fens, heat = 1, cut = 0) {
  const chess = new Chess(fens.at(-1));
  const black = chess.turn() === 'b';
  const legal = chess.moves({ verbose: true });
  if (!legal.length) return [];
  const out = forward(net, encode(fens));
  // rokeren heet hier "koning slaat eigen toren"
  const score = legal.map(m => out[moveIndex(m.from + (m.isKingsideCastle() ? 'h' + m.to[1] : m.isQueensideCastle() ? 'a' + m.to[1] : m.to) + (m.promotion || ''), black)] / heat);
  const top = Math.max(...score);
  const e = score.map(s => Math.exp(s - top)).map(v => (v < cut ? 0 : v));
  const sum = e.reduce((a, b) => a + b, 0);
  return legal.map((m, i) => ({ uci: m.from + m.to + (m.promotion || ''), p: e[i] / sum })).sort((a, b) => b.p - a.p);
}
