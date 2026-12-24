// Meetkunde van een schaakbord in een camerabeeld: waar staat de camera, en welk stukje beeld beslaat een stuk op een veld
// (ook de hoogte: een koning op g1 bedekt in een schuin beeld een deel van g2). Zonder DOM.

const HEIGHT = { p: 1.0, n: 1.25, b: 1.45, r: 1.1, q: 1.7, k: 1.9 }; // hoogte van een stuk, in velden
const BASE_R = 0.34; // straal van de voet
const TOP_R = 0.2;

export const squareXY = sq => [sq.charCodeAt(0) - 96.5, +sq[1] - 0.5]; // midden van een veld; a1-hoek = (0,0), h8-hoek = (8,8)

// H: bordplek -> beeldpunt (zie board-finder.js). f = bekende brandpuntsafstand in beeldpunten (anders geschat).
// Geeft { project(x, y, z), eye, f } of null als deze stand niet kan (bord in spiegelbeeld of van onderen).
export function cameraOf(H, width, height, known = null) {
  const cx = width / 2;
  const cy = height / 2;
  const col = c => [H[c] - cx * H[6 + c], H[3 + c] - cy * H[6 + c], H[6 + c]];
  const h1 = col(0);
  const h2 = col(1);
  const h3 = col(2);
  // Brandpuntsafstand: de randen van het bord staan haaks op elkaar en zijn even lang.
  const F = Math.max(width, height);
  const n = 1 / F; // schaal, zodat beide vergelijkingen even zwaar tellen
  const a1 = (h1[0] * h2[0] + h1[1] * h2[1]) * n * n;
  const a2 = (h1[0] ** 2 + h1[1] ** 2 - h2[0] ** 2 - h2[1] ** 2) * n * n;
  const b1 = h1[2] * h2[2];
  const b2 = h1[2] ** 2 - h2[2] ** 2;
  const q = -(a1 * b1 + a2 * b2) / (a1 * a1 + a2 * a2 || 1);
  let f = known || (q > 0 ? F / Math.sqrt(q) : F);
  if (!known && !(f > 0.5 * F && f < 3 * F)) f = 0.9 * F; // recht van boven is f niet te meten: gewone telefooncamera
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
  return { project, eye, f };
}

export function hull(points) {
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
export function fill(poly, width, height) {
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

// Omtrek in beeld van een stuk op bordplek (X, Y) (mag tussen twee velden in liggen). slim < 1 = alleen de kern
export function outline(camera, X, Y, type, slim = 1) {
  const pts = [];
  for (let a = 0; a < 12; a++) {
    const c = Math.cos(a * Math.PI / 6) * slim;
    const s = Math.sin(a * Math.PI / 6) * slim;
    pts.push(camera.project(X + BASE_R * c, Y + BASE_R * s, 0), camera.project(X + TOP_R * c, Y + TOP_R * s, HEIGHT[type] * (slim < 1 ? 0.9 : 1)));
  }
  return hull(pts);
}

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
