// Levendige stukken: een stuk helt mee als het schuift en wiebelt als het iets slaat, een lange zet laat kort zijn pad zien
// (een paard zijn L), bij schaak licht de lijn naar de koning op en trilt hij, bij mat valt hij om.
// attachFx(cg) kijkt mee met cg.set: hij vergelijkt de stukken voor en na, en doet alleen iets bij precies één zet vooruit.
// Alles duurt minder dan een halve seconde na de zet en houdt niets op. Instelling `lively`: vol | rustig | uit.
import * as store from './store.js';
import { Chess } from '../vendor/chess.js';

const NS = 'http://www.w3.org/2000/svg';
const EASE = 'cubic-bezier(.65, 0, .35, 1)'; // zelfde verloop als het schuiven van chessground
// lean = graden meehellen, shake = graden wiebelen bij slaan, trail = zichtbaarheid van het pad
const LEVELS = {
  vol: { move: 170, lean: 9, shake: 17, grow: 1.14, trail: 0.85 },
  rustig: { move: 190, lean: 0, shake: 8, grow: 1.05, trail: 0.5 },
};
const CALM_MS = 220;

export function fxLevel() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if (!('composite' in (window.KeyframeEffect?.prototype || {}))) return null; // oudere browser: gewoon schuiven
  return LEVELS[store.setting('lively')] || null;
}
export const moveMs = () => fxLevel()?.move ?? CALM_MS;

let gradNo = 0;
const file = sq => sq.charCodeAt(0) - 97;
const rank = sq => sq.charCodeAt(1) - 49;
const center = (sq, white) => [(white ? file(sq) : 7 - file(sq)) + 0.5, (white ? 7 - rank(sq) : rank(sq)) + 0.5];

// Is `now` precies één zet verder dan `prev`? Dan { piece, capture }, anders null
export function oneMove(prev, now, from, to) {
  const before = prev.get(from);
  const after = now.get(to);
  if (!before || !after || before.color !== after.color || now.has(from) || (before.role !== after.role && before.role !== 'pawn')) return null;
  let changed = 0;
  let gone = 0;
  for (const sq of new Set([...prev.keys(), ...now.keys()])) {
    const a = prev.get(sq);
    const b = now.get(sq);
    if (a?.role !== b?.role || a?.color !== b?.color) changed++;
  }
  for (const p of prev.values()) if (p.color !== before.color) gone++;
  for (const p of now.values()) if (p.color !== before.color) gone--;
  // rokade raakt vier velden, slaan en passant drie, elke andere zet twee
  if (changed > 4 || gone > 1 || gone < 0) return null;
  return { piece: after, role: before.role, capture: gone === 1 };
}

function pieceAt(cg, sq, fading = false) {
  for (const el of cg.state.dom.elements.board.children) {
    if (el.tagName === 'PIECE' && el.cgKey === sq && el.classList.contains('fading') === fading) return el;
  }
  return null;
}

