// Een onbekende stelling van het bord aflezen (halverwege instappen). Of er op een veld iets staat en van welke kleur is goed te
// zien; welk stuk het is, moeten we afleiden uit de hoogte, de plek en wat er in een partij kan. Dat blijft een gok:
// elk veld krijgt mee hoe zeker het is, en de gebruiker controleert het resultaat.
import { BoardView, BINS, spread } from './board-reader.js';
import { apply, multiply, quarterTurn, gray, blur, searchBoard, alignBoard, boardScore, visible } from './board-finder.js';
import { smooth } from './board-vision.js';

const OWN = 45; // zoveel mag de tint van één veld afwijken van de rest van het bord
const CLEAR = 0.5; // zo goed moeten de veldkleuren te zien zijn (0..1)
const TIDY = 3; // zo vaak alle velden nog eens langs
const CAP = 45; // zoveel mag een beeldpunt hooguit van de kleur van een leeg veld verschillen
const FIRST = 2; // zoveel rondes met de eerste indruk van de kleuren; daarna leren van de gevonden stukken
const TYPES = ['p', 'r', 'n', 'b', 'q', 'k'];
const SLOTS = { k: 1, q: 1, r: 2, b: 2, n: 2, p: 8 };
const EMPTY_BIAS = 5; // zoveel bewijs voordat we zeggen dat er iets staat
const SQUARES = [];
for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) SQUARES.push(f + r);
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Kleurverloop a + b·x + c·y door punten [x, y, r, g, b], te beginnen bij kleur `start` en ongevoelig voor uitschieters (stukken)
function slope(points, start) {
  let fit = start.map(v => [v, 0, 0]);
  const at = (x, y) => fit.map(f => f[0] + f[1] * (x - 4) + f[2] * (y - 4));
  let limit = CAP;
  for (let it = 0; it < 12; it++) {
    const M = [0, 1, 2].map(() => new Array(6).fill(0));
    let near = [];
    for (const [x, y, ...c] of points) {
      const d = dist(c, at(x, y));
      if (d >= limit) continue;
      near.push(d);
      const w = (1 - (d / limit) ** 2) ** 2;
      const u = [1, x - 4, y - 4];
      for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) M[r][k] += w * u[r] * (k < 3 ? u[k] : c[k - 3]);
    }
    if (near.length < 20) break;
    M[1][1] += near.length * 0.5; // liever vlak dan scheef
    M[2][2] += near.length * 0.5;
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (r !== c) {
      const k = M[r][c] / M[c][c];
      for (let j = c; j < 6; j++) M[r][j] -= k * M[c][j];
    }
    fit = [0, 1, 2].map(ch => [0, 1, 2].map(r => M[r][3 + ch] / M[r][r]));
    limit = Math.max(14, Math.min(CAP, 3.5 * median(near)));
  }
  return { at, limit };
}

