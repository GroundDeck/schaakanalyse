// Live bord: de zetten van een partij aan een echt bord naspelen en per zet de analyse zien.
// Halverwege instappen kan op twee manieren: de stukken goed zetten, of de eerste zetten naspelen en "Tel vanaf hier".
import { Chessground } from '../vendor/chessground.js';
import { Chess } from '../vendor/chess.js';
import { attachArrows } from './arrows.js';
import { attachFx } from './board-fx.js';
import { tacticArrows } from '../lib/tactics.js';
import { buildGame, material, pvToSan, START_FEN } from '../lib/game.js';
import { reviewGame, CLS, fenAt, fmtEval, lineEval, positionEval } from '../lib/review.js';
import { explainCandidate, candidateClass } from '../lib/explain-move.js';
import { setupFen, setupProblem, castlingPossible } from '../lib/setup.js';
import { BRUSHES, EVALBAR_HTML, markSquares, uciMove, arrow, squarePos, clsBadge, paintEvalBar, gameOverText, hexA } from './board-ui.js';
import { borrowEngines, returnEngines, poolSize } from './engine-web.js';
import * as aa from './auto-analyse.js';
import { info } from './glossary.js';
import { clsIcon, ICON } from './icons.js';
import { $, $$, h, esc as escRaw, evalWords, evClass, figHtml as esc, sanWords, matDiff } from './util.js';
import { LiveCamera } from './live-camera.js';
import * as store from './store.js';
import { freshGame, loadGame, saveGame, savedGames, removeGame, openSaved } from './live-store.js';
import { newClock, startClock, pauseClock, switchClock, checkFlag, timeLeft, clockText, winnerOnTime } from './live-clock.js';
import { playMove, playSound } from './sound.js';
import { openSheet, menuItem, toast } from './sheet.js';

const LINES = 3; // zoveel goede zetten per stelling
const MOVETIME_MS = 2500; // tijdslimiet per stelling, zodat je ook op een telefoon snel antwoord hebt
const EVENT = 'Live bord';
const NAME = { w: 'Wit', b: 'Zwart' };
const ROLES = [['k', 'king', 'Koning'], ['q', 'queen', 'Dame'], ['r', 'rook', 'Toren'], ['b', 'bishop', 'Loper'], ['n', 'knight', 'Paard'], ['p', 'pawn', 'Pion']];
const SURE = 0.8; // onder deze zekerheid zeggen we dat de soort stuk een gok is
const CASTLE_LABEL = { K: 'Wit kort', Q: 'Wit lang', k: 'Zwart kort', q: 'Zwart lang' };
const TRASH = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z"/></svg>';
// Hetzelfde plaatje als op het bord, in elke stukkenset
const pieceImg = (role, c) => `<span class="cg-wrap piece-box"><piece class="${role} ${c === 'w' ? 'white' : 'black'}"></piece></span>`;

let active = null;
// #/live?fen=… opent het bord meteen met die stelling, #/live?partij=… een bewaarde partij
export async function renderLive(root, params) {
  cleanupLive();
  root.innerHTML = '';
  const openings = await store.openings().catch(() => null);
  if (!location.hash.startsWith('#/live')) return; // intussen al naar een andere pagina
  cleanupLive();
  const fen = params?.get('fen');
  const saved = params?.get('partij');
  if (saved) openSaved(saved);
  if (fen || saved) history.replaceState(null, '', '#/live'); // herladen mag de ingevoerde zetten niet wissen
  active = new LiveView(root, openings);
  if (fen) {
    const [board, turn = 'w', castling = '-'] = fen.split(' ');
    const full = setupFen(board, turn, [...castling]);
    if (!setupProblem(full)) active.startFrom(full);
  }
}
export function cleanupLive() {
  active?.destroy();
  active = null;
}

class LiveView {
  constructor(root, openings) {
    this.root = root;
    this.openings = openings;
    this.s = loadGame(); // de partij blijft bewaard (telefoon op slot, pagina herladen)
    this.view = this.s.ucis.length; // de stelling op het bord: na zoveel zetten
    this.showBest = store.setting('liveBest');
    this.setup = null; // stukken aan het goed zetten
    this.sheet = null; // open venster (menu, vraag of formulier): valt over de pagina heen, dus er verspringt niets
    this.doubt = []; // velden waar de camera iets anders ziet dan hier staat
    this.partial = null; // tussenstand van de engine voor de stelling op het bord
    this.jobs = new Map(); // engine -> { fen, aborted }
    this.engines = [];
    this.layout();
    this.rebuild();
    this.onKey = e => this.key(e);
    window.addEventListener('keydown', this.onKey);
    aa.pause(); // achtergrond-analyse even stil, zodat het live bord alle rekenkracht krijgt
    this.enginesP = borrowEngines(Math.min(2, poolSize()));
    this.enginesP.then(list => { if (!this.dead) { this.engines = list; this.pump(); } }, e => {
      this.engineError = e?.message || 'onbekende fout';
      if (!this.dead) this.renderPanel();
    });
    this.update();
    this.clockT = setInterval(() => this.tickClock(), 100);
  }

  destroy() {
    this.dead = true;
    clearInterval(this.clockT);
    window.removeEventListener('keydown', this.onKey);
    clearTimeout(this.partialT);
    this.closePromotion();
    this.sheet?.close();
    this.cam?.destroy();
    this.enginesP.then(() => returnEngines({ stop: true }), () => {});
    aa.resume();
    this.cg.destroy();
  }

  layout() {
    this.root.innerHTML = `
      <div class="review live">
        <div class="board-col">
          <div class="player-bar" id="pb-top"></div>
          <div class="board-wrap">${EVALBAR_HTML}
            <div class="board-holder" id="bholder"><div class="cg-wrap" id="board"></div><div class="overlay" id="overlay"></div></div>
          </div>
          <div class="player-bar" id="pb-bottom"></div>
        </div>
        <aside class="panel">
          <div class="panel-head">${ICON.eye} Live bord</div>
          <div id="cam"></div>
          <div class="panel-body" id="pbody"></div>
          <div class="panel-nav">
            <button class="btn" data-nav="prev" title="Vorige zet (←)" aria-label="Vorige zet">${ICON.prev}</button>
            <button class="btn" data-nav="next" title="Volgende zet (→)" aria-label="Volgende zet">${ICON.next}</button>
            <button class="btn nav-best" data-nav="best" role="switch" title="Beste volgende zet tonen of verbergen (B)">${ICON.bulb}<span>Beste zet</span></button>
            <button class="btn" data-nav="flip" title="Bord draaien (F)" aria-label="Bord draaien">${ICON.flip}</button>
            <button class="btn" data-nav="menu" title="Meer: nieuwe partij, spelermodus, namen, bewaarde partijen" aria-label="Meer">${ICON.more}<span>Meer</span></button>
          </div>
          <div class="panel-nav setup-nav hidden"></div>
        </aside>
      </div>`;
    $$('[data-nav]', this.root).forEach(b => b.addEventListener('click', () => this.nav(b.dataset.nav)));
    $('#pbody', this.root).addEventListener('click', e => { if (e.target.closest('.spoiler')) this.nav('best'); });
    this.cg = Chessground($('#board', this.root), {
      addDimensionsCssVarsTo: $('.board-wrap', this.root), // zodat .overlay en de balk precies even groot zijn als het bord (css/app.css)
      orientation: this.s.orientation,
      coordinates: true,
      ranksPosition: 'left',
      autoCastle: false,
      animation: { enabled: true, duration: 200 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, color: 'both', showDests: true, events: { after: (o, d) => this.onUserMove(o, d) } },
      draggable: { showGhost: true },
      premovable: { enabled: false },
      drawable: { enabled: true, visible: true, brushes: BRUSHES },
      events: { change: () => { if (this.setup) this.renderPanel(); } },
    });
    attachArrows(this.cg);
    attachFx(this.cg);
  }