export function attachFx(cg) {
  const origSet = cg.set.bind(cg);
  let prev = new Map(cg.state.pieces);
  let running = [];
  let hangKey = '';
  let hangers = [];
  const stop = () => {
    hangKey = '';
    hangers = [];
    for (const x of running) x();
    running = [];
  };
  // boven op de plek die chessground het stuk geeft
  const act = (el, frames, opts, composite = 'add') => {
    if (!el) return;
    const a = el.animate(frames, { composite, ...opts });
    running.push(() => a.cancel());
  };
  const layer = () => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'fx-layer');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('preserveAspectRatio', 'none');
    cg.state.dom.elements.board.append(svg);
    running.push(() => svg.remove());
    return svg;
  };
  const once = (html, frames, opts) => {
    const svg = layer();
    svg.innerHTML = html;
    const a = svg.lastElementChild.animate(frames, { fill: 'both', ...opts });
    a.onfinish = () => svg.remove();
    return svg;
  };

  function trail(from, to, role, lv) {
    const white = cg.state.orientation === 'white';
    const [x, y] = center(from, white);
    const [u, v] = center(to, white);
    const dx = u - x;
    const dy = v - y;
    const knight = role === 'knight';
    if (!knight && Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
    const len = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / len, dx / len];
    const w = 0.3; // halve breedte bij het stuk; achteraan loopt het pad uit in een punt
    const id = `fx-g${++gradNo}`; // eigen naam: er kunnen meer borden op een pagina staan
    const corner = Math.abs(dx) > Math.abs(dy) ? [u, y] : [x, v];
    const shape = knight
      ? `<path d="M${x} ${y}L${corner}L${u} ${v}" fill="none" stroke="url(#${id})" stroke-width=".26" stroke-linejoin="round" stroke-linecap="round"/>`
      : `<path d="M${x} ${y}L${u + nx * w} ${v + ny * w}A${w} ${w} 0 0 0 ${u - nx * w} ${v - ny * w}Z" fill="url(#${id})"/>`;
    const grad = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" x2="${u}" y2="${v}"><stop offset="0" stop-color="var(--fx-trail)" stop-opacity=".12"/><stop offset=".85" stop-color="var(--fx-trail)"/></linearGradient>`;
    const total = lv.move + 330;
    const at = lv.move / total;
    const grow = knight ? 'none' : 'scale(0)';
    const svg = once(`<defs>${grad}</defs>${shape}`, [
      { transform: grow, opacity: lv.trail, easing: EASE },
      { transform: 'none', opacity: lv.trail, offset: at, easing: 'ease-out' },
      { transform: 'none', opacity: 0 },
    ], { duration: total });
    svg.lastElementChild.style.transformOrigin = `${x}px ${y}px`;
  }

  // Schaak: de lijn van het stuk dat schaak geeft naar de koning
  function checkLine(fen, king, by, wait) {
    const white = cg.state.orientation === 'white';
    const [u, v] = center(king, white);
    for (const sq of new Chess(fen).attackers(king, by)) {
      const [x, y] = center(sq, white);
      const knight = cg.state.pieces.get(sq)?.role === 'knight';
      const via = knight ? `L${Math.abs(u - x) > Math.abs(v - y) ? [u, y] : [x, v]}` : '';
      const len = knight ? 3 : Math.hypot(u - x, v - y);
      once(`<path d="M${x} ${y}${via}L${u} ${v}" fill="none" stroke="#e8321f" stroke-width=".13" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${len}"/>`, [
        { strokeDashoffset: len, opacity: 0, easing: 'ease-out' },
        { strokeDashoffset: 0, opacity: 0.9, offset: 0.35 },
        { strokeDashoffset: 0, opacity: 0.9, offset: 0.6 },
        { strokeDashoffset: 0, opacity: 0 },
      ], { duration: 620, delay: wait });
    }
  }

  function mate(king, wait, animate) {
    const el = pieceAt(cg, king);
    const [x, y] = center(king, cg.state.orientation === 'white');
    const d = x > 4 ? -1 : 1; // naar het midden van het bord, anders steekt hij over de rand
    const fall = `translate(${d * 6}%, 10%) rotate(${d * 82}deg)`;
    if (!animate) return act(el, [{ transform: fall }, { transform: fall }], { duration: 1, fill: 'forwards' });
    act(el, [
      { transform: 'rotate(0deg)' },
      { transform: `rotate(${d * -9}deg)`, offset: 0.18, easing: 'ease-in' },
      { transform: fall, offset: 0.55, easing: 'ease-out' },
      { transform: `translate(${d * 6}%, 4%) rotate(${d * 70}deg)`, offset: 0.7, easing: 'ease-in' },
      { transform: fall, offset: 0.85 },
      { transform: fall },
    ], { duration: 780, delay: wait, fill: 'forwards' });
    const svg = once(`<circle cx="${x}" cy="${y}" r="1" fill="none" stroke="#fff" stroke-width=".16"/>`, [
      { transform: 'scale(.3)', opacity: 0 },
      { transform: 'scale(.4)', opacity: 0.95, offset: 0.1, easing: 'ease-out' },
      { transform: 'scale(2.6)', opacity: 0 },
    ], { duration: 720, delay: wait + 420 });
    svg.lastElementChild.style.transformOrigin = `${x}px ${y}px`;
    svg.classList.add('above');
  }

  function play(mv, from, to, fen, lv, byHand, chess) {
    const el = pieceAt(cg, to);
    const white = cg.state.orientation === 'white';
    const dx = center(to, white)[0] - center(from, white)[0];
    const wait = byHand ? 0 : lv.move;
    const side = dx < 0 ? -1 : 1;
    if (!byHand) {
      trail(from, to, mv.role, lv);
      if (lv.lean && dx) {
        act(el, [{ transform: 'rotate(0deg)' }, { transform: `rotate(${side * lv.lean}deg)`, offset: 0.45 }, { transform: 'rotate(0deg)' }], { duration: lv.move, easing: 'ease-in-out' });
      }
      // het geslagen stuk krimpt weg onder het stuk dat eroverheen komt
      if (mv.capture) act(pieceAt(cg, to, true), [{ transform: 'scale(1)' }, { transform: `rotate(${side * 25}deg) scale(.5)` }], { duration: lv.move, easing: 'ease-in' });
    }
    if (mv.capture) {
      const r = lv.shake * side;
      act(el, [
        { transform: 'rotate(0deg) scale(1)' },
        { transform: `rotate(${r}deg) scale(${lv.grow})`, offset: 0.18 },
        { transform: `rotate(${-r * 0.7}deg) scale(${lv.grow})`, offset: 0.4 },
        { transform: `rotate(${r * 0.4}deg) scale(1.03)`, offset: 0.62 },
        { transform: `rotate(${-r * 0.18}deg) scale(1)`, offset: 0.82 },
        { transform: 'rotate(0deg) scale(1)' },
      ], { duration: 330, delay: wait, easing: 'ease-out' });
    }
    if (!chess?.inCheck()) return;
    const loser = chess.turn();
    const king = chess.findPiece({ type: 'k', color: loser })[0];
    checkLine(fen, king, loser === 'w' ? 'b' : 'w', Math.max(0, wait - 40));
    if (chess.isCheckmate()) return mate(king, wait + 120, true);
    const k = lv.lean ? 7 : 4;
    act(pieceAt(cg, king), [0, -k, k, -k * 0.7, k * 0.5, 0].map(p => ({ transform: `translateX(${p}%)` })), { duration: 340, delay: wait + 90 });
  }

  // Stukken die geslagen kunnen worden zonder dat het iets terugkost: even zachtjes trillen, een paar keer.
  // Mag bij elke hertekening opnieuw gevraagd worden: dezelfde velden lopen gewoon door.
  cg.fxHang = squares => {
    const key = squares.join();
    if (key === hangKey) return;
    for (const a of hangers) a.cancel();
    hangers = [];
    hangKey = key;
    const lv = fxLevel();
    if (!lv || !key) return;
    const r = lv.lean ? 4 : 2.5;
    const at = [0, 0.03, 0.07, 0.11, 0.15, 0.19, 0.22, 1];
    for (const sq of squares) {
      const el = pieceAt(cg, sq);
      if (!el) continue;
      const a = el.animate([0, -r, r, -r, r, -r / 2, 0, 0].map((d, i) => ({ transform: `rotate(${d}deg)`, offset: at[i] })), { composite: 'add', duration: 2600, iterations: 3, delay: lv.move + 350 });
      hangers.push(a);
      running.push(() => a.cancel());
    }
  };

  cg.set = config => {
    if (!config?.fen) return origSet(config);
    // een zet van de speler zelf staat al op het bord voordat de pagina bijwerkt
    const lv = fxLevel();
    const [from, to] = config.lastMove || [];
    const own = !!to && cg.state.pieces.has(to) && !cg.state.pieces.has(from) && prev.has(from);
    if (config.animation === undefined && cg.state.animation.enabled) cg.state.animation.duration = lv?.move ?? CALM_MS;
    origSet(config);
    const now = new Map(cg.state.pieces);
    const before = prev;
    prev = now;
    const same = before.size === now.size && [...now].every(([sq, p]) => before.get(sq)?.role === p.role && before.get(sq)?.color === p.color);
    if (same) return;
    stop();
    // liep er nog een zet, dan tekent chessground pas bij het volgende beeld: nu alvast, anders staat het stuk er nog niet
    cg.state.dom.redrawNow(true);
    if (!lv || !cg.state.animation.enabled) return;
    let chess = null;
    try { chess = new Chess(config.fen); } catch { /* losse stelling zonder koningen: geen schaak */ }
    const mv = to ? oneMove(before, now, from, to) : null;
    if (mv) play(mv, from, to, config.fen, lv, own && cg.state.stats.dragged, chess);
    else if (chess?.isCheckmate()) mate(chess.findPiece({ type: 'k', color: chess.turn() })[0], 0, false);
  };
  return cg;
}
