// Van losse camerabeelden naar zetten: bord zoeken, volgen terwijl de camera beweegt, en beslissen welke zet er gedaan is.
// Zonder DOM; js/live-camera.js levert de beelden en voert de uitkomst uit.
import { Chess } from '../vendor/chess.js';
import { smooth } from './board-vision.js';
import { apply, gray, blur, searchBoard, variants, follow, visible, startFace, alignBoard, boardScore } from './board-finder.js';
import { BoardView, piecesOf, keyOf } from './board-reader.js';

const MATCH = 0.85; // vanaf hier klopt de stelling in de app met het bord (zie BoardView.match)
const MEMORY = 0.75; // hoe zwaar eerdere beelden meetellen
const FRAMES = 5; // zoveel goede beelden achter elkaar voordat we een zet geloven
const ENOUGH = 55; // zoveel beter (log-kans) dan "er is niets gebeurd"
const AHEAD = 35; // en zoveel beter dan de op één na beste
const SLOW = 10; // blijft het beeld hetzelfde zeggen, dan is minder bewijs per beeld ook goed
const DOUBT = 80; // zoveel bewijs dat een veld anders is dan in de app,
const DOUBT_PART = 0.5; // en gemiddeld zoveel per beeldpunt van het stuk
const STRANGE = 3; // zoveel velden die ook na een zet niet kloppen: de stelling in de app is een andere
const ASK_AFTER = 20; // na zoveel beelden zonder zekerheid: vragen
const KEEP = 0.25; // zoveel moet het beeld minstens op een dambord lijken om het te blijven volgen
const SEEK_MS = 150; // zo lang zoeken per beeld
const HAND = 0.055; // deel van het bord dat tussen twee beelden verandert als er een hand boven beweegt

const SPOTS = [0, 1, 2, 3, 4, 5, 6, 7].map(a => [0.17 * Math.cos(a * Math.PI / 4), 0.17 * Math.sin(a * Math.PI / 4)]); // plekken naast het midden

const uciOf = mv => mv.from + mv.to + (mv.promotion || '');
const board = c => c.board().flat().filter(Boolean);
const legal = c => c.moves({ verbose: true }).filter(m => !m.promotion || m.promotion === 'q'); // promotie: een dame, anders zelf verbeteren

// De voet van elk veld: kleuren op een paar punten rond het midden. Zo zien we welk veld er veranderd is, los van de camerastand.
const FOOT = [[0, 0]];
for (let a = 0; a < 8; a++) for (const r of [0.14, 0.28]) FOOT.push([r * Math.cos(a * Math.PI / 4), r * Math.sin(a * Math.PI / 4)]);
function feet({ data, width, height }, H) {
  const out = new Float32Array(64 * FOOT.length * 3).fill(NaN);
  let k = 0;
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) for (const [dx, dy] of FOOT) {
    const [u, v] = apply(H, f + 0.5 + dx, r + 0.5 + dy);
    const i = (Math.round(v) * width + Math.round(u)) * 4;
    for (let c = 0; c < 3; c++, k++) if (u >= 0 && v >= 0 && u < width - 1 && v < height - 1) out[k] = data[i + c];
  }
  return out;
}
const FOOT_FOR = 25; // zoveel bewijs voor een zet per veld dat veranderd is
const FOOT_AGAINST = 10; // en tegen, per veld dat hetzelfde bleef (minder: een wit stuk op een wit veld valt nauwelijks op)
// Per veld: bewijs dat het veranderd is sinds `before` (positief) of juist niet (negatief)
function footEvidence(before, now) {
  const size = FOOT.length * 3;
  const change = [];
  for (let sq = 0; sq < 64; sq++) {
    let s = 0;
    let n = 0;
    for (let k = sq * size; k < (sq + 1) * size; k++) { const d = Math.abs(now[k] - before[k]); if (d === d) { s += d; n++; } }
    change.push(n ? s / n : NaN);
  }
  const known = change.filter(v => v === v).sort((a, b) => a - b);
  const usual = 4 + (known[known.length >> 1] || 0); // de meeste velden zijn hetzelfde gebleven
  const out = {};
  change.forEach((v, sq) => { out['abcdefgh'[sq >> 3] + (sq % 8 + 1)] = v === v ? Math.max(-FOOT_AGAINST, Math.min(FOOT_FOR, (v / usual - 2) * FOOT_FOR)) : 0; });
  return out;
}