  // ---------- partij ----------
  // Na elke verandering van de zetten: partij opnieuw opbouwen. `scored` = alleen de zetten die meetellen.
  rebuild() {
    const list = this.s.ucis.map(uciMove);
    this.game = buildGame(this.s.startFen, list);
    this.scored = this.s.skip ? buildGame(fenAt(this.game, this.s.skip), list.slice(this.s.skip)) : this.game;
    this.save();
    this.judge();
  }
  save() {
    const keep = new Set(this.game.states.map((_, i) => fenAt(this.game, i)));
    for (const fen of Object.keys(this.s.positions)) if (!keep.has(fen)) delete this.s.positions[fen];
    saveGame(this.s);
  }
  judge() {
    const positions = this.scored.states.map((_, i) => this.s.positions[fenAt(this.scored, i)]);
    this.rev = reviewGame(this.scored, positions, { openings: this.openings, neutral: true });
  }
  over(i, game = this.game) {
    const st = game.states[i];
    return st.checkmate || st.stalemate || st.insufficient || st.threefold;
  }
  outcome() {
    const n = this.s.ucis.length;
    const winner = this.game.states[n].checkmate ? (fenAt(this.game, n).split(' ')[1] === 'w' ? 'b' : 'w') : this.over(n) ? 'draw' : winnerOnTime(this.s.clock);
    return { w: '1-0', b: '0-1', draw: '1/2-1/2' }[winner] || '*';
  }
  get playing() { return this.s.mode === 'play'; }
  setMode(mode) {
    this.s.mode = mode;
    if (mode === 'watch' && this.s.clock) pauseClock(this.s.clock);
    this.save();
    this.update();
    this.pump();
  }
  ready(i) { return this.over(i) || !!this.s.positions[fenAt(this.game, i)]; }
  // De beoordeelde zet nummer `ply`, of null als hij niet meetelt of nog niet is uitgerekend
  judged(ply) { return ply > this.s.skip && this.ready(ply - 1) && this.ready(ply) ? this.rev.moves[ply - 1 - this.s.skip] : null; }
  viewFen() { return fenAt(this.game, this.view); }
  viewLines() {
    const fen = this.viewFen();
    return this.s.positions[fen]?.lines || (this.partial?.fen === fen ? this.partial.lines : []);
  }
  viewEval() {
    if (this.over(this.view)) return positionEval(this.game, [], this.view);
    const l = this.viewLines()[0];
    return l ? lineEval(l) : null;
  }

  addMove(uci) {
    const n = this.s.ucis.length;
    if (this.view < n && this.s.ucis[this.view] === uci) return this.goTo(this.view + 1);
    if (this.view < n) return this.askReplace(uci);
    this.s.ucis.push(uci);
    this.view = n + 1;
    this.changed();
    playMove(this.game.moves[n].san);
  }
  replaceFrom(uci) {
    this.s.ucis = this.s.ucis.slice(0, this.view);
    this.s.skip = Math.min(this.s.skip, this.view);
    this.addMove(uci);
  }
  // Een andere zet op een eerder moment: eerst vragen
  askReplace(uci) {
    const san = pvToSan(this.viewFen(), [uci], 1)[0];
    const later = this.s.ucis.length - this.view;
    this.syncBoard();
    this.confirm({ title: `${esc(san)} spelen?`, text: `Je kijkt naar een eerder moment. Met deze zet ${later === 1 ? 'vervalt de zet' : `vervallen de ${later} zetten`} die je daarna had ingevoerd.`, yes: 'Ja, vervangen', fn: () => this.replaceFrom(uci) });
  }
  undo() {
    if (!this.s.ucis.length) return;
    this.s.ucis.pop();
    this.view = this.s.ucis.length;
    this.s.skip = Math.min(this.s.skip, this.view);
    this.changed();
    playSound('move');
  }
  changed() {
    this.doubt = [];
    const before = this.game.moves.length;
    this.rebuild();
    const c = new Chess(fenAt(this.game, this.s.ucis.length));
    this.s.result = this.outcome();
    if (this.s.clock) {
      switchClock(this.s.clock, c.turn(), this.game.moves.slice(before).map(m => m.color));
      if (this.s.result !== '*') pauseClock(this.s.clock);
    }
    this.save();
    this.update();
    this.pump();
  }
  startFrom(fen) {
    // een nieuwe partij; de vorige staat al bij de bewaarde partijen
    const { orientation, mode, names, clock } = this.s;
    this.s = freshGame({ startFen: fen, orientation, mode, names, clock: clock && newClock(clock.base / 60, clock.inc) });
    this.view = 0;
    this.changed();
  }
  // Nieuwe partij zonder eerst te vragen: de oude is bewaard, en met één tik weer terug
  newGame(text = 'Het bord staat weer in de beginstelling.') {
    const old = this.s.ucis.length ? this.s.id : null;
    if (this.setup) this.endSetup();
    this.startFrom(START_FEN);
    toast(this.root, old ? `${text} De vorige partij is bewaard.` : text, old && ['Terugzetten', () => this.switchTo(old)]);
  }

