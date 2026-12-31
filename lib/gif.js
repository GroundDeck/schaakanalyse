// Een klein GIF-programma: van losse beelden (RGBA) naar één bewegend plaatje. Zonder DOM (werkt ook in Node).
// Per beeld wordt alleen het stuk bewaard dat veranderde; wat daarbinnen gelijk bleef is doorzichtig. Zo blijft het klein.

// Kleuren tellen (5 bits per kanaal) over een aantal beelden, en verdelen in hooguit `max` groepen (median cut)
export function makePalette(images, max = 255) {
  const count = new Uint32Array(32768);
  const sum = [new Float64Array(32768), new Float64Array(32768), new Float64Array(32768)];
  for (const px of images) for (let i = 0; i < px.length; i += 4) {
    const k = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);
    count[k]++;
    for (let c = 0; c < 3; c++) sum[c][k] += px[i + c];
  }
  const all = [];
  for (let k = 0; k < 32768; k++) if (count[k]) all.push({ n: count[k], c: [0, 1, 2].map(c => sum[c][k] / count[k]) });
  const box = list => {
    const range = [0, 1, 2].map(c => { let lo = 255, hi = 0; for (const x of list) { lo = Math.min(lo, x.c[c]); hi = Math.max(hi, x.c[c]); } return hi - lo; });
    const axis = range.indexOf(Math.max(...range));
    return { list, axis, n: list.reduce((s, x) => s + x.n, 0), size: range[axis] };
  };
  const boxes = [box(all)];
  while (boxes.length < max) {
    // splits steeds de groep waar de meeste kleur verloren zou gaan (veel beeldpunten, ver uit elkaar)
    let at = -1, worst = 0;
    boxes.forEach((b, i) => { const v = b.list.length > 1 ? b.size * Math.sqrt(b.n) : 0; if (v > worst) { worst = v; at = i; } });
    if (at < 0) break;
    const { list, axis, n } = boxes[at];
    list.sort((a, b) => a.c[axis] - b.c[axis]);
    let half = 0, cut = 0;
    while (cut < list.length - 1 && half + list[cut].n <= n / 2) half += list[cut++].n;
    cut = Math.max(1, cut);
    boxes.splice(at, 1, box(list.slice(0, cut)), box(list.slice(cut)));
  }
  return boxes.map(b => [0, 1, 2].map(c => Math.round(b.list.reduce((s, x) => s + x.c[c] * x.n, 0) / b.n)));
}

// LZW, zoals GIF het wil: codes van oplopende lengte, in blokken van 255 bytes
function lzw(idx, bits, out) {
  out.push(bits);
  let block = [];
  let acc = 0, held = 0;
  const byte = b => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } };
  const put = (code, size) => { acc |= code << held; held += size; while (held >= 8) { byte(acc & 255); acc >>>= 8; held -= 8; } };
  const clear = 1 << bits;
  let size = bits + 1, next = clear + 2;
  let table = new Map();
  put(clear, size);
  let cur = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const key = cur * 256 + idx[i];
    const hit = table.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    put(cur, size);
    if (next < 4096) {
      if (next === 1 << size) size++;
      table.set(key, next++);
    } else {
      put(clear, size);
      table = new Map();
      size = bits + 1;
      next = clear + 2;
    }
    cur = idx[i];
  }
  put(cur, size);
  if (next === 1 << size && size < 12) size++;
  put(clear + 1, size);
  if (held) byte(acc & 255);
  if (block.length) out.push(block.length, ...block);
  out.push(0);
}

// new GifWriter(breedte, hoogte, palet); add(rgba, ms) per beeld; end() geeft de bytes. Herhaalt oneindig.
export class GifWriter {
  constructor(width, height, palette) {
    Object.assign(this, { width, height, palette, prev: null, near: new Int16Array(32768).fill(-1), clear: palette.length });
    let bits = 2;
    while ((1 << bits) < palette.length + 1) bits++;
    this.bits = bits;
    const u16 = n => [n & 255, n >> 8];
    this.out = [...'GIF89a'].map(c => c.charCodeAt(0)).concat(u16(width), u16(height), [0xf0 | (bits - 1), 0, 0]);
    for (let i = 0; i < 1 << bits; i++) this.out.push(...(palette[i] || [0, 0, 0]));
    this.out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  }
  nearest(r, g, b) {
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (this.near[k] >= 0) return this.near[k];
    let best = 0, dist = Infinity;
    this.palette.forEach(([pr, pg, pb], i) => {
      const d = 3 * (r - pr) ** 2 + 6 * (g - pg) ** 2 + (b - pb) ** 2;
      if (d < dist) { dist = d; best = i; }
    });
    return (this.near[k] = best);
  }
  add(rgba, ms) {
    const { width: W, height: H, prev } = this;
    const px = new Uint32Array(rgba.buffer, rgba.byteOffset, W * H);
    let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
    if (prev) {
      x0 = W; y0 = H; x1 = y1 = -1;
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (px[i] !== prev[i]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
      if (x1 < 0) x0 = y0 = x1 = y1 = 0; // niets veranderd: toch een beeld, voor de tijd
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const idx = new Uint8Array(w * h);
    for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) {
      const i = (y + y0) * W + x + x0;
      idx[j] = prev && px[i] === prev[i] ? this.clear : this.nearest(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
    }
    const u16 = n => [n & 255, n >> 8];
    this.out.push(0x21, 0xf9, 4, (1 << 2) | 1, ...u16(Math.max(2, Math.round(ms / 10))), this.clear, 0);
    this.out.push(0x2c, ...u16(x0), ...u16(y0), ...u16(w), ...u16(h), 0);
    lzw(idx, this.bits, this.out);
    this.prev = px.slice();
  }
  end() { return new Uint8Array([...this.out, 0x3b]); }
}
