// Levendige stukken: een stuk schuift snel met een kort spoor achter zich aan, een geslagen stuk wordt groot en lost op,
// een pion schuift door en wordt dan pas dame, bij schaak licht de lijn naar de koning op en trilt hij, bij mat valt hij om.
// attachFx(cg) kijkt mee met cg.set: hij vergelijkt de stukken voor en na, en doet alleen iets bij precies één zet.
// Het schuiven zelf neemt hij over van chessground (die begint langzaam; dit begint snel en remt af).
// Alles is minder dan een halve seconde na de zet klaar en houdt niets op. Instelling `lively`: vol | rustig | uit.
import * as store from './store.js';
import { Chess } from '../vendor/chess.js';

const NS = 'http://www.w3.org/2000/svg';
const ease = t => 1 - (1 - t) ** 3;
const EASE = 'cubic-bezier(.215, .61, .355, 1)'; // hetzelfde verloop als `ease`
// move = ms voor een zet, streak = hoe zichtbaar het spoor is, grow = zo groot wordt een geslagen stuk
const LEVELS = {
  vol: { move: 130, streak: 0.62, grow: 1.5 },
  rustig: { move: 180, streak: 0.3, grow: 1.12 },
};
const CALM_MS = 200;
const LAG = 0.38; // de staart van het spoor loopt zoveel van de zet achter

export function fxLevel() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if (!('composite' in (window.KeyframeEffect?.prototype || {}))) return null; // oudere browser: gewoon schuiven
  return LEVELS[store.setting('lively')] || null;
}

let gradNo = 0;
const file = sq => sq.charCodeAt(0) - 97;
const rank = sq => sq.charCodeAt(1) - 49;
const center = (sq, white) => [(white ? file(sq) : 7 - file(sq)) + 0.5, (white ? 7 - rank(sq) : rank(sq)) + 0.5];

// Is `now` precies één zet verder dan `prev`? Dan { piece, role, taken: { sq, piece } | null }, anders null
export function oneMove(prev, now, from, to) {
  const before = prev.get(from);
  const after = now.get(to);
  if (!before || !after || before.color !== after.color || now.has(from) || (before.role !== after.role && before.role !== 'pawn')) return null;
  let changed = 0;
  let gone = 0;
  let taken = null;
  for (const sq of new Set([...prev.keys(), ...now.keys()])) {
    const a = prev.get(sq);
    const b = now.get(sq);
    if (a?.role === b?.role && a?.color === b?.color) continue;
    changed++;
    if (a && a.color !== before.color) taken = { sq, piece: a };
  }
  for (const p of prev.values()) if (p.color !== before.color) gone++;
  for (const p of now.values()) if (p.color !== before.color) gone--;
  // rokade raakt vier velden, slaan en passant drie, elke andere zet twee
  if (changed > 4 || gone > 1 || gone < 0) return null;
  return { piece: after, role: before.role, taken: gone === 1 ? taken : null };
}