  // ---------- bediening ----------
  key(e) {
    if (this.sheet || e.target.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
    const what = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last', f: 'flip', F: 'flip', b: 'best', B: 'best' }[e.key];
    if (what) { e.preventDefault(); this.nav(what); }
  }
  nav(what) {
    if (what === 'menu') return this.openMenu();
    if (what === 'flip') {
      this.s.orientation = this.s.orientation === 'white' ? 'black' : 'white';
      this.closePromotion();
      this.cg.set({ orientation: this.s.orientation });
      this.save();
      return this.update();
    }
    if (this.setup) return;
    if (what === 'best') {
      if (this.playing) return;
      this.showBest = !this.showBest;
      store.setSetting('liveBest', this.showBest);
      return this.update();
    }
    this.goTo({ first: 0, prev: this.view - 1, next: this.view + 1, last: this.s.ucis.length }[what]);
  }
  goTo(p) {
    const old = this.view;
    this.view = Math.max(0, Math.min(this.s.ucis.length, p));
    this.closePromotion();
    this.update();
    this.pump();
    if (this.view > old) playMove(this.game.moves[this.view - 1].san);
    else if (this.view < old) playSound('move');
  }
  onUserMove(orig, dest) {
    if (this.setup) return;
    const piece = new Chess(this.viewFen()).get(orig);
    if (piece?.type === 'p' && /[18]/.test(dest[1])) return this.choosePromotion(orig, dest, piece.color);
    this.addMove(orig + dest);
  }
  choosePromotion(orig, dest, color) {
    this.closePromotion();
    const { col, row } = squarePos(dest, this.s.orientation);
    const box = h(`<div class="promo"><div class="promo-list ${row ? 'up' : ''}" style="left:${col * 12.5}%">${['q', 'n', 'r', 'b'].map(t => {
      const [, role, label] = ROLES.find(r => r[0] === t);
      return `<button type="button" data-p="${t}" title="${label}" aria-label="${label}">${pieceImg(role, color)}</button>`;
    }).join('')}</div></div>`);
    box.addEventListener('click', e => {
      const p = e.target.closest('[data-p]')?.dataset.p;
      this.closePromotion();
      if (p) this.addMove(orig + dest + p);
      else this.syncBoard(); // ernaast getikt: zet niet gedaan
    });
    $('#bholder', this.root).append(box);
    this.promo = box;
  }
  closePromotion() {
    this.promo?.remove();
    this.promo = null;
  }

  // ---------- engine ----------
  // Eerst de stelling op het bord en die ervoor (samen de beoordeling van de zet), dan de rest, nieuwste eerst.
  wanted() {
    if (this.setup || this.playing) return [];
    const order = [this.view, this.view - 1];
    for (let i = this.s.ucis.length; i >= this.s.skip; i--) order.push(i);
    return [...new Set(order)].filter(i => i >= 0 && !this.ready(i) && (i === this.view || i >= this.s.skip)).map(i => fenAt(this.game, i));
  }
  pump() {
    if (this.dead || !this.engines.length) return;
    const wanted = this.wanted();
    const live = () => [...this.jobs.values()].filter(j => !j.aborted);
    const abort = pred => {
      for (const [eng, job] of this.jobs) if (!job.aborted && pred(job)) { job.aborted = true; eng.stop(); return; }
    };
    for (const j of live()) if (!wanted.includes(j.fen)) abort(x => x === j);
    // de stelling op het bord heeft voorrang op stellingen verderop in de rij
    const urgent = wanted.slice(0, 2);
    if (wanted[0] === this.viewFen() && !live().some(j => j.fen === wanted[0]) && live().length === this.engines.length) abort(j => !urgent.includes(j.fen));
    for (const eng of this.engines) {
      if (this.jobs.has(eng)) continue;
      const fen = wanted.find(f => !live().some(j => j.fen === f));
      if (!fen) return;
      this.run(eng, fen);
    }
  }
  async run(eng, fen) {
    const job = { fen, aborted: false };
    this.jobs.set(eng, job);
    let res = null;
    try {
      res = await eng.analyse(fen, {
        depth: store.setting('depth'), multipv: LINES, movetime: MOVETIME_MS,
        onInfo: r => { if (!job.aborted && r.depth >= 8) this.onPartial(fen, r); },
      });
    } catch (e) { console.warn('Live analyse', e); }
    this.jobs.delete(eng);
    if (this.dead) return;
    if (res && !job.aborted) {
      const lines = res.lines.map(l => ({ uci: l.uci, pv: l.pv.slice(0, 12), ...(l.mate !== undefined ? { mate: l.mate } : { cp: l.cp }) }));
      this.s.positions[fen] = { depth: res.depth, lines };
      this.save();
      this.judge();
      if (!this.setup) this.refresh();
    }
    this.pump();
  }
  onPartial(fen, r) {
    if (this.dead || this.setup || fen !== this.viewFen()) return;
    this.partial = { fen, lines: [...r.lines] };
    this.partialT ||= setTimeout(() => {
      this.partialT = null;
      if (!this.dead && !this.setup) this.refresh();
    }, 400);
  }

  // ---------- tekenen ----------
  update() {
    this.syncBoard();
    this.refresh();
  }
  // Alles behalve de stukken zelf: een nieuw engine-antwoord mag een zet die je net aan het doen bent niet afbreken
  refresh() {
    this.drawMarks();
    this.playerBars();
    paintEvalBar($('#evalbar', this.root), this.setup || this.playing ? null : this.viewEval(), this.s.orientation);
    $('.review', this.root).classList.toggle('playing', this.playing);
    $('.review', this.root).classList.toggle('has-cam', !!this.cam);
    const best = $('.nav-best', this.root);
    best.classList.toggle('active', this.showBest);
    best.setAttribute('aria-checked', this.showBest);
    $$('.panel-nav [data-nav]', this.root).forEach(b => {
      b.disabled = !['flip', 'menu'].includes(b.dataset.nav) && (!!this.setup
        || (b.dataset.nav === 'prev' && !this.view) || (b.dataset.nav === 'next' && this.view === this.s.ucis.length));
    });
    this.renderPanel();
  }
  syncBoard() {
    if (this.setup) return;
    const fen = this.viewFen();
    const chess = new Chess(fen);
    const m = this.game.moves[this.view - 1];
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    const dests = new Map();
    if (!this.over(this.view)) {
      for (const mv of chess.moves({ verbose: true })) {
        if (!dests.has(mv.from)) dests.set(mv.from, []);
        dests.get(mv.from).push(mv.to);
      }
    }
    this.cg.set({
      fen, turnColor: turn, lastMove: m ? [m.from, m.to] : undefined, check: chess.inCheck() ? turn : false,
      movable: { free: false, color: 'both', dests }, draggable: { deleteOnDropOff: false },
    });
  }
  drawMarks() {
    const ov = $('#overlay', this.root);
    ov.innerHTML = '';
    const holder = $('#bholder', this.root);
    if (this.setup) { this.cg.set({ highlight: { custom: new Map() } }); this.cg.setAutoShapes(this.unsure().map(orig => ({ orig, brush: 'tactic' }))); return; }
    const m = this.playing ? null : this.judged(this.view);
    holder.style.setProperty('--lm', m ? hexA(CLS[m.cls].color, 0.55) : 'rgba(255, 255, 51, 0.45)');
    const shapes = [];
    let squares = [];
    if (m) {
      ov.append(clsBadge(m.cls, m.to, this.s.orientation));
      const mv = this.game.moves[this.view - 1];
      try { shapes.push(...tacticArrows(mv.fenBefore, mv.uci).map(a => ({ ...a, brush: 'tactic' }))); } catch (e) { console.warn('tactiekpijlen', e); }
      // rode pijl = het antwoord dat de zet afstraft: alleen als de beste zet zichtbaar mag zijn
      const punish = m.show.arrows.some(a => a.brush === 'bad');
      if (!punish || this.showBest || this.view < this.s.ucis.length) {
        squares = m.show.squares;
        shapes.push(...m.show.arrows.filter(a => !shapes.some(x => x.orig === a.orig && (x.dest === a.dest || x.heads?.includes(a.dest)))));
      }
    }
    const custom = markSquares(squares);
    if (this.view === this.s.ucis.length) for (const sq of this.doubt) custom.set(sq, 'cam-doubt');
    this.cg.set({ highlight: { custom } });
    const best = this.showBest && !this.playing && !this.over(this.view) && this.viewLines()[0];
    if (best && !shapes.some(x => x.orig + x.dest === best.uci.slice(0, 4))) shapes.push(arrow(best.uci, 'best'));
    this.cg.setAutoShapes(shapes);
  }
  playerBars() {
    const top = this.s.orientation === 'white' ? 'b' : 'w';
    const fen = this.setup ? this.setupFen() : this.viewFen();
    const mat = material(fen);
    const turn = fen.split(' ')[1];
    let all = !this.setup && !this.playing && this.scored.moves.length > 0;
    for (let i = this.s.skip; all && i <= this.s.ucis.length; i++) all = this.ready(i);
    const bar = c => {
      const diff = c === 'w' ? mat.w - mat.b : mat.b - mat.w;
      const acc = all ? this.rev.summary[c].accuracy : null;
      const k = this.playing && !this.setup && this.s.clock;
      return `<div class="avatar ${c}">${c === 'w' ? 'W' : 'Z'}</div><span class="name">${escRaw(this.nameOf(c))}</span>${matDiff(diff)}
        ${acc !== null ? `<span class="rating" title="Nauwkeurigheid tot nu toe">${acc}%</span>` : ''}
        ${k ? `<span class="clock live-clock" data-clock="${c}"></span>` : turn === c && (this.setup || !this.over(this.view)) ? '<span class="clock active turn">aan zet</span>' : ''}`;
    };
    $('#pb-top', this.root).innerHTML = bar(top);
    $('#pb-bottom', this.root).innerHTML = bar(top === 'w' ? 'b' : 'w');
    this.paintClock();
  }

  nameOf(c) { return this.s.names[c] || NAME[c]; }

  // ---------- klok ----------
  tickClock() {
    const k = this.s.clock;
    if (!k?.since) return;
    if (checkFlag(k)) {
      this.s.result = this.outcome();
      this.save();
      playSound('end');
      this.update();
    } else this.paintClock();
  }
  paintClock() {
    const k = this.s.clock;
    for (const el of $$('[data-clock]', this.root)) {
      const c = el.dataset.clock;
      const left = timeLeft(k, c);
      el.textContent = clockText(left);
      el.classList.toggle('active', !!k.since && k.turn === c);
      el.classList.toggle('low', left < 20000);
    }
  }
  toggleClock() {
    const k = this.s.clock;
    if (k.since) pauseClock(k);
    else startClock(k, fenAt(this.game, this.s.ucis.length).split(' ')[1]);
    this.save();
    this.update();
  }

  coach(inner) { return h(`<div class="coach"><div class="face">${ICON.coach}</div><div class="bubble">${inner}</div></div>`); }
  buttons(list) {
    const row = h('<div class="coach-actions"></div>');
    for (const [html, fn, extra = ''] of list.filter(Boolean)) {
      const b = h(`<button type="button" class="btn btn-small ${extra}">${html}</button>`);
      b.addEventListener('click', fn);
      row.append(b);
    }
    return row;
  }

  renderPanel() {
    const body = $('#pbody', this.root);
    $('.setup-nav', this.root).classList.toggle('hidden', !this.setup);
    $('.panel-nav:not(.setup-nav)', this.root).classList.toggle('hidden', !!this.setup);
    const scroll = body.scrollTop;
    const listScroll = $('.movelist', body)?.scrollTop;
    body.innerHTML = '';
    if (this.setup) return this.renderSetup(body);
    if (this.engineError) body.append(h(`<div class="err">De engine start niet: ${escRaw(this.engineError)}. Herlaad de pagina.</div>`));
    this.renderMove(body);
    this.renderQuick(body);
    if (this.showBest && !this.playing && !this.over(this.view)) this.renderBest(body);
    if (this.s.ucis.length) this.renderMoves(body, listScroll);
    body.scrollTop = scroll;
  }

  // Coachtekst bij de zet die op het bord staat
  renderMove(body) {
    const mv = this.game.moves[this.view - 1];
    const over = gameOverText(new Chess(this.viewFen())) || (this.over(this.view) ? 'Remise door herhaling van zetten.' : '');
    const ev = this.viewEval();
    const evHtml = ev ? `<span class="ev ${evClass(ev)}" title="${escRaw(evalWords(ev))}">${esc(fmtEval(ev))}</span>${info('eval')}` : '<span class="ev white">…</span>';
    if (this.playing) return this.renderPlaying(body, mv, over);
    if (!mv) {
      const own = this.s.startFen !== START_FEN;
      const turn = this.s.startFen.split(' ')[1] === 'w' ? 'wit' : 'zwart';
      body.append(this.coach(`<div class="head">${own ? 'Jouw stelling' : 'Beginstelling'}${evHtml}</div><div>${this.cam ? 'Doe een zet op het echte bord, dan komt hij hier vanzelf bij. Zelf naspelen op dit bord kan ook.' : 'Speel de zetten na op dit bord, om de beurt voor wit en zwart, of laat de camera meelezen.'}${own ? ` De analyse begint vanaf hier, ${turn} is aan zet.` : ''}</div>`));
      return;
    }
    const label = `${mv.moveNo}${mv.color === 'w' ? '.' : '...'} ${mv.san}`;
    const m = this.judged(this.view);
    if (m) {
      body.append(this.coach(`<div class="head">${clsIcon(m.cls, 24)}<span title="${escRaw(sanWords(m.san))}">${esc(label)} · ${CLS[m.cls].label}</span>${evHtml}</div>
        <div>${this.moveText(m)}</div>${this.betterWhy(m) ? `<div class="bestline"><b>${esc(m.bestSan)}:</b> ${esc(this.betterWhy(m))}</div>` : ''}${over && !m.text.includes('mat') ? `<div class="bestline"><b>${esc(over)}</b></div>` : ''}`));
    } else if (this.view <= this.s.skip) {
      body.append(this.coach(`<div class="head"><span>${esc(label)}</span>${evHtml}</div><div>Deze zet telt niet mee in de analyse.</div>`));
    } else {
      body.append(this.coach(`<div class="head"><span class="spin"></span><span>${esc(label)}</span>${evHtml}</div><div>Even rekenen…</div>`));
    }
  }
  // Waarom een andere zet beter was, behalve als daarin de zet staat die nu nog verborgen is
  betterWhy(m) {
    const why = m.bestWhy;
    if (!why || this.showBest || this.view < this.s.ucis.length) return why;
    const reply = pvToSan(this.viewFen(), this.viewLines()[0]?.pv || [], 1)[0]?.replace(/[+#]$/, '');
    return reply && why.includes(reply) ? '' : why;
  }
  // "Beste zet" uit: het antwoord dat de engine nu verwacht, staat ook niet in de uitleg
  moveText(m) {
    const last = this.view === this.s.ucis.length;
    const reply = last && !this.showBest && pvToSan(this.viewFen(), this.viewLines()[0]?.pv || [], 1)[0];
    if (!reply) return esc(m.text);
    const MOVE = '(?:O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?';
    const safe = reply.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:\\d+\\.(?:\\.\\.)?\\s)?(?<![\\w-])${safe}(?![\\w-])(?:\\s(?:\\d+\\.\\s)?${MOVE})*`, 'g');
    // alleen in het deel over het antwoord; dezelfde zet in "Beter voor wit was …" hoort bij een andere stelling
    const hidden = '\u0000';
    const ANSWER = /Kans voor .*?(?= Beter voor | Met | (?:De|Het) \S+ op \S+ van |$)|het juiste antwoord \(.*?\)|(?:Slaat|Sla jij|Zwart kan het offer|Wit kan het offer|Je tegenstander kan het offer|Neem het offer) .*$/g;
    return m.text.replace(ANSWER, part => part.replace(re, hidden)).split(hidden).map(esc)
      .join('<button type="button" class="spoiler" title="Toon de beste zet">zet verborgen</button>');
  }

  renderBest(body) {
    const fen = this.viewFen();
    const turn = fen.split(' ')[1];
    const lines = this.viewLines();
    body.append(h(`<div class="section-title">Beste zetten voor ${NAME[turn].toLowerCase()} nu</div>`));
    const box = h('<div class="cands"></div>');
    if (!lines.length) box.append(h('<div class="loading">Engine rekent…</div>'));
    for (const l of lines) {
      const { cls } = candidateClass(lines[0], l, turn);
      const why = explainCandidate(fen, l.uci, { pv: l.pv, mate: l.mate, cp: l.cp, you: false, opening: this.s.startFen === START_FEN });
      const ev = lineEval(l);
      box.append(h(`<div class="cand">${clsIcon(cls, 20)}<span class="san">${esc(why.san)}</span><span class="ev ${evClass(ev)}">${esc(fmtEval(ev))}</span><span class="why">${esc(why.reasons.slice(0, 2).join(' '))}</span></div>`));
    }
    body.append(box);
  }

  renderMoves(body, scroll) {
    body.append(h('<div class="section-title">Zetten</div>'));
    const el = h('<div class="movelist"></div>');
    const ms = this.game.moves;
    if (ms[0].color === 'b') el.append(h(`<div class="no">${ms[0].moveNo}.</div>`), h('<div class="mv"></div>'));
    for (const m of ms) {
      if (m.color === 'w') el.append(h(`<div class="no">${m.moveNo}.</div>`));
      const j = this.playing ? null : this.judged(m.ply);
      const off = m.ply <= this.s.skip;
      const cell = h(`<div class="mv ${m.ply === this.view ? 'cur' : ''} ${off ? 'off' : ''}" title="${escRaw(sanWords(m.san))}${off ? ' (telt niet mee)' : j ? ` (${CLS[j.cls].label})` : ''}">${j ? clsIcon(j.cls, 18) : ''}<span>${esc(m.san)}</span></div>`);
      cell.addEventListener('click', () => this.goTo(m.ply));
      el.append(cell);
    }
    body.append(el);
    if (scroll !== undefined) el.scrollTop = scroll;
    const cur = $('.mv.cur', el);
    if (cur && (cur.offsetTop < el.scrollTop || cur.offsetTop + cur.offsetHeight > el.scrollTop + el.clientHeight)) el.scrollTop = cur.offsetTop - el.clientHeight / 2;
  }

  // Alleen wat je tijdens een partij nodig hebt; de rest staat onder "Meer"
  renderQuick(body) {
    const n = this.s.ucis.length;
    const k = this.s.clock;
    if (this.playing && k && !k.out && !this.over(n)) body.append(this.buttons([[k.since ? 'Klok stilzetten' : 'Klok starten', () => this.toggleClock(), k.since ? '' : 'btn-green btn-go']]));
    if (!this.playing && this.scored.moves.length > 1 && this.finished()) body.append(this.buttons([[`${ICON.star} Volledige analyse`, () => this.openReview(), 'btn-green btn-go']]));
    const list = [
      !this.cam && [ICON.camera, 'Camera leest mee', () => this.startCamera(), n ? '' : 'main'],
      n > 0 && (this.view === n ? [ICON.undo, 'Zet terug', () => this.undo()] : [ICON.last, 'Naar laatste zet', () => this.goTo(n)]),
      n || this.s.startFen !== START_FEN ? [ICON.newGame, 'Nieuwe partij', () => this.newGame()] : [ICON.board, 'Stukken goed zetten', () => this.startSetup()],
    ].filter(Boolean);
    const row = h('<div class="quick"></div>');
    for (const [icon, label, fn, cls = ''] of list) {
      const b = h(`<button type="button" class="${cls}">${icon}<span>${label}</span></button>`);
      b.addEventListener('click', fn);
      row.append(b);
    }
    body.append(row);
  }

  // ---------- vensters ----------
  open(title, body) {
    this.sheet?.close();
    const sheet = this.sheet = openSheet(this.root, title, body, () => { if (this.sheet === sheet) this.sheet = null; });
    return sheet;
  }
  openMenu() {
    const n = this.s.ucis.length;
    const k = this.s.clock;
    const box = h('<div class="menu"></div>');
    const group = (title, items) => {
      const list = items.filter(Boolean);
      if (!list.length) return;
      box.append(h(`<h3>${title}</h3>`));
      for (const [icon, label, sub, fn] of list) box.append(menuItem(icon, label, sub, () => { this.sheet?.close(); fn(); }));
    };
    group('Bord', [
      [ICON.newGame, 'Nieuwe partij', n ? 'Terug naar de beginstelling. Deze partij blijft bewaard.' : 'Terug naar de beginstelling.', () => this.newGame()],
      [ICON.board, 'Stukken goed zetten', 'Zelf neerzetten of door de camera laten lezen.', () => { if (!this.setup) this.startSetup(); }],
      !this.setup && this.view > 0 && this.view !== this.s.skip && [ICON.next, 'Tel vanaf hier', 'Eerdere zetten doen niet mee in de analyse.', () => { this.s.skip = this.view; this.changed(); }],
      !this.setup && this.s.skip > 0 && [ICON.retry, 'Alle zetten meetellen', '', () => { this.s.skip = 0; this.changed(); }],
    ]);
    if (!this.setup) {
      group('Meekijken of spelen', [
        this.playing ? [ICON.eye, 'Kijkermodus', 'Toon de analyse bij elke zet.', () => this.showAnalysis()]
          : [ICON.bot, 'Spelermodus', 'Speel je zelf? Dan blijft de analyse verborgen tot na de partij.', () => this.setMode('play')],
        this.playing && [ICON.clock, 'Schaakklok', k ? `${k.base / 60} minuten per speler` : 'Voor partijen op tijd.', () => this.openForm('clock')],
      ]);
      group('Partij', [
        this.scored.moves.length > 1 && !this.playing && [ICON.star, 'Volledige analyse', 'Met grafiek en nauwkeurigheid, net als je andere partijen.', () => this.askReview()],
        [ICON.people, 'Namen van de spelers', this.s.names.w || this.s.names.b ? escRaw(`${this.nameOf('w')} en ${this.nameOf('b')}`) : '', () => this.openForm('names')],
        savedGames().length > 0 && [ICON.list, 'Bewaarde partijen', `${savedGames().length} bewaard`, () => this.openForm('games')],
      ]);
    }
    if (!this.playing) box.append(h('<p class="muted small">Bedoeld om mee te kijken bij anderen. Verklap de spelers niets zolang ze bezig zijn.</p>'));
    this.open('Live bord', box);
  }

  confirm({ title = 'Weet je het zeker?', text, yes, no = 'Annuleren', fn }) {
    const box = h(`<div><p>${escRaw(text)}</p></div>`);
    box.append(this.buttons([
      [no, () => this.sheet?.close()],
      [yes, () => { this.sheet?.close(); fn(); }, 'btn-go btn-green'],
    ]));
    this.open(title, box);
  }
  finished() { return this.over(this.s.ucis.length) || !!this.s.clock?.out; }
  // Spelermodus uit: dan staat de analyse in beeld, dus eerst vragen zolang de partij nog bezig is
  showAnalysis() {
    if (this.finished() || !this.s.ucis.length) return this.setMode('watch');
    this.confirm({ title: 'Analyse nu al tonen?', text: 'De partij is nog niet afgelopen. Je kunt daarna gewoon terug naar de spelermodus.', yes: 'Toon de analyse', no: 'Verder spelen', fn: () => this.setMode('watch') });
  }
  askReview() {
    if (this.finished()) return this.openReview();
    this.confirm({ title: 'Nu al analyseren?', text: 'Er staat nog niemand mat. Je kunt daarna terug naar het live bord en verdergaan.', yes: 'Analyseer', no: 'Verder met de partij', fn: () => this.openReview() });
  }

  // ---------- formulieren ----------
  openForm(form) {
    const box = h('<div class="live-form"></div>');
    const [title, fill] = { names: ['Wie spelen er?', this.formNames], clock: ['Schaakklok', this.formClock], games: ['Bewaarde partijen', this.formGames] }[form];
    fill.call(this, box);
    this.open(title, box);
  }
  closeForm() {
    this.sheet?.close();
    this.save();
    this.update();
  }
  formNames(box) {
    const me = store.setting('user');
    for (const c of ['w', 'b']) {
      const row = h(`<label><span class="colordot ${c}"></span><span>${NAME[c]}</span><input type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="Naam" value="${escRaw(this.s.names[c])}" data-c="${c}"></label>`);
      box.append(row);
    }
    const save = () => {
      for (const el of $$('input', box)) this.s.names[el.dataset.c] = el.value.trim().replace(/["\\\[\]]/g, '');
      this.closeForm();
    };
    box.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
    if (me) box.append(h(`<p class="muted small">Speel je zelf? Vul dan “${escRaw(me)}” in, dan telt de volledige analyse mee bij jouw partijen.</p>`));
    box.append(this.buttons([['Annuleren', () => this.closeForm()], ['Opslaan', save, 'btn-go btn-green']]));
  }
  formClock(box) {
    const k = this.s.clock;
    const pick = (id, label, opts, cur) => `<label><span>${label}</span><select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    box.append(h(pick('ck-min', 'Tijd per speler', [1, 3, 5, 10, 15, 20, 30, 45, 60, 90].map(m => [m, m === 1 ? '1 minuut' : `${m} minuten`]), k ? k.base / 60 : 10)));
    box.append(h(pick('ck-inc', 'Erbij per zet', [0, 1, 2, 3, 5, 10, 15, 30].map(i => [i, i ? `${i} seconden` : 'niets']), k ? k.inc : 0)));
    box.append(h('<p class="muted small">De klok wisselt vanzelf zodra een zet is ingevoerd of door de camera is gezien. Dat laatste duurt ongeveer een seconde.</p>'));
    box.append(this.buttons([
      ['Annuleren', () => this.closeForm()],
      k && ['Zonder klok', () => { this.s.clock = null; this.closeForm(); }],
      ['Klaarzetten', () => { this.s.clock = newClock(+$('#ck-min', box).value, +$('#ck-inc', box).value); this.closeForm(); }, 'btn-go btn-green'],
    ]));
  }
  formGames(box) {
    for (const g of savedGames()) {
      const n = Math.ceil(g.ucis.length / 2);
      const row = h(`<div class="saved ${g.id === this.s.id ? 'cur' : ''}"><button type="button" class="saved-open"><b>${escRaw(g.names?.w || NAME.w)} – ${escRaw(g.names?.b || NAME.b)}</b>
        <span class="muted small">${new Date(g.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })} · ${n} ${n === 1 ? 'zet' : 'zetten'}${g.result !== '*' ? ` · ${escRaw(g.result.replace('1/2-1/2', '½-½'))}` : ''}${g.id === this.s.id ? ' · nu op het bord' : ''}</span></button>
        ${g.id === this.s.id ? '' : '<button type="button" class="btn btn-small saved-del">Verwijder</button>'}</div>`);
      $('.saved-open', row).addEventListener('click', () => this.switchTo(g.id));
      $('.saved-del', row)?.addEventListener('click', e => {
        if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Zeker weten?'; return; }
        removeGame(g.id);
        row.remove();
      });
      box.append(row);
    }
  }
  switchTo(id) {
    this.sheet?.close();
    this.doubt = [];
    if (id !== this.s.id && openSaved(id)) {
      this.s = loadGame();
      this.view = this.s.ucis.length;
      this.partial = null;
      this.cg.set({ orientation: this.s.orientation });
      this.rebuild();
    }
    this.update();
    this.pump();
  }

  // Spelermodus: alleen de laatste zet, geen oordeel. Na afloop komt de analyse.
  renderPlaying(body, mv, over) {
    const turn = NAME[this.viewFen().split(' ')[1]];
    const won = winnerOnTime(this.s.clock);
    if (won) over = `De tijd van ${this.nameOf(this.s.clock.out)} is op.`;
    const done = over || this.over(this.s.ucis.length);
    body.append(this.coach(`<div class="head">${mv ? `${esc(`${mv.moveNo}${mv.color === 'w' ? '.' : '...'} ${mv.san}`)}` : 'Klaar om te spelen'}</div><div>${over ? `<b>${esc(over)}</b> ` : `${turn} is aan zet. `}${done ? 'Bekijk nu hoe jullie speelden.' : 'De analyse blijft verborgen tot na de partij.'}</div>`));
    if (this.s.ucis.length) body.append(this.buttons([[`${ICON.star} Partij afgelopen: toon de analyse`, () => this.showAnalysis(), done ? 'btn-go btn-green' : '']]));
  }

  // ---------- camera ----------
  // Staat er nog een partij? Dan eerst vragen wat er op het echte bord staat: meestal niet wat hier nog stond.
  startCamera() {
    const n = this.s.ucis.length;
    if (!n && this.s.startFen === START_FEN) return this.openCamera();
    const box = h('<div class="menu"></div>');
    const add = (icon, label, sub, fn) => box.append(menuItem(icon, label, sub, () => { this.sheet?.close(); fn(); }));
    add(ICON.newGame, 'De beginstelling', 'Begin een nieuwe partij.', () => { this.newGame(); this.openCamera(); });
    add(ICON.camera, 'Een partij die al bezig is', 'De camera leest waar de stukken staan.', () => { this.startSetup(); this.readBoard(); });
    add(ICON.next, 'Hetzelfde als hier', n ? `Ga verder na zet ${Math.ceil(n / 2)}.` : 'Ga verder vanaf deze stelling.', () => this.openCamera());
    this.open('Wat staat er op het echte bord?', box);
  }
  openCamera() {
    const last = () => this.s.ucis.length;
    const latest = () => { this.view = last(); };
    this.cam = new LiveCamera($('#cam', this.root), {
      position: () => ({
        fen: fenAt(this.game, last()), prevFen: last() ? fenAt(this.game, last() - 1) : null, lastUci: this.s.ucis.at(-1),
        over: this.over(last()), busy: !!this.setup || !!this.promo,
      }),
      addMoves: (ucis, replace) => {
        latest();
        if (replace) { this.s.ucis.pop(); this.s.skip = Math.min(this.s.skip, last()); }
        this.s.ucis.push(...ucis);
        latest();
        this.changed();
        playMove(this.game.moves.at(-1).san);
      },
      undo: () => { latest(); this.undo(); },
      orientation: () => this.s.orientation,
      readBoard: () => { latest(); if (!this.setup) this.startSetup(); this.readBoard(); },
      restart: () => this.newGame(),
      atStart: () => !last() && this.s.startFen === START_FEN,
      doubt: list => {
        if (list.join() === this.doubt.join()) return;
        this.doubt = list;
        if (!this.setup) this.drawMarks();
      },
      pieces: found => this.boardRead(found),
      closed: () => { this.cam.destroy(); this.cam = null; this.doubt = []; if (this.setup) this.setup.reading = false; this.refresh(); },
    });
    this.refresh();
    window.scrollTo(0, 0); // camera en bord staan samen bovenaan
  }

  // De partij als PGN naar de gewone analysepagina (grafiek, nauwkeurigheid, belangrijke momenten)
  openReview() {
    const c = new Chess(this.scored.startFen);
    for (const m of this.scored.moves) c.move(uciMove(m.uci));
    const d = new Date(this.s.date);
    c.setHeader('Event', EVENT);
    c.setHeader('Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
    c.setHeader('White', this.nameOf('w'));
    c.setHeader('Black', this.nameOf('b'));
    c.setHeader('Result', this.outcome());
    if (this.scored.startFen !== START_FEN) { c.setHeader('SetUp', '1'); c.setHeader('FEN', this.scored.startFen); }
    const pgn = c.pgn();
    const rec = store.pgnToRecord(pgn);
    sessionStorage.setItem('pgn:' + rec.id, pgn);
    this.s.review = rec.id; // zodat je vanuit de analyse terug kunt naar deze partij
    this.save();
    location.hash = `#/game/${rec.id}`;
  }

  // ---------- stukken goed zetten ----------
  startSetup() {
    const [, turn, castling] = this.viewFen().split(' ');
    this.closePromotion();
    this.doubt = [];
    // rechten die nu niet kunnen omdat koning of toren weg is, komen terug als je ze terugzet
    const gone = [...'KQkq'].filter(c => !castlingPossible(this.viewFen().split(' ')[0]).includes(c));
    this.setup = { turn, rights: [...castling.replace('-', ''), ...gone], tool: null };
    this.pump();
    this.cg.set({ lastMove: undefined, check: false, movable: { free: true, color: 'both', dests: new Map() }, draggable: { deleteOnDropOff: true } });
    this.refresh();
  }
  setupFen() { return setupFen(this.cg.getFen(), this.setup.turn, this.setup.rights); }
  setBoard(fen) {
    this.cg.set({ fen, lastMove: undefined });
    this.refresh();
  }
  endSetup(fen = null) {
    this.setup = null;
    $('.setup-hit', this.root)?.remove();
    if (fen) this.startFrom(fen);
    else { this.update(); this.pump(); }
  }
  // De camera leest de stelling; wat onzeker is krijgt een cirkel, de gebruiker maakt het af
  readBoard() {
    this.setup.reading = true;
    this.setup.failed = false;
    if (!this.cam) this.openCamera();
    this.cam.read();
    this.renderPanel();
  }
  boardRead(found) {
    if (!this.setup) return;
    this.setup.reading = false;
    this.setup.failed = !found;
    if (!found) return this.renderPanel();
    // Alle stukken op hun beginrijen: dan is het de beginstelling en valt er niets te controleren
    if (found.length === 32 && found.every(p => (p.color === 'w' ? '12' : '78').includes(p.square[1]))) return this.newGame('Beginstelling gezien, de partij kan beginnen.');
    this.setup.read = new Map(found.map(p => [p.square, { ...p, role: ROLES.find(x => x[0] === p.type)[1] }]));
    this.setup.rights = [...'KQkq'];
    this.showRead();
    window.scrollTo(0, 0);
  }
  showRead() {
    this.cg.set({ fen: '8/8/8/8/8/8/8/8', lastMove: undefined });
    this.cg.setPieces(new Map([...this.setup.read].map(([sq, p]) => [sq, { role: p.role, color: p.color === 'w' ? 'white' : 'black' }])));
    this.refresh();
  }
  turnRead() {
    const now = [...this.cg.state.pieces];
    const other = sq => 'hgfedcba'['abcdefgh'.indexOf(sq[0])] + (9 - sq[1]);
    this.setup.read = new Map([...this.setup.read].map(([sq, p]) => [other(sq), p]));
    this.cg.set({ fen: '8/8/8/8/8/8/8/8' });
    this.cg.setPieces(new Map(now.map(([sq, p]) => [other(sq), p])));
    this.refresh();
  }
  // Velden waar de soort stuk een gok is, zolang de gebruiker er nog niets aan veranderd heeft
  unsure() {
    return [...(this.setup.read || [])].filter(([sq, p]) => {
      const q = this.cg.state.pieces.get(sq);
      return p.sure < SURE && q?.role === p.role && q.color[0] === p.color;
    }).map(([sq]) => sq);
  }
  // Met een gekozen stuk (of het prullenbakje) tik je op de velden; zonder keuze versleep je de stukken gewoon.
  setTool(tool) {
    this.setup.tool = this.setup.tool === tool ? null : tool;
    $('.setup-hit', this.root)?.remove();
    if (this.setup.tool) {
      const hit = h('<div class="setup-hit"></div>');
      hit.addEventListener('click', e => {
        const r = hit.getBoundingClientRect();
        const cell = v => Math.max(0, Math.min(7, Math.floor(v * 8)));
        let col = cell((e.clientX - r.left) / r.width);
        let row = cell((e.clientY - r.top) / r.height);
        if (this.s.orientation === 'black') { col = 7 - col; row = 7 - row; }
        const sq = 'abcdefgh'[col] + (8 - row);
        const t = this.setup.tool;
        const old = this.cg.state.pieces.get(sq);
        let piece;
        if (t !== 'trash') {
          piece = { role: ROLES.find(x => x[0] === t[1])[1], color: t[0] === 'w' ? 'white' : 'black' };
          if (old && old.role === piece.role && old.color === piece.color) piece = undefined; // nog een keer tikken = weg
        }
        this.cg.setPieces(new Map([[sq, piece]]));
        this.renderPanel();
      });
      $('#bholder', this.root).append(hit);
    }
    this.renderPanel();
  }
  renderSetup(body) {
    const st = this.setup;
    const fen = this.setupFen();
    const problem = setupProblem(fen);
    this.playerBars();
    this.drawMarks();
    const doubt = st.read ? this.unsure().length : 0;
    body.append(this.coach(`<div class="head">${st.reading ? '<span class="spin"></span> De camera leest het bord' : st.read ? 'Klopt dit met het echte bord?' : 'Stukken goed zetten'}</div><div>${st.reading ? 'Houd de telefoon even stil, met het hele bord in beeld.'
      : st.failed ? 'De camera kon het bord niet goed genoeg zien. Houd het hele bord in beeld, wat meer van boven, en lees het nog eens.'
        : st.tool === 'trash' ? 'Tik op de stukken die weg moeten.'
          : st.tool ? 'Tik op de velden waar dit stuk moet staan.'
            : `${doubt ? `Bij ${doubt === 1 ? 'het stuk met een cirkel' : `de ${doubt} stukken met een cirkel`} is de soort een gok. ` : ''}Sleep een stuk om het te verplaatsen, of kies er een uit de rij en tik op een veld.`}</div>`));
    const pal = h(`<div class="palette">${['w', 'b'].map(c => ROLES.map(([t, role, label]) => `<button type="button" data-tool="${c + t}" class="${st.tool === c + t ? 'on' : ''}" title="${label} (${NAME[c].toLowerCase()})" aria-label="${label} ${NAME[c].toLowerCase()}">${pieceImg(role, c)}</button>`).join('')
      + (c === 'w' ? `<button type="button" data-tool="trash" class="trash ${st.tool === 'trash' ? 'on' : ''}" title="Stukken weghalen" aria-label="Stukken weghalen">${TRASH}</button>` : '')).join('')}</div>`);
    pal.addEventListener('click', e => {
      const t = e.target.closest('[data-tool]')?.dataset.tool;
      if (t) this.setTool(t);
    });
    body.prepend(pal); // direct onder het bord, zodat je kunt kiezen en tikken zonder te schuiven
    const quick = h('<div class="quick"></div>');
    const add = (icon, label, fn, cls = '') => {
      const b = h(`<button type="button" class="${cls}">${icon}<span>${label}</span></button>`);
      b.addEventListener('click', fn);
      quick.append(b);
      return b;
    };
    if (navigator.mediaDevices?.getUserMedia) add(ICON.camera, st.reading ? 'Bezig…' : st.read || st.failed ? 'Lees opnieuw' : 'Lees met camera', () => this.readBoard(), st.read ? '' : 'main').disabled = !!st.reading;
    if (st.read) add(ICON.flip, 'Omdraaien', () => this.turnRead());
    add(ICON.newGame, 'Beginstelling', () => { st.read = null; this.setBoard(START_FEN); });
    add(TRASH, 'Leeg bord', () => { st.read = null; this.setBoard('8/8/8/8/8/8/8/8 w - - 0 1'); });
    pal.after(this.buttons(['w', 'b'].map(c => [`<span class="colordot ${c}"></span>${NAME[c]} aan zet`, () => { st.turn = c; this.renderPanel(); }, st.turn === c ? 'active' : ''])), quick);
    const castles = castlingPossible(fen.split(' ')[0]);
    if (castles.length) {
      const box = h(`<details class="castle-rights" ${st.castleOpen ? 'open' : ''}><summary>Wie mag er nog rokeren?</summary><div>${castles.map(c => `<label><input type="checkbox" value="${c}" ${st.rights.includes(c) ? 'checked' : ''}> ${CASTLE_LABEL[c]}</label>`).join('')}</div></details>`);
      box.addEventListener('toggle', () => { st.castleOpen = box.open; });
      box.addEventListener('change', e => {
        const c = e.target.value;
        st.rights = e.target.checked ? [...st.rights, c] : st.rights.filter(x => x !== c);
        this.renderPanel();
      });
      body.append(box);
    }
    if (problem) body.append(h(`<div class="notice">${escRaw(problem)}</div>`));
    else if (this.s.ucis.length) body.append(h('<div class="notice">De analyse begint opnieuw vanaf deze stelling. De partij tot nu toe blijft bewaard.</div>'));
    // altijd in beeld, op de plek waar anders de bediening staat
    const nav = $('.setup-nav', this.root);
    nav.innerHTML = '';
    const go = this.buttons([
      ['Annuleren', () => this.endSetup()],
      ['Klaar, begin vanaf hier', () => this.endSetup(fen), 'btn-green'],
    ]);
    go.lastElementChild.disabled = !!problem || !!st.reading;
    nav.append(...go.children);
  }
}
