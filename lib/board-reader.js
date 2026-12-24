// Aflezen welke stelling er op het bord staat, uit losse camerabeelden met een bekende stand (zie board-finder.js).
// We herkennen geen stukken. We tekenen in gedachten hoe het beeld er bij een stelling uit zou zien (per beeldpunt:
// licht veld, donker veld, wit stuk of zwart stuk) en kijken bij welke stelling de kleuren het best kloppen. De kleuren
// leren we uit het beeld zelf, met de stelling die er volgens de app staat. Omdat elk beeld apart beoordeeld wordt,
// mag de camera bewegen, en tellen we het bewijs van meerdere beelden bij elkaar op.
import { Chess } from '../vendor/chess.js';
import { cameraOf, hull, fill, outline, squareXY } from './board-vision.js';
import { apply } from './board-finder.js';

export const BINS = 12; // kleurvakjes per kanaal
const CLAMP = 2.5; // één beeldpunt mag nooit doorslaggevend zijn

// Kleurvakje van elk beeldpunt
function binsOf({ data, width, height }) {
  const out = new Uint16Array(width * height);
  const k = BINS / 256;
  for (let i = 0; i < out.length; i++) out[i] = ((data[i * 4] * k) | 0) * BINS * BINS + ((data[i * 4 + 1] * k) | 0) * BINS + ((data[i * 4 + 2] * k) | 0);
  return out;
}
// Telling per kleurvakje uitsmeren over de buren en omzetten naar kansen
export function spread(h) {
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

const CENTRE = [0, 0];
export const keyOf = q => q.square + q.color + q.type;
export const piecesOf = fen => new Chess(fen, { skipValidation: true }).board().flat().filter(Boolean);
export class BoardView {
  // image: vervaagd beeld (smooth); H: stand van het bord
  constructor(image, H, f = null, spots = new Map()) {
    this.width = image.width;
    this.height = image.height;
    this.camera = cameraOf(H, image.width, image.height, f);
    if (!this.camera) return;
    this.H = H;
    this.unit = (384 / Math.max(this.width, this.height)) ** 2; // zodat bewijs niet afhangt van hoe scherp het beeld is
    this.spots = spots; // keyOf(stuk) -> plek op het veld, voor stukken die niet in het midden staan
    this.stamp = new Int32Array(this.width * this.height); // hulp bij compare: beeldpunten die nu aan de beurt zijn
    this.turn = 0;
    this.painted = [new Uint8Array(this.stamp.length), new Uint8Array(this.stamp.length)];
    this.bins = binsOf(image);
    this.cache = new Map();
    this.sorted = new WeakMap();
    // van elk beeldpunt op het bord: licht (1) of donker (0) veld
    this.square = new Int8Array(this.width * this.height).fill(-1);
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      const quad = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(p => apply(H, ...p));
      for (const p of fill(hull(quad), this.width, this.height)) this.square[p] = (x + y) % 2;
    }
  }
  // Beeldpunten van een stuk op een veld: { all, core (de kern), distance, box (grenzen in beeld) }.
  // spot = hoe ver het van het midden van zijn veld staat, in velden
  region(sq, type, spot = CENTRE) {
    const key = sq + type + spot;
    let r = this.cache.get(key);
    if (!r) {
      const [x, y] = squareXY(sq);
      const at = [x + spot[0], y + spot[1]];
      const poly = outline(this.camera, ...at, type);
      const [xs, ys] = [0, 1].map(k => poly.map(v => v[k]));
      r = {
        all: fill(poly, this.width, this.height),
        core: fill(outline(this.camera, ...at, type, 0.6), this.width, this.height),
        distance: Math.hypot(at[0] - this.camera.eye[0], at[1] - this.camera.eye[1]),
        box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      };
      this.cache.set(key, r);
    }
    return r;
  }
  // Stukken met hun gebied, het verste eerst: wat dichterbij staat, wordt er overheen getekend
  layers(pieces) {
    let list = this.sorted.get(pieces);
    if (!list) {
      list = pieces.map(q => {
        const spot = q.spot || this.spots.get(keyOf(q)) || CENTRE;
        return { v: q.color === 'w' ? 1 : 2, key: keyOf(q) + spot, ...this.region(q.square, q.type, spot) };
      }).sort((a, b) => b.distance - a.distance);
      this.sorted.set(pieces, list);
    }
    return list;
  }
  // Voor elk beeldpunt het stuk dat je daar ziet (het dichtstbijzijnde): 0 = geen, 1 = wit, 2 = zwart, 3 en 4 = de kern daarvan
  label(pieces) {
    const out = new Uint8Array(this.square.length);
    for (const { v, all, core } of this.layers(pieces)) {
      for (const i of all) out[i] = v;
      for (const i of core) out[i] = v + 2;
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
  // Log-kans van het hele bord met de kleuren die bij deze stelling horen. Zo zijn stellingen te vergelijken als de kleuren
  // nog onbekend zijn: een stuk te veel of te weinig maakt de geleerde kleuren rommeliger.
  total(pieces) {
    const p = this.learn(pieces);
    const lab = this.label(pieces);
    const count = new Float32Array(2 * 5 * BINS ** 3);
    for (let i = 0; i < lab.length; i++) if (this.square[i] >= 0) count[(this.square[i] * 5 + lab[i]) * BINS ** 3 + this.bins[i]]++;
    let s = 0;
    let k = 0;
    for (let q = 0; q < 2; q++) for (let l = 0; l < 5; l++) for (let c = 0; c < BINS ** 3; c++, k++) {
      if (!count[k]) continue;
      const w = l > 2 ? 0.85 : l ? 0.4 : 0;
      s += count[k] * Math.log(w * (l ? p[l > 2 ? l - 1 : l + 1][c] : 0) + (1 - w) * p[q][c]);
    }
    return s;
  }
  whiteIsLighter(p = this.p) {
    const light = h => h.reduce((s, v, k) => s + v * (0.3 * ((k / BINS / BINS) | 0) + 0.59 * (((k / BINS) | 0) % BINS) + 0.11 * (k % BINS)), 0);
    return light(p[2]) > light(p[3]);
  }
  // Log-kans per soort veld, label en kleurvakje, vergeleken met een leeg veld
  gains(p) {
    if (this.table?.p === p) return this.table;
    const t = new Float32Array(2 * 5 * BINS ** 3); // label 0 (leeg) blijft 0
    let k = 0;
    for (let q = 0; q < 2; q++) for (let l = 0; l < 5; l++) for (let c = 0; c < BINS ** 3; c++, k++) {
      if (!l) continue;
      const w = l > 2 ? 0.85 : 0.4; // een omtrek is ruimer dan het stuk zelf
      t[k] = Math.max(-CLAMP, Math.min(CLAMP, Math.log(w * p[l > 2 ? l - 1 : l + 1][c] / p[q][c] + 1 - w)));
    }
    t.p = p;
    this.table = t;
    return t;
  }
  // Hoe goed klopt deze stelling met het beeld? Gemiddeld per beeldpunt van de stukken: goed is ongeveer 1, fout rond 0,5 of lager
  match(pieces, p = this.p) {
    const lab = this.label(pieces);
    const t = this.gains(p);
    let s = 0;
    let n = 0;
    for (let i = 0; i < lab.length; i++) if (lab[i] && this.square[i] >= 0) { s += t[(this.square[i] * 5 + lab[i]) * BINS ** 3 + this.bins[i]]; n++; }
    return n ? s / n : 0;
  }
  // Hoeveel beter (log-kans) past stelling `to` dan `from`? Kijkt alleen waar ze verschillen.
  compare(from, to, p = this.p) {
    const t = this.gains(p);
    const [A, B] = [this.layers(from), this.layers(to)];
    const before = new Set(A.map(q => q.key));
    const after = new Set(B.map(q => q.key));
    const changed = [...A.filter(q => !after.has(q.key)), ...B.filter(q => !before.has(q.key))];
    const area = [];
    const turn = ++this.turn;
    for (const { all } of changed) for (const i of all) if (this.stamp[i] !== turn) {
      this.stamp[i] = turn;
      if (this.square[i] < 0) continue;
      this.painted[0][i] = this.painted[1][i] = 0;
      area.push(i);
    }
    const near = q => changed.some(({ box: b }) => q.box[0] <= b[2] && q.box[2] >= b[0] && q.box[1] <= b[3] && q.box[3] >= b[1]);
    [A, B].forEach((list, k) => {
      const out = this.painted[k];
      for (const q of list) {
        if (!near(q)) continue;
        for (const i of q.all) if (this.stamp[i] === turn) out[i] = q.v;
        for (const i of q.core) if (this.stamp[i] === turn) out[i] = q.v + 2;
      }
    });
    let s = 0;
    for (const i of area) {
      const a = this.painted[0][i];
      const b = this.painted[1][i];
      if (a !== b) s += t[(this.square[i] * 5 + b) * BINS ** 3 + this.bins[i]] - t[(this.square[i] * 5 + a) * BINS ** 3 + this.bins[i]];
    }
    return s * this.unit;
  }
}