// Eerste indruk: welke kleuren horen bij lege lichte en donkere velden, en welke (de rest) bij witte en zwarte stukken?
// Geeft kansen per kleurvakje, in dezelfde vorm als BoardView.learn: [donker veld, licht veld, wit stuk, zwart stuk]
function firstColors(image, H, view) {
  const h = [0, 1, 2, 3].map(() => new Float32Array(BINS ** 3));
  const inv = invert(H);
  const px = [[], []];
  for (let i = 0; i < view.square.length; i++) if (view.square[i] >= 0) {
    const [x, y] = apply(inv, (i % image.width) + 0.5, Math.floor(i / image.width) + 0.5);
    px[view.square[i]].push([x, y, image.data[i * 4], image.data[i * 4 + 1], image.data[i * 4 + 2], view.bins[i]]);
  }
  const odd = [];
  const share = px.map(list => {
    const count = new Float32Array(BINS ** 3);
    for (const p of list) count[p[5]]++;
    return spread(count);
  });
  px.forEach((list, light) => {
    // De kleur van een leeg veld komt veel vaker voor op velden van die soort dan op de andere; stukken staan op allebei
    const smoothCount = share[light].map((v, i) => v - share[1 - light][i]);
    const top = smoothCount.indexOf(Math.max(...smoothCount));
    const mode = [(top / BINS / BINS) | 0, ((top / BINS) | 0) % BINS, top % BINS].map(v => (v + 0.5) * 256 / BINS);
    const some = list.filter((_, k) => k % Math.max(1, Math.floor(list.length / 2500)) === 0).map(p => p.slice(0, 5));
    const { at, limit } = slope(some, mode);
    // Glans en schaduw: een veld mag zijn eigen tint hebben, zolang die op de verwachte kleur lijkt
    const per = new Map();
    for (const p of list) {
      const k = Math.floor(p[0]) * 8 + Math.floor(p[1]);
      if (!per.has(k)) per.set(k, []);
      per.get(k).push(p);
    }
    const own = new Map();
    for (const [k, ps] of per) {
      const c = [2, 3, 4].map(j => median(ps.map(p => p[j])));
      if (dist(c, at((k >> 3) + 0.5, (k & 7) + 0.5)) < OWN) own.set(k, c);
    }
    for (const p of list) {
      const c = [p[2], p[3], p[4]];
      const mine = own.get(Math.floor(p[0]) * 8 + Math.floor(p[1]));
      if (dist(c, at(p[0], p[1])) < limit || (mine && dist(c, mine) < limit)) h[light][p[5]]++;
      else odd.push([...c, p[5]]);
    }
  });
  if (odd.length < 50) return null;
  const lum = v => 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2];
  const some = odd.filter((_, k) => k % Math.max(1, Math.floor(odd.length / 3000)) === 0).sort((a, b) => lum(a) - lum(b));
  let c = [some[Math.floor(some.length * 0.85)], some[Math.floor(some.length * 0.15)]];
  for (let it = 0; it < 12; it++) {
    const g = [[], []];
    for (const v of some) g[dist(v, c[0]) < dist(v, c[1]) ? 0 : 1].push(v);
    c = c.map((old, k) => (g[k].length ? [0, 1, 2].map(j => median(g[k].map(v => v[j]))) : old));
  }
  for (const v of odd) h[dist(v, c[0]) < dist(v, c[1]) ? 2 : 3][v[3]]++;
  return h.map(spread);
}
function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}

// Wat kan het zijn, los van het beeld? Kleine voorkeuren, in dezelfde eenheid als het bewijs uit het beeld.
function prior(sq, color, type, count) {
  const rank = color === 'w' ? +sq[1] : 9 - sq[1];
  const file = sq[0];
  if (type === 'p') return rank === 1 || rank === 8 ? -1e6 : rank === 2 ? 45 : rank <= 5 ? 15 : -10;
  let v = rank === 1 ? 10 : rank === 2 ? -10 : 0;
  if (type === 'r') v += rank === 1 ? ('ah'.includes(file) ? 60 : 30) : -25;
  if (type === 'n' && rank === 1) v += 'bg'.includes(file) ? 40 : -20;
  if (type === 'b' && rank === 1) v += 'cf'.includes(file) ? 40 : -20;
  if (type === 'q' && rank === 1) v += file === 'd' ? 40 : 0;
  if (type === 'k') v += rank === 1 ? ('eg'.includes(file) ? 50 : 15) : -40 - 8 * Math.max(0, count - 10); // met veel stukken op het bord blijft een koning thuis
  return v;
}

