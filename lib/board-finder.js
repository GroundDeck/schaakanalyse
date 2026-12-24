// Het schaakbord in een camerabeeld vinden en volgen, ook als de camera beweegt. Zonder DOM.
// Een "stand" is een homografie H (9 getallen, rij voor rij): bordplek (x, y) -> beeldpunt. a1-hoek = (0,0), h8-hoek = (8,8).
//  - searchBoard: probeert heel veel camerastanden en geeft die waarbij het beeld een dambordpatroon heeft.
//  - alignBoard: schuift een stand precies op zijn plek (kleinste kwadraten, met weinig gewicht voor wat niet past).
//  - follow: vanaf de stand in het vorige beeld naar de stand in dit beeld.

export function apply(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
export function multiply(A, B) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return o;
}
const normal = H => H.map(v => v / H[8]);
// Bord een halve slag draaien (wit en zwart van kant wisselen)
export const quarterTurn = H => normal(multiply(H, [0, -1, 8, 1, 0, 0, 0, 0, 1]));

// Stelsel oplossen (Gauss)
export function solve(A, b) {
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
      if (k) for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

export function fromCorners(corners) {
  const A = [];
  const b = [];
  for (const [sq, X, Y] of [['a1', 0, 0], ['h1', 8, 0], ['h8', 8, 8], ['a8', 0, 8]]) {
    const [u, v] = corners[sq];
    A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -v * X, -v * Y]);
    b.push(u, v);
  }
  const s = solve(A, b);
  return s && [...s, 1];
}

// Grijsbeeld (0..255) uit RGBA
export function gray({ data, width, height }) {
  const g = new Float32Array(width * height);
  for (let i = 0; i < g.length; i++) g[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  return { g, width, height };
}
function sample({ g, width, height }, u, v) {
  if (!(u >= 0 && v >= 0 && u < width - 1 && v < height - 1)) return NaN;
  const x = u | 0;
  const y = v | 0;
  const a = u - x;
  const b = v - y;
  const i = y * width + x;
  return (g[i] * (1 - a) + g[i + 1] * a) * (1 - b) + (g[i + width] * (1 - a) + g[i + width + 1] * a) * b;
}

// Camerastand als homografie: bordmidden in beeld op (cu, cv), hoogte `elev`, bord gedraaid over `yaw`, telefoon scheef over `roll`,
// size = breedte van een veld in beeld (ongeveer), f = brandpuntsafstand
function pose(cu, cv, elev, yaw, roll, size, f, width, height) {
  const [ce, se, cy, sy, cr, sr] = [Math.cos(elev), Math.sin(elev), Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
  // bordassen in cameracoördinaten (x rechts, y omlaag, z vooruit)
  const ax = (X, Y) => {
    const x = cy * X - sy * Y;
    const y = sy * X + cy * Y;
    const v = [x, -y * se, y * ce];
    return [cr * v[0] - sr * v[1], sr * v[0] + cr * v[1], v[2]];
  };
  const r1 = ax(1, 0);
  const r2 = ax(0, 1);
  const d = f / size;
  const px = cu - width / 2;
  const py = cv - height / 2;
  const t = [px / f * d, py / f * d, d];
  const o = [0, 1, 2].map(i => t[i] - 4 * r1[i] - 4 * r2[i]);
  const row = (i, c) => [f * r1[i] + c * r1[2], f * r2[i] + c * r2[2], f * o[i] + c * o[2]];
  return normal([...row(0, width / 2), ...row(1, height / 2), r1[2], r2[2], o[2]]);
}

const CENTRES = [];
for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) CENTRES.push([f + 0.5, r + 0.5, (f + r) % 2 ? 1 : -1]); // a1 is donker

// Hoe goed lijkt het beeld op de middens van de velden op een dambord? -1..1 (negatief: licht en donker verwisseld)
function parity(img, H, points = CENTRES) {
  let n = 0;
  let s = 0;
  let ss = 0;
  let sp = 0;
  let p1 = 0;
  for (const [x, y, p] of points) {
    const w = H[6] * x + H[7] * y + H[8];
    const u = (H[0] * x + H[1] * y + H[2]) / w;
    const v = (H[3] * x + H[4] * y + H[5]) / w;
    if (!(w > 0 && u >= 0 && v >= 0 && u < img.width && v < img.height)) continue;
    const g = img.g[(v | 0) * img.width + (u | 0)];
    n++; s += g; ss += g * g; sp += g * p; p1 += p;
  }
  if (n < points.length * 0.8) return 0;
  const va = ss - s * s / n;
  const vp = n - p1 * p1 / n;
  return va < n * 25 ? 0 : (sp - s * p1 / n) / Math.sqrt(va * vp) * Math.sqrt(n / points.length);
}
const DENSE = [];
for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) for (const a of [0.15, 0.5, 0.85]) for (const b of [0.15, 0.5, 0.85]) DENSE.push([f + a, r + b, (f + r) % 2 ? 1 : -1]);
export const boardScore = (img, H) => parity(img, H, DENSE);

