// Pijlen op het bord, in een eigen SVG-laag boven de stukken (in de stijl van chess.com):
//  - een paardensprong wordt getekend als L (eerst de lange kant, dan de korte), niet schuin;
//  - een pijl kan extra punten hebben onderweg (`heads`), bijv. bij een penning of x-ray: de pijl loopt door
//    het eerste doel heen naar het stuk erachter, met op beide velden een punt.
// attachArrows(cg) neemt de pijlen van cg.setAutoShapes over, en ook de hintcirkel ({ orig, brush: 'hint' }): een dikke blauwe
// ring met een witte en donkere rand, zodat hij op elk bord en om elk stuk opvalt. Andere cirkels blijven bij chessground.
// Een pijl = { orig, dest, brush, heads?: [veld, ...] }. De kleur komt uit de brushes van het bord.

const NS = 'http://www.w3.org/2000/svg';
const WIDTH = 0.2; // dikte van de lijn, in velden
const HEAD_W = 0.52; // breedte van de punt
const HEAD_L = 0.42; // lengte van de punt
const START = 0.12; // de lijn begint iets van het midden van het beginveld af
const TIP = 0.1; // de punt steekt iets voorbij het midden van het doelveld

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

// Punten van de pijl: recht, of bij een paardensprong via de hoek (lange kant eerst)
export function arrowPath(orig, dest, orientation = 'white') {
  const a = center(orig, orientation);
  const b = center(dest, orientation);
  if (!isKnightJump(orig, dest)) return [a, b];
  const corner = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]];
  return [a, corner, b];
}

const unit = (p, q) => {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
};
const fmt = n => +n.toFixed(3);

function headPolygon(tip, dir) {
  const [ux, uy] = dir;
  const base = [tip[0] - ux * HEAD_L, tip[1] - uy * HEAD_L];
  const px = -uy * HEAD_W / 2;
  const py = ux * HEAD_W / 2;
  return [tip, [base[0] + px, base[1] + py], [base[0] - px, base[1] - py]].map(p => p.map(fmt).join(',')).join(' ');
}

// SVG-elementen (als tekst) voor één pijl
export function arrowSvg(shape, color, orientation = 'white', opacity = 0.8) {
  const pts = arrowPath(shape.orig, shape.dest, orientation);
  const first = unit(pts[0], pts[1]);
  const last = unit(pts[pts.length - 2], pts[pts.length - 1]);
  const end = pts[pts.length - 1];
  const tip = [end[0] + last[0] * TIP, end[1] + last[1] * TIP];
  const line = [
    [pts[0][0] + first[0] * START, pts[0][1] + first[1] * START],
    ...pts.slice(1, -1),
    [tip[0] - last[0] * (HEAD_L - 0.02), tip[1] - last[1] * (HEAD_L - 0.02)],
  ];
  let out = `<polyline points="${line.map(p => p.map(fmt).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${WIDTH}" stroke-linejoin="miter" stroke-linecap="butt"/>`;
  out += `<polygon points="${headPolygon(tip, last)}" fill="${color}"/>`;
  // extra punten onderweg (alleen op een rechte pijl)
  for (const sq of shape.heads || []) {
    if (pts.length !== 2) break;
    const c = center(sq, orientation);
    out += `<polygon points="${headPolygon([c[0] + last[0] * TIP, c[1] + last[1] * TIP], last)}" fill="${color}"/>`;
  }
  // één groep met doorzichtigheid: waar lijn en punt overlappen wordt het niet donkerder
  return `<g opacity="${opacity}">${out}</g>`;
}

const isRing = s => s.brush === 'hint' && !s.dest;
function ringSvg(sq, orientation) {
  const [x, y] = center(sq, orientation).map(fmt);
  const ring = (cls, w) => `<circle class="${cls}" cx="${x}" cy="${y}" r="0.42" fill="none" stroke-width="${w}"/>`;
  return `<g class="hint-ring" style="transform-origin:${x}px ${y}px">${ring('edge', 0.17)}${ring('light', 0.14)}${ring('ink', 0.085)}</g>`;
}

export function attachArrows(cg) {
  const origSet = cg.setAutoShapes.bind(cg);
  const origConfig = cg.set.bind(cg);
  const origToggle = cg.toggleOrientation.bind(cg);
  let arrows = [];
  let rings = [];
  const layer = () => {
    const container = cg.state.dom.elements.container;
    let svg = container.querySelector(':scope > svg.arrow-layer');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'arrow-layer');
      svg.setAttribute('viewBox', '0 0 8 8');
      svg.setAttribute('preserveAspectRatio', 'none');
      container.append(svg);
    }
    return svg;
  };
  const draw = () => {
    const brushes = cg.state.drawable.brushes || {};
    const o = cg.state.orientation;
    layer().innerHTML = arrows.map(s => {
      const b = brushes[s.brush] || {};
      return arrowSvg(s, s.color || b.color || '#ffaa00', o, s.opacity ?? b.opacity ?? 0.8);
    }).join('') + rings.map(s => ringSvg(s.orig, o)).join('');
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
