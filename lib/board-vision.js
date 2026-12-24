// Zetten aflezen van een echt bord dat door een stilstaande camera gefilmd wordt. Zonder DOM, zonder AI-model.
//
// Idee: we weten welke stelling er staat en dus welke zetten legaal zijn. We hoeven geen stukken te herkennen,
// alleen te kijken welke legale zet het verschil tussen twee beelden (vóór en na de zet) het best verklaart.
//  1. Uit de vier hoeken van het speelveld volgt de camerastand (makeCamera).
//  2. Daarmee weten we welk stukje beeld een stuk op een veld beslaat, ook de hoogte (schuin beeld: een
//     koning op g1 bedekt een deel van g2). Zo wijst een veranderde plek naar het goede veld.
//  3. Per legale zet tellen we op hoeveel er veranderde waar dat hoort, min wat daar gelijk bleef.
// Beelden zijn { data: RGBA, width, height }, klein (ongeveer 360 breed).
import { Chess } from '../vendor/chess.js';

const HEIGHT = { p: 1.0, n: 1.25, b: 1.45, r: 1.1, q: 1.7, k: 1.9 }; // hoogte van een stuk, in velden
const BASE_R = 0.34; // straal van de voet
const TOP_R = 0.2;
const NOISE = 14; // kleurverschil dat nog ruis is (0-255)
const FULL = 45; // vanaf hier telt een beeldpunt als helemaal veranderd
const KEEP = 0.3; // een beeldpunt moet minstens zoveel veranderd zijn om vóór een zet te tellen

const xy = sq => [sq.charCodeAt(0) - 96.5, +sq[1] - 0.5]; // midden van een veld; a1-hoek = (0,0), h8-hoek = (8,8)

// Stelsel van n vergelijkingen oplossen (Gauss)
function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-9) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// corners: { a1, h1, h8, a8 } = beeldpunten [x, y] van de buitenhoeken van het speelveld.
// Geeft { project(x, y, z), eye } of null als de hoeken niet kunnen (gekruist of in spiegelbeeld).
export function makeCamera(corners, width, height) {
  const cx = width / 2;
  const cy = height / 2;
  const A = [];
  const b = [];
  for (const [sq, X, Y] of [['a1', 0, 0], ['h1', 8, 0], ['h8', 8, 8], ['a8', 0, 8]]) {
    const u = corners[sq][0] - cx;
    const v = corners[sq][1] - cy;
    A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -v * X, -v * Y]);
    b.push(u, v);
  }
  const s = solve(A, b);
  if (!s) return null;
  const h1 = [s[0], s[3], s[6]];
  const h2 = [s[1], s[4], s[7]];
  const h3 = [s[2], s[5], 1];
  // Brandpuntsafstand: de randen van het bord staan haaks op elkaar en zijn even lang.
  const F = Math.max(width, height);
  const n = 1 / F; // schaal, zodat beide vergelijkingen even zwaar tellen
  const a1 = (h1[0] * h2[0] + h1[1] * h2[1]) * n * n;
  const a2 = (h1[0] ** 2 + h1[1] ** 2 - h2[0] ** 2 - h2[1] ** 2) * n * n;
  const b1 = h1[2] * h2[2];
  const b2 = h1[2] ** 2 - h2[2] ** 2;
  const q = -(a1 * b1 + a2 * b2) / (a1 * a1 + a2 * a2 || 1);
  let f = q > 0 ? F / Math.sqrt(q) : F;
  if (!(f > 0.5 * F && f < 3 * F)) f = 0.9 * F; // recht van boven is f niet te meten: gewone telefooncamera
  const k = v => [v[0] / f, v[1] / f, v[2]];
  const r1 = k(h1);
  const r2 = k(h2);
  const t = k(h3);
  const len = v => Math.hypot(...v);
  const scale = Math.sqrt(len(r1) * len(r2));
  const r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]].map(v => v / scale);
  // Plek van de camera: moet boven het bord zijn
  const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  const eye = [r1, r2, r3].map(r => -dot(r, t) / (scale * scale));
  if (eye[2] <= 0.5) return null;
  const project = (X, Y, Z = 0) => {
    const w = r1[2] * X + r2[2] * Y + r3[2] * Z + t[2];
    return [cx + f * (r1[0] * X + r2[0] * Y + r3[0] * Z + t[0]) / w, cy + f * (r1[1] * X + r2[1] * Y + r3[1] * Z + t[1]) / w];
  };
  for (const [X, Y] of [[0, 0], [8, 0], [8, 8], [0, 8]]) if (r1[2] * X + r2[2] * Y + t[2] <= 0) return null;
  return { project, eye };
}

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const out = [];
    for (const q of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

// Beeldpunten binnen een bolle veelhoek
function fill(poly, width, height) {
  const out = [];
  const ys = poly.map(p => p[1]);
  for (let y = Math.max(0, Math.ceil(Math.min(...ys) - 0.5)); y <= Math.min(height - 1, Math.max(...ys) - 0.5); y++) {
    let lo = Infinity;
    let hi = -Infinity;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const Y = y + 0.5;
      if ((a[1] <= Y) === (b[1] <= Y)) return;
      const x = a[0] + (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    });
    for (let x = Math.max(0, Math.ceil(lo - 0.5)); x <= Math.min(width - 1, hi - 0.5); x++) out.push(y * width + x);
  }
  return out;
}