// Punten waarop we uitlijnen: raster over het bord, met de verwachte helderheid (-1 donker .. 1 licht, zacht bij de randen)
const STEP = 1 / 6;
const GRID = [];
for (let x = STEP / 2; x < 8; x += STEP) for (let y = STEP / 2; y < 8; y += STEP) {
  const sign = (Math.floor(x) + Math.floor(y)) % 2 ? 1 : -1;
  // zachte overgang bij de randen tussen velden, over een breedte die bij een vervaagd of scherp beeld past
  const edge = (t, wide) => { const k = Math.round(t); return k <= 0 || k >= 8 ? 1 : Math.min(1, Math.abs(t - k) / wide); };
  GRID.push([x, y, sign * edge(x, 0.45) * edge(y, 0.45), sign * edge(x, 0.12) * edge(y, 0.12)]);
}
// Beeld vervagen met een blok van 2rx+1 bij 2ry+1
export function blur({ g, width, height }, rx, ry = rx) {
  const out = new Float32Array(g.length);
  const tmp = new Float32Array(g.length);
  const pass = (src, dst, n, m, a, b, r) => {
    for (let k = 0; k < m; k++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[k * b + Math.max(0, Math.min(n - 1, i)) * a];
      for (let i = 0; i < n; i++) {
        dst[k * b + i * a] = s / (2 * r + 1);
        s += src[k * b + Math.min(n - 1, i + r + 1) * a] - src[k * b + Math.max(0, i - r) * a];
      }
    }
  };
  pass(g, tmp, width, height, 1, width, rx);
  pass(tmp, out, height, width, width, 1, ry);
  return { g: out, width, height };
}

