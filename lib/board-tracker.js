// Van losse camerabeelden naar zetten: bord zoeken, volgen terwijl de camera beweegt, en beslissen welke zet er gedaan is.
// Zonder DOM; js/live-camera.js levert de beelden en voert de uitkomst uit.
import { Chess } from '../vendor/chess.js';
import { smooth } from './board-vision.js';
import { gray, blur, searchBoard, variants, follow, visible, startFace, alignBoard, boardScore } from './board-finder.js';
import { BoardView, piecesOf } from './board-reader.js';

const MATCH = 0.85; // vanaf hier klopt de stelling in de app met het bord (zie BoardView.match)
const MEMORY = 0.75; // hoe zwaar eerdere beelden meetellen
const FRAMES = 4; // zoveel goede beelden achter elkaar voordat we een zet geloven
const ENOUGH = 55; // zoveel beter (log-kans) dan "er is niets gebeurd"
const AHEAD = 35; // en zoveel beter dan de op één na beste
const SLOW = 9; // blijft het beeld hetzelfde zeggen, dan is minder bewijs per beeld ook goed
const DOUBT = 80; // zoveel bewijs dat een veld anders is dan in de app,
const DOUBT_PART = 0.35; // en gemiddeld zoveel per beeldpunt van het stuk
const ASK_AFTER = 14; // na zoveel beelden zonder zekerheid: vragen
const KEEP = 0.25; // zoveel moet het beeld minstens op een dambord lijken om het te blijven volgen
const SEEK_MS = 150; // zo lang zoeken per beeld
const HAND = 0.055; // deel van het bord dat tussen twee beelden verandert als er een hand boven beweegt