export class BoardTracker {
  constructor() {
    this.state = null; // { H, face, mask } van het laatste beeld; null = nog zoeken
    this.search = null;
    this.wrong = false; // het bord is gevonden, maar de stelling in de app past er niet bij
    this.rejected = new Map(); // stelling (FEN) -> zetten waarvan de gebruiker zei dat ze niet kloppen
    this.lost = 0;
    this.reset();
  }
  reset() {
    this.sum = new Map(); // mogelijkheid -> opgeteld bewijs
    this.frames = 0;
    this.first = null;
    this.faces = [];
    this.odd = {}; // veld -> bewijs dat het anders is dan in de app
  }
  reject(fen, moves) {
    if (!this.rejected.has(fen)) this.rejected.set(fen, new Set());
    this.rejected.get(fen).add(moves);
    this.reset();
  }

  // Eén camerabeeld verwerken; pos is de stelling in de app: { fen, prevFen, lastUci, over }.
  // Geeft { state, H, match, action? }. state is 'searching' of wat tick teruggeeft; H = stand van het bord, null als die onbekend is.
  frame(image, pos) {
    if (!this.state) return this.seek(image, pos);
    const r = this.tick(image, pos);
    if (r.state === 'mismatch') this.wrong = true;
    else if (r.match >= MATCH && this.checked) this.wrong = false;
    if (r.gone || r.state === 'mismatch') this.state = null; // vanaf het volgende beeld opnieuw zoeken
    if (this.wrong && !r.action) r.state = 'mismatch';
    return { ...r, H: r.state === 'lost' ? null : this.state?.H ?? null };
  }
  seek(image, pos) {
    // de camera beweegt door tijdens het zoeken: onthoud de beelden, om het gevonden bord daarin bij te houden
    if (!this.search) this.trail = [];
    this.trail.push(gray(image));
    const end = Date.now() + SEEK_MS;
    let found = null;
    do found = this.find(image, pos.fen); while (!found && Date.now() < end);
    if (!found) return { state: this.wrong ? 'mismatch' : 'searching', H: null };
    if (!found.H) { this.wrong = false; return { state: 'searching', H: null, failed: true }; }
    for (const g of this.trail.slice(1)) {
      const r = follow(g, this.state);
      if (r.fit > KEEP) this.state = { H: r.H, face: r.face };
    }
    this.trail = [];
    this.wrong ||= found.match < MATCH; // pas weer goed als het grondig bekeken is, zie tick
    return { state: this.wrong ? 'mismatch' : 'same', H: this.state.H, match: found.match, found: true };
  }

  // Zoeken gaat in stapjes: roep find steeds aan tot er iets anders dan null uitkomt.
  // Geeft { H, match } (match laag = bord gevonden, maar de stelling klopt niet) of { H: null }.
  find(image, fen) {
    if (!this.search) {
      const img = smooth(image);
      const g = gray(image);
      this.search = { img, g, gen: searchBoard(g), best: { H: null, match: -Infinity } };
    }
    const { img, g, gen, best } = this.search;
    const { value, done } = gen.next();
    if (value) this.consider(img, g, value.H, piecesOf(fen), best);
    if (!done && !(best.match > MATCH + 0.1 && best.fit > 0.55)) return null;
    this.search = null;
    if (best.H) this.lock(g, best.H);
    return best;
  }
  consider(img, g, H, pieces, best) {
    for (const V of variants(g, H)) {
      const view = new BoardView(img, V);
      if (!view.camera) continue;
      view.learn(pieces);
      // de stukken wijzen de goede kant aan; het patroon telt ook mee, voor als de stelling niet klopt
      // wit is lichter dan zwart: nodig bij de beginstelling, die er van beide kanten bijna hetzelfde uitziet
      const match = view.whiteIsLighter() ? view.match(pieces) : 0;
      const c = { H: V, match, f: view.camera.f };
      if (match >= MATCH) this.polish(img, g, c, pieces);
      // past geen enkele stand bij de stukken, dan telt vooral het patroon
      c.fit = boardScore(g, c.H);
      c.total = c.match >= MATCH ? 10 + c.match + 2 * c.fit : c.fit + 0.3 * c.match;
      if (c.total > (best.total ?? -Infinity)) Object.assign(best, c);
    }
  }
  // Nu we weten waar de stukken staan: nog eens uitlijnen op wat je van het bord zelf ziet
  polish(img, g, best, pieces) {
    const soft = blur(g, Math.round(Math.max(g.width, g.height) / 96));
    let H = best.H;
    for (let k = 0; k < 3; k++) {
      const old = new BoardView(img, H);
      if (!old.camera) return;
      const r = alignBoard(g, H, { soft, iterations: 10, mask: visible(g, H, old.label(pieces)) });
      const view = r.fit && new BoardView(img, r.H);
      if (!view?.camera) return;
      view.learn(pieces);
      const match = view.match(pieces);
      H = r.H;
      if (match > best.match) Object.assign(best, { H, match });
    }
  }
  // Zelf aangewezen hoeken
  place(image, H) {
    const g = gray(image);
    const r = alignBoard(g, H, { soft: blur(g, Math.round(Math.max(g.width, g.height) / 96)), iterations: 10 });
    const better = r.fit && boardScore(g, r.H) > boardScore(g, H);
    this.lock(g, better ? r.H : H);
  }
  lock(g, H) {
    this.state = { H, face: startFace(g, H) };
    this.lost = 0;
    this.colors = null;
    this.quiet = true;
    this.checked = false;
    this.spots = new Map();
    this.nudge = 0;
    this.before = null;
    this.focus = null;
    this.reset();
  }