// Gauss-Newton: H zo verschuiven dat beeld(H·p) ≈ a·verwacht(p) + b. mask(k) = gewicht vooraf (stukken tellen niet mee).
// Geeft { H, fit } met fit = gewogen correlatie (0..1).
function refine(img, H0, points, value, { iterations = 12, mask = null } = {}) {
  let H = [...H0];
  let fit = 0;
  const N = points.length;
  const { g: pix, width, height } = img;
  // per bruikbaar punt: verwacht, gezien, gradiënt/w, bordplek, beeldplek, gewicht
  const rows = new Float64Array(N * 9);
  const res = new Float64Array(N);
  const at = (u, v) => {
    const x = u | 0;
    const y = v | 0;
    const a = u - x;
    const c = v - y;
    const i = y * width + x;
    return (pix[i] * (1 - a) + pix[i + 1] * a) * (1 - c) + (pix[i + width] * (1 - a) + pix[i + width + 1] * a) * c;
  };
  for (let it = 0; it < iterations; it++) {
    let n = 0;
    for (let k = 0; k < N; k++) {
      const m = mask ? mask[k] : 1;
      const t = value(k);
      if (!m || t !== t) continue;
      const x = points[k][0];
      const y = points[k][1];
      const w = H[6] * x + H[7] * y + H[8];
      const u = (H[0] * x + H[1] * y + H[2]) / w;
      const v = (H[3] * x + H[4] * y + H[5]) / w;
      if (!(u >= 1 && v >= 1 && u < width - 2 && v < height - 2)) continue;
      const o = n++ * 9;
      rows[o] = t;
      rows[o + 1] = at(u, v);
      rows[o + 2] = (at(u + 1, v) - at(u - 1, v)) / 2 / w;
      rows[o + 3] = (at(u, v + 1) - at(u, v - 1)) / 2 / w;
      rows[o + 4] = x; rows[o + 5] = y; rows[o + 6] = u; rows[o + 7] = v; rows[o + 8] = m;
    }
    if (n < N * 0.25) return { H: H0, fit: 0 };
    const end = n * 9;
    // helderheid: g ≈ a·t + b, robuust in drie rondes
    let a = 0;
    let b = 0;
    let scale = Infinity;
    for (let round = 0; round < 3; round++) {
      let [c, st, sg, stt, stg] = [0, 0, 0, 0, 0];
      for (let o = 0; o < end; o += 9) {
        const t = rows[o];
        const g = rows[o + 1];
        const e = (g - a * t - b) / scale;
        const q = rows[o + 8] * (scale === Infinity ? 1 : e * e < 1 ? (1 - e * e) ** 2 : 0);
        c += q; st += q * t; sg += q * g; stt += q * t * t; stg += q * t * g;
      }
      const det = c * stt - st * st;
      if (Math.abs(det) < 1e-9) return { H: H0, fit: 0 };
      a = (c * stg - st * sg) / det;
      b = (sg - a * st) / c;
      for (let k = 0, o = 0; k < n; k++, o += 9) res[k] = Math.abs(rows[o + 1] - a * rows[o] - b);
      scale = Math.max(12, 3.2 * res.subarray(0, n).sort()[n >> 1]);
    }
    const A = Array.from({ length: 8 }, () => new Float64Array(8));
    const B = new Float64Array(8);
    const J = new Float64Array(8);
    let [sm, st, sg, stt, sgg, stg] = [0, 0, 0, 0, 0, 0];
    for (let o = 0; o < end; o += 9) {
      const t = rows[o];
      const g = rows[o + 1];
      const m = rows[o + 8];
      sm += m; st += m * t; sg += m * g; stt += m * t * t; sgg += m * g * g; stg += m * t * g;
      const r = a * t + b - g;
      const e = r / scale;
      if (e * e >= 1) continue;
      const q = m * (1 - e * e) ** 2;
      const gx = rows[o + 2];
      const gy = rows[o + 3];
      const x = rows[o + 4];
      const y = rows[o + 5];
      const z = -(gx * rows[o + 6] + gy * rows[o + 7]);
      J[0] = gx * x; J[1] = gx * y; J[2] = gx; J[3] = gy * x; J[4] = gy * y; J[5] = gy; J[6] = z * x; J[7] = z * y;
      for (let i = 0; i < 8; i++) { const w = q * J[i]; B[i] += w * r; for (let j = i; j < 8; j++) A[i][j] += w * J[j]; }
    }
    fit = (stg - st * sg / sm) / Math.sqrt(Math.max(1e-9, (stt - st * st / sm) * (sgg - sg * sg / sm)));
    for (let i = 0; i < 8; i++) { for (let j = 0; j < i; j++) A[i][j] = A[j][i]; A[i][i] *= 1.0005; }
    const d = solve(A.map(r => [...r]), [...B]);
    if (!d) return { H: H0, fit: 0 };
    const next = normal([H[0] + d[0], H[1] + d[1], H[2] + d[2], H[3] + d[3], H[4] + d[4], H[5] + d[5], H[6] + d[6], H[7] + d[7], 1]);
    let move = 0;
    for (const [x, y] of [[0, 0], [8, 0], [8, 8], [0, 8]]) {
      const [p, q] = [apply(H, x, y), apply(next, x, y)];
      move = Math.max(move, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
    if (!(move < 60)) return { H: H0, fit: 0 };
    H = next;
    if (move < 0.05) break;
  }
  return { H, fit };
}

// soft = vervaagd beeld (blur): eerst daarmee grof goed zetten, dan met het scherpe beeld precies
export function alignBoard(img, H, { soft = null, ...options } = {}) {
  const first = soft ? refine(soft, H, GRID, k => GRID[k][2], options) : { H, fit: 1 };
  return first.fit ? refine(img, first.H, GRID, k => GRID[k][3], options) : first;
}

// Hetzelfde patroon past ook als je twee velden opschuift. Geeft de betere stand, of null als deze al de beste is.
function bestShift(img, H) {
  let best = boardScore(img, H) + 0.01;
  let out = null;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    if ((i + j) % 2 || (!i && !j)) continue;
    const S = normal(multiply(H, [1, 0, i, 0, 1, j, 0, 0, 1]));
    const v = boardScore(img, S);
    if (v > best) { best = v; out = S; }
  }
  return out;
}

const DEG = Math.PI / 180;
const CLIMBERS = 1500;
// Zoeken in het hele beeld. Een generator: geeft null (even adem halen, dan verder) of een kandidaat { H, fit }.
// Welke kant wit heeft, en of het patroon een paar velden verschoven is, weet je pas met de stukken erbij: zie variants.
export function* searchBoard(img) {
  // vervaagd beeld: minder gevoelig voor kleine fouten in de stand
  const F = Math.max(img.width, img.height);
  const stand = v => pose(v[0], v[1], v[2] * DEG, v[3] * DEG, v[4] * DEG, v[5], 0.8 * F, img.width, img.height);
  const tried = [];
  // Van laag gezien zijn de velden plat: dan veel minder vervagen in de hoogte (anders verdwijnt het patroon) en fijner zoeken
  for (const [elevs, rx, ry, fine] of [[[31, 39, 49, 60, 74], F / 64, F / 64, 0.45], [[15, 18, 22, 27], F / 100, F / 190, 0.36]]) {
    const soft = blur(img, Math.round(rx), Math.round(ry));
    let top = [];
    for (const elev of elevs) {
      for (const yaw of [-40, -30, -20, -10, 0, 10, 20, 30, 40]) for (const roll of [-8, 0, 8]) for (const size of [0.044, 0.052, 0.061, 0.071, 0.083, 0.097, 0.113]) {
        const s = size * F;
        const step = s * fine;
        for (let cu = img.width * 0.3; cu <= img.width * 0.7; cu += step) for (let cv = img.height * 0.25; cv <= img.height * 0.75; cv += step * Math.max(0.3, Math.sin(elev * DEG))) {
          const v = [cu, cv, elev, yaw, roll, s];
          const p = parity(soft, stand(v));
          if (Math.abs(p) > 0.2) top.push([Math.abs(p), v]);
        }
      }
      yield null;
    }
    const next = [];
    // van grof naar fijn: de beste standen eerst een klein stukje laten klimmen
    top = top.sort((a, b) => b[0] - a[0]).slice(0, CLIMBERS);
    for (let k = 0; k < top.length; k++) {
      if (k % 300 === 299) yield null;
      let [best, v] = top[k];
      for (const f of [1, 0.6, 0.35, 0.2]) {
        const s = v[5];
        const steps = [0.25 * s, 0.25 * s * Math.sin(v[2] * DEG), 4, 6, 5, 0.07 * s];
        for (let i = 0; i < 6; i++) for (const sign of [f, -f]) {
          const w = [...v];
          w[i] += sign * steps[i];
          const q = Math.abs(parity(soft, stand(w)));
          if (q > best) { best = q; v = w; break; }
        }
      }
      // dan op 576 punten, en alleen de kansrijke precies uitlijnen
      const H = stand(v);
      const G = parity(soft, H) > 0 ? H : quarterTurn(H);
      next.push([boardScore(img, G) + boardScore(soft, G) + best, G]);
    }
    next.sort((a, b) => b[0] - a[0]);
    yield null;
    let n = 0;
    for (const [, H1] of next) {
      if (n >= 24) break;
      const c = apply(H1, 0, 0);
      const e = apply(H1, 8, 8);
      if (tried.some(t => Math.hypot(t[0] - c[0], t[1] - c[1]) + Math.hypot(t[2] - e[0], t[3] - e[1]) < 14)) continue;
      tried.push([...c, ...e]);
      n++;
      let r = alignBoard(img, H1, { soft, iterations: 15 });
      for (let k = 0; r.fit && k < 3; k++) { // op het patroon, maar misschien een paar velden opgeschoven
        const shift = bestShift(img, r.H);
        if (!shift) break;
        r = alignBoard(img, shift, { soft, iterations: 15 });
      }
      if (r.fit) r.fit = boardScore(img, r.H);
      yield r.fit > 0.33 ? r : null;
    }
  }
}

// Alle standen waarbij hetzelfde patroon ook klopt: gedraaid en een paar velden opgeschoven (a1 blijft een donker veld)
export function variants(img, H, minScore = 0.3) {
  const out = [];
  let base = H;
  for (let q = 0; q < 4; q++) {
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      if ((i + j + q) % 2) continue;
      const S = normal(multiply(base, [1, 0, i, 0, 1, j, 0, 0, 1]));
      if (boardScore(img, S) > minScore) out.push(S);
    }
    base = quarterTurn(base);
  }
  return out;
}