export class BoardWatcher {
  constructor(corners, width, height) {
    this.camera = makeCamera(corners, width, height);
    if (!this.camera) throw new Error('De hoeken kloppen niet');
    this.width = width;
    this.height = height;
    this.cache = new Map();
    // gebied dat we bekijken: het bord en de stukken erop
    const ring = z => [[0, 0], [8, 0], [8, 8], [0, 8]].map(([x, y]) => this.camera.project(x, y, z));
    this.area = fill(hull([...ring(0), ...ring(1)]), width, height);
  }

  // Omtrek in beeld van een stuk dat op bordplek (X, Y) staat (ook tussen twee velden in, voor de animatie)
  outline(X, Y, type) {
    const pts = [];
    for (let a = 0; a < 12; a++) {
      const c = Math.cos(a * Math.PI / 6);
      const s = Math.sin(a * Math.PI / 6);
      pts.push(this.camera.project(X + BASE_R * c, Y + BASE_R * s, 0), this.camera.project(X + TOP_R * c, Y + TOP_R * s, HEIGHT[type]));
    }
    return hull(pts);
  }

  // Beeldpunten van een stuk (soort p/n/b/r/q/k) op een veld
  region(sq, type) {
    const key = sq + type;
    if (!this.cache.has(key)) this.cache.set(key, fill(this.outline(...xy(sq), type), this.width, this.height));
    return this.cache.get(key);
  }

  // Verschil per beeldpunt tussen twee beelden (0..1), na correctie voor lichter/donkerder worden van het hele beeld
  diff(a, b) {
    const out = new Float32Array(this.width * this.height);
    const gain = [0, 1, 2].map(c => {
      const r = [];
      for (let k = 0; k < this.area.length; k += 5) {
        const i = this.area[k] * 4 + c;
        if (a.data[i] > 20 && a.data[i] < 235 && b.data[i] < 245) r.push(b.data[i] / a.data[i]);
      }
      if (r.length < 50) return 1;
      r.sort((x, y) => x - y);
      return Math.max(0.5, Math.min(2, r[r.length >> 1]));
    });
    for (const p of this.area) {
      let sum = 0;
      for (let c = 0; c < 3; c++) sum += (Math.min(255, a.data[p * 4 + c] * gain[c]) - b.data[p * 4 + c]) ** 2;
      out[p] = Math.max(0, Math.min(1, (Math.sqrt(sum / 3) - NOISE) / (FULL - NOISE)));
    }
    return out;
  }

  // Deel van het bord dat veranderde (0..1)
  change(a, b) {
    const d = this.diff(a, b);
    let n = 0;
    for (const p of this.area) if (d[p] > KEEP) n++;
    return n / this.area.length;
  }

  // Beeldpunten die bij een zet horen te veranderen
  moveRegions(mv) {
    const out = [this.region(mv.from, mv.piece), this.region(mv.to, mv.promotion || mv.piece)];
    if (mv.captured) out.push(this.region(mv.isEnPassant?.() ? mv.to[0] + mv.from[1] : mv.to, mv.captured));
    if (/^O-O/.test(mv.san)) {
      const r = mv.from[1];
      const [f, t] = mv.san.startsWith('O-O-O') ? ['a', 'd'] : ['h', 'f'];
      out.push(this.region(f + r, 'r'), this.region(t + r, 'r'));
    }
    return out;
  }