// Eén zet terug waarbij een dame weer een pion wordt: dan [veld van de dame, veld van de pion]
function unpromoted(prev, now) {
  let pawn = null;
  let queen = null;
  for (const [sq, p] of now) if (p.role === 'pawn' && !prev.has(sq)) { if (pawn) return null; pawn = [sq, p.color]; }
  if (!pawn || rank(pawn[0]) !== (pawn[1] === 'white' ? 6 : 1)) return null;
  for (const [sq, p] of prev) {
    const q = now.get(sq);
    if (p.color === pawn[1] && p.role !== 'pawn' && (q?.role !== p.role || q.color !== p.color)) { if (queen) return null; queen = sq; }
  }
  return queen && rank(queen) === (pawn[1] === 'white' ? 7 : 0) && Math.abs(file(queen) - file(pawn[0])) <= 1 ? [queen, pawn[0]] : null;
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

  // Los stuk op het bord dat niet van chessground is (een geslagen stuk, een pion die nog dame moet worden)
  const extra = (piece, sq, frames, opts, z = 1) => {
    const [x, y] = center(sq, cg.state.orientation === 'white');
    const at = `translate(${(x - 0.5) * 100}%, ${(y - 0.5) * 100}%)`;
    const box = document.createElement('div');
    box.className = 'fx-extra';
    box.style.zIndex = z;
    const el = document.createElement('piece');
    el.className = `${piece.color} ${piece.role}`;
    box.append(el);
    cg.state.dom.elements.board.append(box);
    running.push(() => box.remove());
    const a = el.animate(frames.map(f => ({ ...f, transform: `${at} ${f.transform}` })), { fill: 'both', ...opts });
    a.onfinish = () => box.remove();
  };

  // Kort spoor achter een stuk dat ver gaat: het zit aan het stuk vast en verdwijnt zodra het stuk stilstaat
  function streak(from, to, color, lv) {
    const white = cg.state.orientation === 'white';
    const [x, y] = center(from, white);
    const [u, v] = center(to, white);
    const len = Math.hypot(u - x, v - y);
    if (len < 1.9) return;
    const id = `fx-g${++gradNo}`; // eigen naam: er kunnen meer borden op een pagina staan
    const ink = color === 'white' ? '#fff' : '#1c1a17';
    const deg = (Math.atan2(v - y, u - x) * 180) / Math.PI;
    const N = 12;
    const frames = [];
    for (let i = 0; i <= N; i++) {
      const head = ease(i / N);
      const tail = ease(Math.max(0, i / N - LAG));
      frames.push({ transform: `translate(${x + (u - x) * tail}px, ${y + (v - y) * tail}px) rotate(${deg}deg) scaleX(${Math.max(0.001, (head - tail) * len)})` });
    }
    frames.push({ ...frames[N], transform: `translate(${u}px, ${v}px) rotate(${deg}deg) scaleX(.001)` });
    frames.forEach((f, i) => { f.offset = i / (N + 1); });
    once(`<defs><linearGradient id="${id}"><stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset="1" stop-color="${ink}"/></linearGradient></defs><rect y="-.23" width="1" height=".46" fill="url(#${id})" opacity="${color === 'white' ? Math.min(1, lv.streak * 1.35) : lv.streak}"/>`,
      frames, { duration: lv.move * (N + 1) / N });
  }

  // Het geslagen stuk: schrikt even, wordt groot en lost op achter het stuk dat er nu staat
  function takenAway({ sq, piece }, wait, side, lv) {
    const big = lv.grow > 1.2;
    extra(piece, sq, [
      { transform: 'scale(1)', opacity: 1 },
      { transform: `rotate(${big ? side * 7 : 0}deg) scale(1.03)`, opacity: 1, offset: 0.22 },
      { transform: `rotate(${big ? side * -3 : 0}deg) scale(${1 + (lv.grow - 1) * 0.35})`, opacity: 0.9, offset: 0.45 },
      { transform: `translateY(-6%) scale(${lv.grow})`, opacity: 0 },
    ], { duration: 340, delay: wait });
    if (!big) return;
    const [x, y] = center(sq, cg.state.orientation === 'white');
    const svg = once(`<circle cx="${x}" cy="${y}" r=".5" fill="#000"/>`, [
      { transform: 'scale(.6)', opacity: 0.16 }, { transform: 'scale(1.05)', opacity: 0.12, offset: 0.5 }, { transform: 'scale(1.15)', opacity: 0 },
    ], { duration: 340, delay: wait, easing: 'ease-out' });
    svg.lastElementChild.style.transformOrigin = `${x}px ${y}px`;
  }

  // Schuif zelf, met de afstanden die chessground net heeft uitgerekend. `hold` = dit stuk (net gepromoveerd) komt later.
  function slide(lv, hold = null) {
    const cur = cg.state.animation.current;
    if (!cur) return;
    cg.state.animation.current = undefined;
    cg.state.dom.redrawNow(true);
    const s = cg.state.orientation === 'white' ? 1 : -1;
    for (const [sq, [dx, dy]] of cur.plan.anims) {
      if (sq === hold) continue;
      const el = pieceAt(cg, sq);
      act(el, [{ transform: `translate(${dx * s * 100}%, ${-dy * s * 100}%)` }, { transform: 'translate(0%, 0%)' }], { duration: lv.move, easing: EASE });
      act(el, [{ zIndex: 7 }, { zIndex: 7 }], { duration: lv.move });
    }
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
      { transform: 'scale(1.7)', opacity: 0 },
    ], { duration: 720, delay: wait + 420 });
    svg.lastElementChild.style.transformOrigin = `${x}px ${y}px`;
    svg.classList.add('above');
  }

  function play(mv, from, to, fen, lv, atPlace, chess) {
    const white = cg.state.orientation === 'white';
    const [x, y] = center(from, white);
    const [u, v] = center(to, white);
    const wait = atPlace ? 0 : lv.move;
    const side = u < x ? -1 : 1;
    const promoted = mv.piece.role !== mv.role;
    if (!atPlace) {
      slide(lv, promoted ? to : null);
      streak(from, to, mv.piece.color, lv);
    }
    if (mv.taken) takenAway(mv.taken, wait * 0.8, side, lv);
    const el = pieceAt(cg, to);
    if (promoted) {
      // eerst de pion naar de overkant, dan pas het nieuwe stuk
      if (!atPlace) {
        extra({ color: mv.piece.color, role: 'pawn' }, to, [{ transform: `translate(${(x - u) * 100}%, ${(y - v) * 100}%)` }, { transform: 'translate(0%, 0%)', offset: 0.75 }, { transform: 'translate(0%, 0%)' }], { duration: lv.move + 60, easing: 'ease-out' }, 7);
      }
      const late = atPlace ? 0 : lv.move + 40;
      act(el, [{ opacity: 0 }, { opacity: 0 }], { duration: late, fill: 'backwards' }, 'replace');
      act(el, [{ transform: 'translateY(-14%) scale(.55)' }, { transform: 'translateY(-10%) scale(1.22)', offset: 0.45 }, { transform: 'scale(.97)', offset: 0.78 }, { transform: 'scale(1)' }], { duration: 300, delay: late, easing: 'ease-out' });
    } else if (mv.taken) {
      act(el, [{ transform: `scale(${lv.grow > 1.2 ? 1.16 : 1.05})` }, { transform: 'scale(1)' }], { duration: 170, delay: wait * 0.8, easing: 'ease-out' });
    }
    if (!chess?.inCheck()) return;
    const loser = chess.turn();
    const king = chess.findPiece({ type: 'k', color: loser })[0];
    checkLine(fen, king, loser === 'w' ? 'b' : 'w', Math.max(0, wait - 40));
    if (chess.isCheckmate()) return mate(king, wait + 120, true);
    const k = lv.grow > 1.2 ? 7 : 4;
    act(pieceAt(cg, king), [0, -k, k, -k * 0.7, k * 0.5, 0].map(p => ({ transform: `translateX(${p}%)` })), { duration: 340, delay: wait + 90 });
  }

  // Stukken die geslagen kunnen worden zonder dat het iets terugkost: ze komen even omhoog en trillen, een paar keer.
  // Het veld eronder kleurt rood zolang de stelling er staat (css: mark-hang), zodat je het ook ziet als je net niet keek.
  // Mag bij elke hertekening opnieuw gevraagd worden: dezelfde velden lopen gewoon door.
  cg.fxHang = squares => {
    const key = squares.join();
    if (key === hangKey) return;
    for (const a of hangers) a.cancel();
    hangers = [];
    hangKey = key;
    const lv = fxLevel();
    if (!lv || !key) return;
    const big = lv.grow > 1.2;
    const r = big ? 11 : 5;
    const up = big ? 1.14 : 1.05;
    const at = [0, 0.05, 0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 1];
    for (const sq of squares) {
      const el = pieceAt(cg, sq);
      if (!el) continue;
      const a = el.animate([0, -r, r, -r, r, -r * 0.7, r * 0.4, 0, 0].map((d, i) => ({ transform: `scale(${i && i < 7 ? up : 1}) rotate(${d}deg)`, offset: at[i] })), { composite: 'add', duration: 1900, iterations: 4, delay: lv.move + 250 });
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
    if (mv) return play(mv, from, to, config.fen, lv, own && (cg.state.stats.dragged || mv.piece.role !== mv.role), chess);
    const back = unpromoted(before, now);
    slide(lv);
    if (back) {
      const [x, y] = center(back[0], cg.state.orientation === 'white');
      const [u, v] = center(back[1], cg.state.orientation === 'white');
      act(pieceAt(cg, back[1]), [{ transform: `translate(${(x - u) * 100}%, ${(y - v) * 100}%)` }, { transform: 'translate(0%, 0%)' }], { duration: lv.move, easing: EASE });
    }
    if (chess?.isCheckmate()) mate(chess.findPiece({ type: 'k', color: chess.turn() })[0], 0, false);
  };
  return cg;
}