// Grijswaarden op de rasterpunten van het bord: het "gezicht" van het bord in dit beeld
const faceOf = (img, H) => GRID.map(([x, y]) => sample(img, ...apply(H, x, y)));

// Volgen: `before` = { H, face } van het vorige beeld (face uit het ver vervaagde beeld). Eerst de beweging schatten met het vorige beeld
// (dat heeft geen herhalend patroon, dus geen kans om een veld te verspringen), daarna precies op het dambord leggen.
// covered = beeldpunten waar volgens de stelling een stuk staat (BoardView.label): daar zie je het bord niet.
export function visible(img, H, covered) {
  return GRID.map(([x, y]) => {
    const [u, v] = apply(H, x, y);
    return u >= 0 && v >= 0 && u < img.width && v < img.height && covered[(v | 0) * img.width + (u | 0)] ? 0.05 : 1;
  });
}
export function follow(img, before) {
  const F = Math.max(img.width, img.height);
  const wide = blur(img, Math.round(F / 32));
  const soft = blur(img, Math.round(F / 96));
  const rough = refine(wide, before.H, GRID, k => before.face[k], { iterations: 15 });
  if (rough.fit < 0.5) return { H: before.H, fit: 0, rough: rough.fit };
  const r = alignBoard(img, rough.H, { soft, iterations: 8, mask: before.mask });
  const fit = r.fit ? boardScore(img, r.H) : 0;
  return { H: r.H, fit, rough: rough.fit, face: faceOf(wide, r.H) };
}
export const startFace = (img, H) => faceOf(blur(img, Math.round(Math.max(img.width, img.height) / 32)), H);