const uciOf = mv => mv.from + mv.to + (mv.promotion || '');
const board = c => c.board().flat().filter(Boolean);
const legal = c => c.moves({ verbose: true }).filter(m => !m.promotion || m.promotion === 'q'); // promotie: een dame, anders zelf verbeteren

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
    else if (r.match >= MATCH) this.wrong = false;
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
    this.wrong = found.match < MATCH;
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
    const before = this.state.face;
    this.state = { H: r.H, face: r.face, mask: this.state.mask };
    // Beweegt er iets op het bord zelf (los van de camera)? Dan is er waarschijnlijk een hand bezig.
    let n = 0;
    let changed = 0;
    const mean = a => a.reduce((s, v) => s + (v || 0), 0) / a.length;
    const shift = mean(r.face) - mean(before);
    r.face.forEach((v, k) => { if (!Number.isNaN(v + before[k])) { n++; if (Math.abs(v - before[k] - shift) > 14) changed++; } });
    this.busy = changed / Math.max(1, n);
    if (this.busy > HAND) { this.reset(); return { state: 'moving' }; }

    const view = new BoardView(smooth(image), r.H, this.focus);
    if (!view.camera) return { state: 'lost' };
    this.focus = this.focus ? this.focus * 0.95 + view.camera.f * 0.05 : view.camera.f;
    const now = piecesOf(pos.fen);
    const fresh = view.learn(now);
    // kleuren langzaam laten meelopen met het licht
    this.colors = this.colors ? this.colors.map((h, i) => h.map((v, k) => v * 0.8 + fresh[i][k] * 0.2)) : fresh;
    const p = this.colors;
    this.state.mask = visible(g, r.H, view.label(now));
    if (this.fen !== pos.fen) { this.fen = pos.fen; this.reset(); }

    const exclude = this.rejected.get(pos.fen) || new Set();
    const list = this.candidates(view, now, pos, exclude, p);
    this.frames++;
    for (const c of list) this.sum.set(c.key, { ...c, total: (this.sum.get(c.key)?.total ?? 0) * MEMORY + c.score, seen: this.frames });
    const weight = (1 - MEMORY ** this.frames) / (1 - MEMORY);
    const ranked = [...this.sum.values()].filter(c => c.seen > this.frames - 3).map(c => ({ ...c, avg: c.total / weight })).sort((a, b) => b.avg - a.avg);
    // Een extra zet erbij die je nauwelijks ziet, is geen beter verhaal dan alleen de eerste zet
    let a = ranked[0];
    const simple = a?.kind === 'two' && ranked.find(c => c.kind === 'next' && c.ucis[0] === a.ucis[0]);
    if (simple && a.avg - simple.avg < 2 * AHEAD) a = simple;
    const b = ranked.find(c => c !== a && !(a.kind === 'next' && c.kind === 'two' && c.ucis[0] === a.ucis[0]));
    const match = view.match(now, p);
    if (match < MATCH && this.frames === 3) { // misschien een paar velden versprongen
      const best = { H: null, match: 0 };
      this.consider(smooth(image), g, r.H, now, best);
      if (best.H && best.match > Math.max(MATCH, match + 0.15)) {
        this.lock(g, best.H);
        return { state: 'same', match: best.match };
      }
    }
    this.debug = ranked.slice(0, 3);
    if (!a || a.avg < ENOUGH * 0.6) {
      if (this.frames >= FRAMES) this.rejected.delete(pos.fen);
      return { state: match < MATCH && this.frames >= FRAMES ? 'mismatch' : 'same', match, doubt: this.doubts(view, now, p) };
    }
    const need = a.kind !== 'next' ? 1.6 : this.frames >= SLOW ? 0.6 : 1; // terugnemen of twee zetten tegelijk: strenger
    const rest = b ? Math.max(0, b.avg) : 0;
    // klopt het bord na deze zet ook als geheel?
    if (!exclude.size && this.frames >= FRAMES && a.avg > ENOUGH * need && a.avg - rest > Math.max(AHEAD, 0.12 * a.avg) && view.match(a.pieces, p) > MATCH * 0.9) {
      if (this.first === a.key) {
        this.reset();
        if (a.kind === 'undo') return { state: 'same', match, action: { type: 'undo' } };
        return { state: 'same', match, action: { type: 'moves', ucis: a.ucis, replace: a.kind === 'instead' } };
      }
      this.first = a.key; // nog één beeld ter bevestiging
    } else this.first = null;
    if (this.frames >= (exclude.size ? FRAMES : ASK_AFTER) && view.match(a.pieces, p) > MATCH * 0.85) {
      const options = ranked.filter(c => c.kind === 'next' || c.kind === 'two').filter(c => c.avg > ENOUGH * 0.4).slice(0, 4);
      if (options.length) return { state: 'unclear', match, action: { type: 'ask', options } };
    }
    return { state: match < MATCH && this.frames >= ASK_AFTER ? 'mismatch' : 'unclear', match };
  }

  // Velden waar we iets anders zien dan de app denkt: een stuk dat er niet staat, of juist wel
  doubts(view, now, p) {
    const taken = new Set(now.map(q => q.square));
    const see = (square, type, scores) => {
      const o = this.odd[square] ||= { total: 0, part: 0 };
      const score = Math.max(...scores);
      o.total = o.total * 0.85 + score * 0.15;
      o.part = o.total / Math.max(1, view.region(square, type).length);
    };
    for (const q of now) see(q.square, q.type, [view.compare(now, now.filter(o => o !== q), p)]);
    for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) {
      const square = f + r;
      if (!taken.has(square)) see(square, 'p', ['w', 'b'].map(color => view.compare(now, [...now, { square, color, type: 'p' }], p)));
    }
    if (this.frames < ASK_AFTER) return [];
    return Object.keys(this.odd).filter(sq => this.odd[sq].total > DOUBT && this.odd[sq].part > DOUBT_PART);
  }

  // Alles wat er gebeurd kan zijn, met hoeveel beter dat past dan "niets"
  candidates(view, now, pos, exclude, p) {
    const out = [];
    const c = new Chess(pos.fen);
    const add = (kind, ucis, sans, pieces) => {
      const key = `${kind} ${ucis.join(' ')}`;
      if (kind !== 'undo' && exclude.has(ucis.join(' '))) return null;
      const item = { kind, key, ucis, sans, pieces, score: view.compare(now, pieces, p) };
      out.push(item);
      return item;
    };
    if (!pos.over) {
      const firsts = [];
      for (const m of legal(c)) {
        c.move(m);
        const item = add('next', [uciOf(m)], [m.san], board(c));
        if (item) firsts.push([item.score, m]);
        c.undo();
      }
      firsts.sort((a, b) => b[0] - a[0]);
      // Twee zetten vlak na elkaar: alleen als de beste losse zet het bord nog niet goed verklaart
      if (firsts.length && firsts[0][0] > ENOUGH * 0.3 || view.match(now, p) < MATCH) {
        const likely = new Set(firsts.slice(0, 5).map(x => x[1]));
        for (const [, m] of firsts) {
          c.move(m);
          for (const n of legal(c)) {
            if (!likely.has(m) && n.to !== m.to) continue; // anders alleen terugslaan
            c.move(n);
            add('two', [uciOf(m), uciOf(n)], [m.san, n.san], board(c));
            c.undo();
          }
          c.undo();
        }
      }
    }
    // Teruggenomen, of de vorige zet werd toch een andere (ook: een rokade die half gezien was)
    if (pos.prevFen) {
      const d = new Chess(pos.prevFen);
      add('undo', [], [], board(d));
      const no = this.rejected.get(pos.prevFen);
      for (const m of legal(d)) {
        const u = uciOf(m);
        if (u === pos.lastUci || no?.has(u)) continue;
        d.move(m);
        add('instead', [u], [m.san], board(d));
        d.undo();
      }
    }
    return out;
  }
}