  // Welke legale zet verklaart het verschil tussen `ref` (het beeld bij stelling `fen`) en `frame`?
  // Geeft [{ ucis, sans, score, covered, fill, margin }], beste eerst: covered = deel van het verschil dat de zet
  // verklaart, fill = deel van de verwachte plek dat echt veranderde, margin = voorsprong op de volgende.
  // two: twee zetten achter elkaar (de spelers waren sneller dan de camera). exclude: "e2e4" of "e2e4 e7e5".
  explain(ref, frame, fen, { exclude = new Set(), two = false } = {}) {
    const d = this.diff(ref, frame);
    let total = 0;
    for (const p of this.area) if (d[p] > KEEP) total += d[p];
    const chess = new Chess(fen);
    // stukken die blijven staan en dichterbij zijn, kunnen een veld bedekken: daar zegt "niets veranderd" weinig
    const [ex, ey] = this.camera.eye;
    const dist = sq => { const [x, y] = xy(sq); return Math.hypot(x - ex, y - ey); };
    const front = new Float32Array(d.length).fill(Infinity); // afstand van het dichtstbijzijnde stuk op dit punt
    const who = new Array(d.length);
    for (const s of chess.board().flat().filter(Boolean)) {
      const away = dist(s.square);
      for (const p of this.region(s.square, s.type)) if (away < front[p]) { front[p] = away; who[p] = s.square; }
    }
    const seen = new Int32Array(d.length);
    let stamp = 0;
    const out = [];
    const uci = mv => mv.from + mv.to + (mv.promotion || '');
    const rate = list => {
      stamp++;
      const touched = new Set(list.flatMap(mv => [mv.from, mv.to]));
      const far = Math.max(...[...touched].map(dist));
      let score = 0;
      let covered = 0;
      let size = 0;
      for (const mv of list) for (const px of this.moveRegions(mv)) for (const p of px) {
        if (seen[p] === stamp) continue;
        seen[p] = stamp;
        const hidden = front[p] < far - 0.5 && !touched.has(who[p]);
        const v = d[p] - KEEP;
        score += v < 0 && hidden ? v * 0.2 : v;
        size += hidden ? 0.2 : 1;
        if (v > 0) covered += d[p];
      }
      out.push({ ucis: list.map(uci), sans: list.map(mv => mv.san), score, covered: total ? covered / total : 0, fill: size ? covered / size : 0 });
    };
    // promotie: altijd een dame (anders zelf te verbeteren)
    const legal = () => chess.moves({ verbose: true }).filter(mv => !mv.promotion || mv.promotion === 'q');
    for (const mv of legal()) {
      if (!two) { if (!exclude.has(uci(mv))) rate([mv]); continue; }
      chess.move(mv);
      for (const reply of legal()) if (!exclude.has(`${uci(mv)} ${uci(reply)}`)) rate([mv, reply]);
      chess.undo();
    }
    out.sort((a, b) => b.score - a.score);
    out.forEach((m, i) => { m.margin = m.score > 0 ? (m.score - Math.max(0, out[i + 1]?.score ?? 0)) / m.score : 0; });
    return out;
  }
}

// Zeker genoeg om de zet zelf in te voeren? (grenzen gemeten op nagemaakte partijen)
// Twee zetten samen passen al snel ergens op, dus daar ligt de lat hoger.
export const sure = m => !!m && m.score > 0 && m.margin >= 0.15
  && (m.ucis.length > 1 ? m.covered >= 0.6 && m.fill >= 0.4 : m.covered >= 0.4 && m.fill >= 0.25);

// Een beeld (ImageData) iets vervagen: haalt de ruis van een telefooncamera bij weinig licht weg
export function smooth({ data, width, height }) {
  const out = new Uint8ClampedArray(data.length);
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    const up = y ? -row : 0;
    const down = y < height - 1 ? row : 0;
    for (let x = 0; x < width; x++) {
      const i = y * row + x * 4;
      const l = x ? -4 : 0;
      const r = x < width - 1 ? 4 : 0;
      for (let c = i; c < i + 3; c++) {
        out[c] = (data[c + up + l] + data[c + up] + data[c + up + r] + data[c + l] + data[c] + data[c + r]
          + data[c + down + l] + data[c + down] + data[c + down + r]) / 9;
      }
      out[i + 3] = 255;
    }
  }
  return { data: out, width, height };
}