// Beste verdeling van de soorten over de stukken van één kleur (Hongaarse methode op kosten[stuk][plek])
function assign(cost) {
  const n = cost.length;
  const m = cost[0].length;
  const [u, v, p, way] = [n + 1, m + 1, m + 1, m + 1].map(k => new Array(k).fill(0));
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const min = new Array(m + 1).fill(Infinity);
    const used = new Array(m + 1).fill(false);
    do {
      used[j0] = true;
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = cost[p[j0] - 1][j - 1] - u[p[j0]] - v[j];
        if (cur < min[j]) { min[j] = cur; way[j] = j0; }
        if (min[j] < delta) { delta = min[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else min[j] -= delta;
      j0 = j1;
    } while (p[j0]);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = [];
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}

// Per veld proberen of het hele beeld beter verklaard wordt met een ander stuk, of zonder stuk, als de kleuren mee mogen veranderen
function tidy(view, pieces, order) {
  let best = view.total(pieces);
  for (let round = 0; round < TIDY; round++) {
    let changed = false;
    for (const sq of order) {
      const old = pieces.find(q => q.square === sq);
      const rest = pieces.filter(q => q !== old);
      const opts = old
        ? [[rest, -EMPTY_BIAS], [[...rest, { ...old, color: old.color === 'w' ? 'b' : 'w' }], 0]]
        : ['w', 'b'].flatMap(color => ['p', 'r', 'q'].map(type => [[...rest, { square: sq, color, type }], EMPTY_BIAS]));
      for (const [next, need] of opts) {
        const v = view.total(next);
        if (v > best + need) { best = v; pieces = next; changed = true; }
      }
    }
    if (!changed) break;
  }
  return pieces;
}
// image: vervaagd beeld (smooth), H: stand van het bord met wit onderaan op rij 1.
// Geeft { pieces: [{ square, color, type, sure }], match } ; sure = 0..1 voor de soort stuk
export function guessPosition(image, H, f = null) {
  const view = new BoardView(image, H, f);
  if (!view.camera) return { pieces: [], match: 0 };
  const first = firstColors(image, H, view);
  if (!first) return { pieces: [], match: 0 };
  let pieces = [];
  // Om de beurt de kleuren leren uit wat we denken te zien, en per veld kijken wat beter past
  const order = [...SQUARES].sort((a, b) => view.region(a, 'p').distance - view.region(b, 'p').distance); // dichtbij eerst: die staan voor de rest
  for (let round = 0; round < 6; round++) {
    const p = round < FIRST ? first : view.learn(pieces);
    let changed = 0;
    for (const sq of order) {
      const old = pieces.find(q => q.square === sq);
      const rest = pieces.filter(q => q !== old);
      const opts = [];
      for (const color of 'wb') for (const type of TYPES) opts.push({ square: sq, color, type, score: view.compare(rest, [...rest, { square: sq, color, type }], p) });
      const best = opts.reduce((a, b) => (b.score > a.score ? b : a));
      const next = best.score > EMPTY_BIAS ? { square: sq, color: best.color, type: best.type } : null;
      if ((next && next.color + next.type) !== (old && old.color + old.type)) changed++;
      pieces = next ? [...rest, next] : rest;
    }
    if (!changed && round >= FIRST) break;
  }
  pieces = tidy(view, pieces, order);
  const p = view.learn(pieces);
  const scores = new Map(); // per stuk: hoe goed past elke soort?
  for (const q of pieces) {
    const rest = pieces.filter(o => o !== q);
    scores.set(q.square, TYPES.map(type => ({ type, score: view.compare(rest, [...rest, { ...q, type }], p) })));
  }
  const out = [];
  for (const color of 'wb') {
    const mine = pieces.filter(q => q.color === color);
    if (!mine.length) continue;
    const slots = Object.entries(SLOTS).flatMap(([t, n]) => new Array(n).fill(t));
    while (slots.length < mine.length) slots.push('p'); // meer dan 16: dan is er iets verkeerd gezien
    const worth = mine.map(q => Object.fromEntries(scores.get(q.square).map(o => [o.type, o.score + prior(q.square, color, o.type, pieces.length)])));
    const cost = worth.map(w => slots.map(t => -w[t] - (t === 'k' ? 500 : 0))); // er is altijd een koning
    assign(cost).forEach((k, i) => {
      const type = slots[k];
      const other = Math.max(...TYPES.filter(t => t !== type).map(t => worth[i][t]));
      out.push({ square: mine[i].square, color, type, sure: 1 / (1 + Math.exp(-(worth[i][type] - other) / 25)) });
    });
  }
  return { pieces: out, match: view.match(out, view.learn(out)) };
}

// Het patroon loopt aan de rand soms een veld door (een effen rand lijkt op donkere velden). Kijk daarom per veld naar de kleur zelf:
// zie je er de goede veldkleur, of juist de verkeerde? De beste 8 bij 8 velden zijn het bord. Geeft { H, value }.
function placeWindow(img, H) {
  const cells = new Map();
  const inner = [[], []];
  for (let i = -2; i < 10; i++) for (let j = -2; j < 10; j++) {
    const list = [];
    for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) {
      const [u, v] = apply(H, i + a / 6, j + b / 6);
      if (!(u >= 0 && v >= 0 && u < img.width - 1 && v < img.height - 1)) continue;
      const k = ((v | 0) * img.width + (u | 0)) * 4;
      list.push([img.data[k], img.data[k + 1], img.data[k + 2]]);
    }
    cells.set(i * 100 + j, list);
    if (i > 0 && j > 0 && i < 7 && j < 7) inner[(i + j) & 1].push(...list);
  }
  if (!inner[0].length || !inner[1].length) return null;
  const floor = inner.map(list => [0, 1, 2].map(c => median(list.map(p => p[c]))));
  const near = 0.4 * dist(...floor);
  const worth = (i, j) => {
    const list = cells.get(i * 100 + j);
    let s = 0;
    for (const p of list) {
      const d = floor.map(f => dist(p, f));
      if (Math.min(...d) < near) s += (d[1] < d[0]) === !!((i + j) & 1) ? 1 : -1;
    }
    return list.length ? s / list.length : -0.5;
  };
  const value = new Map([...cells.keys()].map(k => { const j = ((k + 200) % 100 + 2) % 100 - 2; return [k, worth((k - j) / 100, j)]; }));
  let best = null;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    let v = 0;
    for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) v += value.get((i + a) * 100 + j + b) / 64;
    if (v > (best?.value ?? -Infinity)) best = { i, j, value: v };
  }
  const S = multiply(H, [1, 0, best.i, 0, 1, best.j, 0, 0, 1]);
  return { H: (best.i + best.j) % 2 ? quarterTurn(S) : S, value: best.value }; // a1 blijft een donker veld
}
// Alles in één keer uit een camerabeeld: bord zoeken, aflezen, en bepalen aan welke kant wit zit. Duurt een paar tellen.
// Geeft { H, pieces } of null als er geen bord te vinden is.
export function readPosition(image) {
  const g = gray(image);
  const img = smooth(image);
  const soft = blur(g, Math.round(Math.max(g.width, g.height) / 96));
  let best = null;
  for (const found of searchBoard(g)) {
    if (!found) continue;
    let w = placeWindow(img, found.H);
    for (let k = 0; k < 2 && w; k++) { // opnieuw uitlijnen: een verschoven bord lag nog niet precies goed
      const r = alignBoard(g, w.H, { soft, iterations: 10 });
      const next = r.fit > 0.3 && placeWindow(img, r.H);
      if (!next || next.value <= w.value) break;
      w = next;
    }
    if (!w || w.value < 0.2 || !new BoardView(img, w.H).camera) continue;
    w.total = w.value + boardScore(g, w.H); // het eerste zegt welke velden, het tweede hoe precies
    if (w.total > (best?.total ?? 0)) best = w;
    if (best.total > 1.4) break;
  }
  if (!best || best.value < CLEAR) return null; // liever niets dan een bord vol fouten
  const one = guessPosition(img, best.H);
  // Nu we weten waar stukken staan: het bord precies uitlijnen op wat je er nog van ziet, en nog eens lezen
  const r = alignBoard(g, best.H, { soft, iterations: 10, mask: visible(g, best.H, new BoardView(img, best.H).label(one.pieces)) });
  let H = r.fit > 0.3 && new BoardView(img, r.H).camera ? r.H : best.H;
  // wit staat meestal dichter bij rij 1 dan zwart
  const mean = c => { const l = one.pieces.filter(p => p.color === c).map(p => +p.square[1]); return l.reduce((a, b) => a + b, 0) / (l.length || 1); };
  const turned = mean('w') > mean('b');
  if (turned) H = multiply(H, [-1, 0, 8, 0, -1, 8, 0, 0, 1]);
  const two = guessPosition(img, H);
  return turned || two.match > one.match ? { H, pieces: two.pieces } : { H: best.H, pieces: one.pieces };
}