  // Een beeld verder, met een bekende stand. Geeft { state, match, action?, doubt? } (doubt = velden die niet kloppen):
  // state 'lost' | 'moving' | 'mismatch' | 'same' | 'unclear'
  // action { type: 'moves', ucis, replace } | { type: 'undo' } | { type: 'ask', options: [{ ucis, sans }] }
  tick(image, pos) {
    const g = gray(image);
    const r = follow(g, this.state);
    if (r.fit < KEEP) {
      this.lost++;
      this.frames = 0;
      return { state: 'lost', gone: this.lost > 12 };
    }
    this.lost = 0;
    this.state = { H: r.H, face: r.face, mask: this.state.mask };
    // Beweegt er iets op het bord zelf (los van de camera)? Dan is er waarschijnlijk een hand bezig.
    const mean = a => a.reduce((s, v) => s + (v || 0), 0) / a.length;
    const level = mean(r.face);
    this.busy = Math.max(0, ...this.faces.map((before, age) => {
      const shift = level - mean(before);
      let n = 0;
      let changed = 0;
      r.face.forEach((v, k) => { const d = v - before[k]; if (d === d) { n++; if (Math.abs(d - shift) > 14) changed++; } });
      return changed / Math.max(1, n) / (age < this.faces.length - 1 ? 1.7 : 1); // ouder beeld: het volgen wijkt dan iets meer af
    }));
    if (this.busy > HAND) {
      this.reset();
      this.faces = [r.face];
      return { state: 'moving' };
    }
    this.faces = [...this.faces, r.face].slice(-3); // ook iets ouder vergelijken: een hand kan langzaam bewegen

    const still = smooth(image);
    const view = new BoardView(still, r.H, this.focus, this.spots);
    if (!view.camera) return { state: 'lost' };
    this.focus = this.focus ? this.focus * 0.95 + view.camera.f * 0.05 : view.camera.f;
    const now = piecesOf(pos.fen);
    if (this.fen !== pos.fen) { // stukken die weg zijn, vergeten
      const here = new Set(now.map(keyOf));
      for (const k of this.spots.keys()) if (!here.has(k)) this.spots.delete(k);
    }
    const fresh = view.learn(now);
    // Kleuren langzaam laten meelopen met het licht. Lijkt er een zet gedaan, dan bijna niet: anders leren we de oude stelling
    // bij het nieuwe beeld, en verdwijnt het bewijs voor de zet vanzelf.
    const rate = this.quiet ? 0.2 : 0.02;
    this.colors = this.colors ? this.colors.map((h, i) => h.map((v, k) => v * (1 - rate) + fresh[i][k] * rate)) : fresh;
    const p = this.colors;
    this.state.mask = visible(g, r.H, view.label(now));
    if (this.fen !== pos.fen) { this.fen = pos.fen; this.before = null; this.reset(); }
    const foot = feet(still, r.H);
    this.changed = this.before && footEvidence(this.before, foot);

    const exclude = this.rejected.get(pos.fen) || new Set();
    const list = this.candidates(view, now, pos, exclude, p);
    this.frames++;
    // Een stuk staat zelden precies in het midden: zoek bij de kansrijke zetten de plek die het best past
    list.sort((x, y) => y.score - x.score);
    for (const c of list.slice(0, 8)) this.settle(view, now, c, p);
    this.quiet = list.every(c => c.look < -20);
    if (this.quiet) this.nudgePieces(view, now, p);
    for (const c of list) this.sum.set(c.key, { ...c, total: (this.sum.get(c.key)?.total ?? 0) * MEMORY + c.score, seen: this.frames });
    const weight = (1 - MEMORY ** this.frames) / (1 - MEMORY);
    const ranked = [...this.sum.values()].filter(c => c.seen > this.frames - 3).map(c => ({ ...c, avg: c.total / weight })).sort((a, b) => b.avg - a.avg);
    // Een extra zet erbij die je nauwelijks ziet, is geen beter verhaal dan alleen de eerste zet
    let a = ranked[0];
    const simple = a?.kind === 'two' && ranked.find(c => c.kind === 'next' && c.ucis[0] === a.ucis[0]);
    if (simple && a.avg - simple.avg < 2 * AHEAD) a = simple;
    const b = ranked.find(c => c !== a && !(a.kind === 'next' && c.kind === 'two' && c.ucis[0] === a.ucis[0]));
    const match = view.match(now, p);
    // Eén keer grondig, zodra we het bord volgen: is dit wel de stelling uit de app (of een zet verder)?
    if (!this.checked && this.frames >= FRAMES) {
      this.checked = true;
      if (this.strangers(still, r.H, a?.avg > ENOUGH ? a.pieces : now) > STRANGE) return { state: 'mismatch', match };
    }
    if (match < MATCH && this.frames === 3) { // misschien een paar velden versprongen
      const best = { H: null, match: 0 };
      this.consider(still, g, r.H, now, best);
      if (best.H && best.match > Math.max(MATCH, match + 0.15)) {
        this.lock(g, best.H);
        return { state: 'same', match: best.match };
      }
    }
    if (!a || a.avg < ENOUGH * 0.6) {
      // Zwak bewijs, maar wel voor precies één zet: niet zelf invullen, wel vragen
      if (a?.kind === 'next' && this.frames >= ASK_AFTER && a.avg > (this.footScore(a) >= FOOT_FOR ? 5 : 15) && a.avg - (b?.avg ?? -Infinity) > 60) {
        return { state: 'unclear', match, action: { type: 'ask', options: [a] } };
      }
      if (this.frames >= FRAMES) this.rejected.delete(pos.fen);
      // alleen onthouden hoe de velden eruitzien als er echt niets veranderd lijkt
      const quiet = this.quiet && !(this.changed && Object.values(this.changed).some(v => v === FOOT_FOR));
      if (match >= MATCH && (quiet && this.frames > 2 || this.frames > 60)) this.before = this.before ? this.before.map((v, k) => (v === v ? v * 0.8 + foot[k] * 0.2 : foot[k])) : foot;
      return { state: match < MATCH && this.frames >= FRAMES ? 'mismatch' : 'same', match, doubt: this.doubts(view, now, p) };
    }
    const need = a.kind !== 'next' ? 1.6 : this.frames >= SLOW ? 0.6 : 1; // terugnemen of twee zetten tegelijk: strenger
    const rest = b ? Math.max(0, b.avg) : 0;
    // wijzen de veranderde velden ook duidelijk deze zet aan, dan is een kleinere voorsprong genoeg
    const ahead = Math.max(AHEAD, 0.12 * a.avg) * (a.kind === 'next' && this.frames >= SLOW && b && this.footScore(a) - this.footScore(b) > FOOT_FOR ? 0.5 : 1);
    // De vorige zet terugnemen of vervangen: alleen als er daarna ook echt iets op die velden veranderd is
    const moved = a.kind !== 'undo' && a.kind !== 'instead' || this.footScore(a) >= FOOT_FOR || this.frames > 30;
    // klopt het bord na deze zet ook als geheel?
    if (moved && !exclude.size && this.frames >= FRAMES && a.avg > ENOUGH * need && a.avg - rest > ahead && view.match(a.pieces, p) > MATCH * 0.9) {
      if (this.first === a.key) {
        if (this.unexplained(view, a.pieces, p) >= STRANGE) return { state: 'mismatch', match };
        for (const q of a.pieces) if (q.spot) this.spots.set(keyOf(q), q.spot);
        this.reset();
        if (a.kind === 'undo') return { state: 'same', match, action: { type: 'undo' } };
        return { state: 'same', match, action: { type: 'moves', ucis: a.ucis, replace: a.kind === 'instead' } };
      }
      this.first = a.key; // nog één beeld ter bevestiging
    } else this.first = null;
    if (this.frames >= (exclude.size ? FRAMES : ASK_AFTER) && view.match(a.pieces, p) > MATCH * 0.85) {
      const options = ranked.filter(c => c.kind === 'next' || c.kind === 'two').filter(c => c.avg > ENOUGH * 0.4).slice(0, 4);
      if (options.length && this.unexplained(view, a.pieces, p) >= STRANGE) return { state: 'mismatch', match };
      if (options.length) return { state: 'unclear', match, action: { type: 'ask', options } };
    }
    return { state: match < MATCH && this.frames >= ASK_AFTER ? 'mismatch' : 'unclear', match };
  }

