// Aflezen welke stelling er op het bord staat, uit losse camerabeelden met een bekende stand (zie board-finder.js).
// We herkennen geen stukken. We tekenen in gedachten hoe het beeld er bij een stelling uit zou zien (per beeldpunt:
// licht veld, donker veld, wit stuk of zwart stuk) en kijken bij welke stelling de kleuren het best kloppen. De kleuren
// leren we uit het beeld zelf, met de stelling die er volgens de app staat. Omdat elk beeld apart beoordeeld wordt,
// mag de camera bewegen, en tellen we het bewijs van meerdere beelden bij elkaar op.
import { Chess } from '../vendor/chess.js';
import { cameraOf, hull, fill, outline, squareXY } from './board-vision.js';
import { apply } from './board-finder.js';

const BINS = 12; // kleurvakjes per kanaal
const CLAMP = 2.5; // één beeldpunt mag nooit doorslaggevend zijn

// Kleurvakje van elk beeldpunt
function binsOf({ data, width, height }) {
  const out = new Uint16Array(width * height);
  const k = BINS / 256;
  for (let i = 0; i < out.length; i++) out[i] = ((data[i * 4] * k) | 0) * BINS * BINS + ((data[i * 4 + 1] * k) | 0) * BINS + ((data[i * 4 + 2] * k) | 0);
  return out;
}
// Telling per kleurvakje uitsmeren over de buren en omzetten naar kansen
function spread(h) {
  let a = h;
  for (const step of [1, BINS, BINS * BINS]) {
    const b = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) {
      const c = ((i / step) | 0) % BINS;
      b[i] = a[i] * 0.6 + (c ? a[i - step] * 0.2 : 0) + (c < BINS - 1 ? a[i + step] * 0.2 : 0);
    }
    a = b;
  }
  const sum = a.reduce((x, y) => x + y, 0) || 1;
  return a.map(v => v / sum + 2e-4);
}

export const piecesOf = fen => new Chess(fen, { skipValidation: true }).board().flat().filter(Boolean);
export class BoardView {
  // image: vervaagd beeld (smooth); H: stand van het bord
  constructor(image, H, f = null) {
    this.width = image.width;
    this.height = image.height;
    this.camera = cameraOf(H, image.width, image.height, f);
    if (!this.camera) return;
    this.H = H;
    this.bins = binsOf(image);
    this.cache = new Map();
    // van elk beeldpunt op het bord: licht (1) of donker (0) veld
    this.square = new Int8Array(this.width * this.height).fill(-1);
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      const quad = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(p => apply(H, ...p));
      for (const p of fill(hull(quad), this.width, this.height)) this.square[p] = (x + y) % 2;
    }
  }
  region(sq, type, slim = false) {
    const key = sq + type + slim;
    if (!this.cache.has(key)) this.cache.set(key, fill(outline(this.camera, ...squareXY(sq), type, slim ? 0.6 : 1), this.width, this.height));
    return this.cache.get(key);
  }
  // Voor elk beeldpunt het stuk dat je daar ziet (het dichtstbijzijnde): 0 = geen, 1 = wit, 2 = zwart
  label(pieces) {
    const out = new Uint8Array(this.square.length);
    for (const p of [...pieces].sort((a, b) => this.distance(b.square) - this.distance(a.square))) {
      const v = p.color === 'w' ? 1 : 2;
      for (const i of this.region(p.square, p.type)) out[i] = v;
      for (const i of this.region(p.square, p.type, true)) out[i] = v + 2; // kern van het stuk
    }
    return out;
  }
  // Kleuren leren uit dit beeld, met de stelling zoals we denken dat die is
  learn(pieces) {
    const lab = this.label(pieces);
    const h = [0, 1, 2, 3].map(() => new Float32Array(BINS ** 3));
    for (let i = 0; i < lab.length; i++) {
      const s = this.square[i];
      if (s < 0) continue;
      if (lab[i] === 0) h[s][this.bins[i]]++;
      else if (lab[i] > 2) h[lab[i] - 1][this.bins[i]]++;
    }
    this.p = h.map(spread);
    return this.p;
  }
  whiteIsLighter(p = this.p) {
    const light = h => h.reduce((s, v, k) => s + v * (0.3 * ((k / BINS / BINS) | 0) + 0.59 * (((k / BINS) | 0) % BINS) + 0.11 * (k % BINS)), 0);
    return light(p[2]) > light(p[3]);
  }
  // Log-kans van beeldpunt i als daar label l staat, vergeleken met een leeg veld
  gain(i, l, p) {
    const q = this.square[i];
    if (q < 0 || !l) return 0;
    const c = this.bins[i];
    const w = l > 2 ? 0.85 : 0.4; // een omtrek is ruimer dan het stuk zelf
    const v = Math.log(w * p[l > 2 ? l - 1 : l + 1][c] / p[q][c] + 1 - w);
    return v > CLAMP ? CLAMP : v < -CLAMP ? -CLAMP : v;
  }
  // Hoe goed klopt deze stelling met het beeld? Gemiddeld per beeldpunt van de stukken: goed is ongeveer 1, fout rond 0,5 of lager
  match(pieces, p = this.p) {
    const lab = this.label(pieces);
    let s = 0;
    let n = 0;
    for (let i = 0; i < lab.length; i++) if (lab[i] && this.square[i] >= 0) { s += this.gain(i, lab[i], p); n++; }
    return n ? s / n : 0;
  }
  // Hoeveel beter (log-kans) past stelling `to` dan `from`? Kijkt alleen waar ze verschillen.
  compare(from, to, p = this.p) {
    const has = new Set(from.map(q => q.square + q.color + q.type));
    const next = new Set(to.map(q => q.square + q.color + q.type));
    const area = new Set();
    for (const q of from) if (!next.has(q.square + q.color + q.type)) for (const i of this.region(q.square, q.type)) area.add(i);
    for (const q of to) if (!has.has(q.square + q.color + q.type)) for (const i of this.region(q.square, q.type)) area.add(i);
    const a = this.labelIn(from, area);
    const b = this.labelIn(to, area);
    let s = 0;
    for (const i of area) if (a.get(i) !== b.get(i)) s += this.gain(i, b.get(i), p) - this.gain(i, a.get(i), p);
    return s;
  }
  distance(sq) {
    const [x, y] = squareXY(sq);
    return Math.hypot(x - this.camera.eye[0], y - this.camera.eye[1]);
  }
  labelIn(pieces, area) {
    const out = new Map();
    for (const q of [...pieces].sort((m, n) => this.distance(n.square) - this.distance(m.square))) {
      const v = q.color === 'w' ? 1 : 2;
      for (const i of this.region(q.square, q.type)) if (area.has(i)) out.set(i, v);
      for (const i of this.region(q.square, q.type, true)) if (area.has(i)) out.set(i, v + 2);
    }
    return out;
  }
}
