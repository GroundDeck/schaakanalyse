// Pijlen op het bord, in een eigen SVG-laag boven de stukken (in de stijl van chess.com):
//  - een paardensprong wordt getekend als L (eerst de lange kant, dan de korte), niet schuin. Staat daar een stuk in de weg of
//    loopt er al een pijl, dan gaat de L langs de andere, vrije kant;
//  - pijlen over dezelfde lijn (jouw dame valt aan, en de ander kan haar slaan) krijgen elk een eigen baan naast elkaar;
//  - een pijl kan extra punten hebben onderweg (`heads`), bijv. bij een penning of x-ray: een punt op het voorste stuk, en
//    daarachter een stippellijn naar het stuk erachter. Zo blijft het voorste stuk zelf goed te zien.
// attachArrows(cg) neemt de pijlen van cg.setAutoShapes over, en ook de hintcirkel ({ orig, brush: 'hint' }): een dikke blauwe
// schijf met een witte rand ACHTER het stuk, zodat hij opvalt en het stuk zelf goed te zien blijft. Andere cirkels blijven bij chessground.
// Een pijl = { orig, dest, brush, heads?: [veld, ...] }. De kleur komt uit de brushes van het bord.

const NS = 'http://www.w3.org/2000/svg';
const WIDTH = 0.2; // dikte van de lijn, in velden
const HEAD_W = 0.52; // breedte van de punt
const HEAD_L = 0.4; // lengte van de punt
const START = 0.3; // de lijn begint aan de rand van het stuk, niet eroverheen
const TIP = -0.04; // de punt stopt net voor het midden van het doelveld
const EDGE = 0.045; // donker randje
const BEHIND = 0.42; // na een stuk onderweg gaat de lijn pas aan de andere kant weer verder

const file = sq => sq.charCodeAt(0) - 97;
const rank = sq => parseInt(sq[1], 10) - 1;

// Midden van een veld in bordcoördinaten (0..8, linksboven = 0,0) voor de gegeven kant onderaan
function center(sq, orientation) {
  const white = orientation !== 'black';
  return [(white ? file(sq) : 7 - file(sq)) + 0.5, (white ? 7 - rank(sq) : rank(sq)) + 0.5];
}

// Is dit een paardensprong (1 bij 2)?
export function isKnightJump(orig, dest) {
  const dx = Math.abs(file(orig) - file(dest));
  const dy = Math.abs(rank(orig) - rank(dest));
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
}

// Punten van de pijl: recht, of bij een paardensprong via de hoek (lange kant eerst; `short` = korte kant eerst)
export function arrowPath(orig, dest, orientation = 'white', short = false) {
  const a = center(orig, orientation);
  const b = center(dest, orientation);
  if (!isKnightJump(orig, dest)) return [a, b];
  const corner = (Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1])) !== short ? [b[0], a[1]] : [a[0], b[1]];
  return [a, corner, b];
}

// De velden waar een pijl overheen loopt, zonder begin en eind
function crossed(pts) {
  const out = [];
  for (let k = 1; k < pts.length; k++) {
    const [p, q] = [pts[k - 1], pts[k]];
    const n = Math.round(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])));
    if (n && [0, n].includes(Math.min(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])))) for (let i = 1; i <= n; i++) out.push([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]);
  }
  return out.slice(0, -1).map(c => c.join());
}

// Liggen twee rechte pijlen (deels) op dezelfde lijn?
function sameLine([a, b], [c, d]) {
  const [ux, uy] = unit(a, b);
  const off = p => Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux);
  if (off(c) > 0.01 || off(d) > 0.01) return false;
  const at = p => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
  const len = at(b);
  return Math.min(len, Math.max(at(c), at(d))) - Math.max(0, Math.min(at(c), at(d))) > 0.5;
}

// Verdeel de pijlen over het bord: per pijl { pts, thin }. occupied(veldmidden) = staat daar een stuk?
export function layoutArrows(shapes, orientation = 'white', occupied = () => false) {
  const out = shapes.map(s => ({ pts: arrowPath(s.orig, s.dest, orientation), thin: false }));
  const straight = out.filter(o => o.pts.length === 2);
  const busy = new Set(straight.flatMap(o => [o.pts[0].join(), ...crossed(o.pts), o.pts[1].join()]));
  shapes.forEach((s, i) => {
    if (out[i].pts.length !== 3) return;
    const cost = pts => crossed(pts).reduce((n, c) => n + (occupied(c) ? 2 : 0) + (busy.has(c) ? 1 : 0), 0);
    const other = arrowPath(s.orig, s.dest, orientation, true);
    if (cost(other) < cost(out[i].pts)) out[i].pts = other;
    for (const c of crossed(out[i].pts)) busy.add(c);
  });
  const done = new Set();
  for (const o of straight) {
    if (done.has(o)) continue;
    const group = [o];
    for (const g of group) for (const x of straight) if (!group.includes(x) && sameLine(g.pts, x.pts)) group.push(x);
    group.forEach(g => done.add(g));
    if (group.length < 2) continue;
    const [ux, uy] = unit(...o.pts);
    const gap = group.length === 2 ? 0.36 : 0.62 / (group.length - 1);
    group.forEach((g, k) => {
      const d = (k - (group.length - 1) / 2) * gap;
      g.pts = g.pts.map(([x, y]) => [x - uy * d, y + ux * d]);
      g.thin = true;
    });
  }
  return out;
}