  settle(view, now, c, p) {
    const here = new Set(now.map(keyOf));
    const moved = c.pieces.filter(q => !here.has(keyOf(q)));
    if (moved.length > 2) return;
    for (const q of moved) {
      let best = null;
      for (const spot of SPOTS) {
        const pieces = c.pieces.map(o => (keyOf(o) === keyOf(q) ? { ...o, spot } : o));
        const look = view.compare(now, pieces, p);
        if (look > (best?.look ?? c.look + 5)) best = { look, pieces };
      }
      if (best) {
        c.score += best.look - c.look;
        c.look = best.look;
        c.pieces = best.pieces;
      }
    }
  }
  // De stukken die er staan: per beeld een paar een klein stukje verschuiven als dat beter past
  nudgePieces(view, now, p) {
    for (let k = 0; k < 4; k++) {
      const q = now[this.nudge++ % now.length];
      const [x, y] = this.spots.get(keyOf(q)) || [0, 0];
      let best = 4;
      for (const [dx, dy] of [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]]) {
        const spot = [x + dx, y + dy];
        if (Math.hypot(...spot) > 0.27) continue;
        const gain = view.compare(now, now.map(o => (o === q ? { ...o, spot } : o)), p);
        if (gain > best) { best = gain; this.spots.set(keyOf(q), spot); }
      }
    }
  }

  // Velden waar we iets anders zien dan de app denkt: een stuk dat er niet staat, of juist wel
  doubts(view, now, p) {
    const taken = new Set(now.map(q => q.square));
    const see = (square, type, scores) => {
      const o = this.odd[square] ||= { total: 0, part: 0 };
      const score = Math.max(...scores);
      o.total = o.total * 0.85 + score * 0.15;
      o.part = o.total / Math.max(1, view.region(square, type).all.length * view.unit);
    };
    for (const q of now) see(q.square, q.type, [view.compare(now, now.filter(o => o !== q), p)]);
    for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) {
      const square = f + r;
      if (!taken.has(square)) see(square, 'p', ['w', 'b'].map(color => view.compare(now, [...now, { square, color, type: 'p' }], p)));
    }
    if (this.frames < ASK_AFTER) return [];
    return Object.keys(this.odd).filter(sq => this.odd[sq].total > DOUBT && this.odd[sq].part > DOUBT_PART);
  }

  // Hetzelfde als unexplained, maar per veld met opnieuw geleerde kleuren: ziet meer, maar kost veel rekentijd.
  strangers(image, H, pieces) {
    const view = new BoardView(image, H, this.focus);
    const base = view.total(pieces);
    let n = 0;
    for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) {
      const square = f + r;
      const old = pieces.find(q => q.square === square);
      const rest = pieces.filter(q => q !== old);
      const other = old ? [rest, [...rest, { ...old, color: old.color === 'w' ? 'b' : 'w' }]] : ['w', 'b'].map(color => [...rest, { square, color, type: 'p' }]);
      if (other.some(o => view.total(o) - base > DOUBT)) n++;
    }
    return n;
  }
  // Hoeveel velden kloppen er na deze zet nog steeds niet? Bij een paar tegelijk staat de hele stelling anders dan in de app.
  unexplained(view, pieces, p) {
    const taken = new Set(pieces.map(q => q.square));
    let n = 0;
    const check = (square, type, look) => {
      if (look > DOUBT && look / Math.max(1, view.region(square, type).all.length * view.unit) > DOUBT_PART) n++;
    };
    for (const q of pieces) check(q.square, q.type, view.compare(pieces, pieces.filter(o => o !== q), p));
    for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) if (!taken.has(f + r)) {
      check(f + r, 'p', Math.max(...['w', 'b'].map(color => view.compare(pieces, [...pieces, { square: f + r, color, type: 'p' }], p))));
    }
    return n;
  }

  // Alles wat er gebeurd kan zijn, met hoeveel beter dat past dan "niets"
  candidates(view, now, pos, exclude, p) {
    const score = list => list.filter(o => o.kind === 'undo' || !exclude.has(o.ucis.join(' '))).map(o => {
      const look = view.compare(now, o.pieces, p);
      return { ...o, look, score: look + this.footScore(o) };
    });
    const story = this.stories(pos);
    const out = score(story.next);
    // Twee zetten vlak na elkaar: alleen als de beste losse zet het bord nog niet goed verklaart
    const firsts = [...out].sort((a, b) => b.score - a.score);
    if (firsts.length && firsts[0].score > ENOUGH * 0.3 || view.match(now, p) < MATCH) {
      const likely = new Set(firsts.slice(0, 5).map(o => o.key));
      // na een onwaarschijnlijke eerste zet alleen terugslaan bekijken
      for (const o of firsts) out.push(...score(story.after(o).filter(q => likely.has(o.key) || q.retake)));
    }
    const no = this.rejected.get(pos.prevFen);
    return out.concat(score(story.back.filter(o => !o.ucis.length || !no?.has(o.ucis[0]))));
  }
  // Zijn de velden van deze zet ook echt veranderd? Geeft de doorslag als twee zetten op hetzelfde veld uitkomen.
  footScore(o) {
    let s = 0;
    if (this.changed) for (const sq of o.squares) s += this.changed[sq];
    return s;
  }
  // De mogelijkheden bij een stelling veranderen niet per beeld: één keer uitrekenen en bewaren.
  // Elke mogelijkheid: { kind, key, ucis, sans, pieces, squares } met de stukken zoals ze daarna staan en de velden die veranderen.
  stories(pos) {
    const id = `${pos.fen}|${pos.prevFen}|${pos.lastUci}|${pos.over}`;
    if (this.story?.id === id) return this.story;
    const look = c => new Map(board(c).map(q => [q.square, q.color + q.type]));
    const start = look(new Chess(pos.fen));
    const make = (kind, moves, c) => {
      const ucis = moves.map(uciOf);
      const end = look(c);
      const squares = [...new Set([...start.keys(), ...end.keys()])].filter(sq => start.get(sq) !== end.get(sq));
      return { kind, key: `${kind} ${ucis.join(' ')}`, ucis, sans: moves.map(m => m.san), pieces: board(c), moves, squares };
    };
    const each = (c, kind, done = []) => legal(c).map(m => {
      c.move(m);
      const o = make(kind, [...done, m], c);
      c.undo();
      return o;
    });
    const c = new Chess(pos.fen);
    const later = new Map();
    // Teruggenomen, of de vorige zet werd toch een andere (ook: een rokade die half gezien was)
    const back = [];
    if (pos.prevFen) {
      const d = new Chess(pos.prevFen);
      back.push(make('undo', [], d), ...each(d, 'instead').filter(o => o.ucis[0] !== pos.lastUci));
    }
    this.story = {
      id,
      back,
      next: pos.over ? [] : each(c, 'next'),
      after(o) {
        if (!later.has(o.key)) {
          c.move(o.moves[0]);
          later.set(o.key, each(c, 'two', o.moves).map(q => ({ ...q, retake: q.moves[1].to === o.moves[0].to })));
          c.undo();
        }
        return later.get(o.key);
      },
    };
    return this.story;
  }
}