const unit = (p, q) => {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
};
const fmt = n => +n.toFixed(3);

function headPolygon(tip, dir, k = 1) {
  const [ux, uy] = dir;
  const base = [tip[0] - ux * HEAD_L * k, tip[1] - uy * HEAD_L * k];
  const px = (-uy * HEAD_W * k) / 2;
  const py = (ux * HEAD_W * k) / 2;
  return [tip, [base[0] + px, base[1] + py], [base[0] - px, base[1] - py]].map(p => p.map(fmt).join(',')).join(' ');
}

// SVG-elementen (als tekst) voor één pijl. pts en thin komen uit layoutArrows
export function arrowSvg(shape, color, orientation = 'white', opacity = 0.8, { pts = arrowPath(shape.orig, shape.dest, orientation), thin = false } = {}) {
  const k = thin ? 0.76 : 1;
  const along = (p, dir, d) => [p[0] + dir[0] * d, p[1] + dir[1] * d];
  const first = unit(pts[0], pts[1]);
  const last = unit(pts[pts.length - 2], pts[pts.length - 1]);
  // een stuk van de pijl: lijn met een punt aan het eind
  const part = (line, dashed, stop = TIP) => {
    const tip = along(line.at(-1), last, stop);
    const pl = [...line.slice(0, -1), along(tip, last, -(HEAD_L * k - 0.02))];
    const d = pl.map(p => p.map(fmt).join(',')).join(' ');
    const head = headPolygon(tip, last, k);
    const dash = dashed ? ' stroke-dasharray="0.2 0.13"' : '';
    // een dun donker randje eronder: zo blijven pijlen die elkaar kruisen los van elkaar, op elk bord
    return `<polyline points="${d}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="${fmt(WIDTH * k + EDGE)}"${dash}/><polygon points="${head}" stroke="#000" stroke-opacity=".45" stroke-width="${EDGE}" stroke-linejoin="round"/>`
      + `<polyline points="${d}" fill="none" stroke="${color}" stroke-width="${fmt(WIDTH * k)}"${dash}/><polygon points="${head}" fill="${color}"/>`;
  };
  // een stuk onderweg (alleen op een rechte pijl): tot daar een gewone pijl, erachter een stippellijn
  const at = pts.length === 2 ? (shape.heads || []).map(sq => {
    const c = center(sq, orientation);
    return along(pts[0], last, (c[0] - pts[0][0]) * last[0] + (c[1] - pts[0][1]) * last[1]);
  }) : [];
  let from = along(pts[0], first, START);
  let out = '';
  for (const p of at) {
    out += part([from, p], !!out, -0.2);
    from = along(p, last, BEHIND);
  }
  out += part([from, ...pts.slice(1)], at.length > 0);
  // één groep met doorzichtigheid: waar lijn en punt overlappen wordt het niet donkerder
  return `<g opacity="${opacity}">${out}</g>`;
}

const isRing = s => s.brush === 'hint' && !s.dest;
function ringSvg(sq, orientation) {
  const [x, y] = center(sq, orientation).map(fmt);
  const c = (cls, r) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
  return `<g class="hint-ring" style="transform-origin:${x}px ${y}px">${c('edge', 0.485)}${c('light', 0.465)}${c('ink', 0.405)}</g>`;
}

export function attachArrows(cg) {
  const origSet = cg.setAutoShapes.bind(cg);
  const origConfig = cg.set.bind(cg);
  const origToggle = cg.toggleOrientation.bind(cg);
  let arrows = [];
  let rings = [];
  // under = achter de stukken (in het bord zelf), anders erboven
  const layer = under => {
    const { container, board } = cg.state.dom.elements;
    const parent = under ? board : container;
    let svg = parent.querySelector(':scope > svg.arrow-layer');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'arrow-layer');
      svg.setAttribute('viewBox', '0 0 8 8');
      svg.setAttribute('preserveAspectRatio', 'none');
      parent.append(svg);
    }
    return svg;
  };
  const draw = () => {
    const brushes = cg.state.drawable.brushes || {};
    const o = cg.state.orientation;
    const taken = new Set([...cg.state.pieces.keys()].map(sq => center(sq, o).join()));
    const plan = layoutArrows(arrows, o, c => taken.has(c));
    layer().innerHTML = arrows.map((s, i) => {
      const b = brushes[s.brush] || {};
      return arrowSvg(s, s.color || b.color || '#ffaa00', o, s.opacity ?? b.opacity ?? 0.8, plan[i]);
    }).join('');
    if (rings.length || cg.state.dom.elements.board.querySelector('.hint-ring')) layer(true).innerHTML = rings.map(s => ringSvg(s.orig, o)).join('');
  };
  cg.setAutoShapes = shapes => {
    arrows = shapes.filter(s => s.dest && s.dest !== s.orig);
    rings = shapes.filter(isRing);
    origSet(shapes.filter(s => !(s.dest && s.dest !== s.orig) && !isRing(s)));
    draw();
  };
  // na draaien van het bord (en na opnieuw opbouwen door chessground) de pijlen opnieuw tekenen
  cg.set = config => { origConfig(config); if (config && 'orientation' in config) draw(); };
  cg.toggleOrientation = () => { origToggle(); draw(); };
  return cg;
}
