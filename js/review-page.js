// De reviewpagina: bord + evaluatiebalk + coach + grafiek + goede zetten + verkennen + "probeer opnieuw"
// + spelen tegen de computer vanaf elke stelling.
import { Chessground } from '../vendor/chessground.js';
import { attachArrows } from './arrows.js';
import { attachFx } from './board-fx.js';
import { tacticArrows } from '../lib/tactics.js';
import { moveTimes, timeText, timeSummary, rushed } from '../lib/clock.js';
import { markSpecial, wonText, mateName } from '../lib/highlights.js';
import { gameTakeaways } from '../lib/game-summary.js';
import { Chess } from '../vendor/chess.js';
import { parseGame, material, PIECE_NAME, pvToSan, formatLine } from '../lib/game.js';
import { reviewGame, CLS, CLS_ORDER, BAD, SPECIAL, fmtEval, winPct, lineEval, fenAt, TAG_LABEL } from '../lib/review.js';
import { explainCandidate, candidateClass } from '../lib/explain-move.js';
import { analyseGameRecord, withPerspective, recordOf, recordWithPerspective, reviewOptions } from '../lib/analyse-game.js';
import { colorOf } from '../lib/chesscom.js';
import { endOfGame, endOfPosition } from '../lib/game-end.js';
import * as aa from './auto-analyse.js';
import { hanging } from '../lib/exchange.js';
import { gameMoments } from '../lib/training.js';
import { gameRating, skillGrades, baseline, SKILLS, SKILL_NL } from '../lib/skills.js';
import { info } from './glossary.js';
import { levelById, levelForRating, levelOptions } from '../lib/bot.js';
import { opponentMove, fensOf } from './opponent.js';
import { clsIcon, goldIcon, CLS_HELP, ICON, resultIcon } from './icons.js';
import { $, $$, h, esc as escRaw, nl, fmtClock, evalWords, evClass, figHtml as esc, sanWords, matDiff, rateDiff } from './util.js';
import * as store from './store.js';
import { settle } from './cloud.js';
import { favorites, toggleFavorite, starButton, setStar, noteBox } from './favorites.js';
import { gameOfReview } from './live-store.js';
import { createEngine, borrowEngines, returnEngines, poolSize, LiveAnalyser } from './engine-web.js';
import { playSound, playMove, soundEnabled, wake as wakeSound } from './sound.js';
import { offLine } from './opening-trainer.js';
import { openShare } from './share-gif.js';
import { PRACTICE_EVENT, openPractice, playOverText } from './practice.js';
import { PREVIEW_BLUE, BRUSHES, markSquares, EVALBAR_HTML, uciMove, arrow, squarePos, clsBadge, paintEvalBar, gameOverText, hexA, graphSvg, fitCloud } from './board-ui.js';

const END_MS = 3400; // zo lang staat de uitslag in beeld (gelijk aan css/app.css)
const END_HOLD_MS = 900; // zo lang doet de knop erna nog niets
const TAG_MS = 2700; // zo lang staat de naam van een tactiek bij het icoontje (gelijk aan css/app.css)
const CELEBRATE_MS = 1900; // duur van de animatie bij Briljant/Geweldig/Lastig (gelijk aan css/app.css)
const PER_POSITION_MS = 2500; // tijdslimiet per stelling bij een volledige partij-analyse
const STACKED = matchMedia('(max-width: 900px), (orientation: portrait) and (max-width: 1100px)'); // bord boven, paneel eronder (css/app.css)
const PHONE = matchMedia('(max-width: 600px)'); // gelijk aan de telefoonregels in css/app.css
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Zetten in uitlegteksten herkennen: "19... Nxe4", "Nxe4", "O-O", "exd5", "e8=Q+" …
const SAN_RE = /(?<![\w.])(?:(\d+)(\.\.\.|\.)\s?)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)([+#]?)(?![\w-])/g;
// Een losse pionzet ("e4") is in een zin vaak een veld ("op e4"); alleen klikbaar na woorden als "was", "met" …
const PAWN_INTRO = /(was|met|speel|speelt|spelen|zoals|bijvoorbeeld|dan|eerst|of|:)\s*$/i;

const VERB = {
  brilliant: 'is briljant', great: 'is geweldig', tricky: 'is lastig voor de tegenstander', best: 'is de beste zet', excellent: 'is uitstekend', good: 'is goed',
  book: 'is een boekzet', forced: 'is gedwongen', inaccuracy: 'is onnauwkeurig', mistake: 'is een fout',
  miss: 'is een gemiste kans', blunder: 'is een blunder',
};
const GOODISH = ['brilliant', 'great', 'tricky', 'best', 'excellent', 'good', 'book', 'forced'];

let activeView = null;
// Komt deze analyse van het live bord? Dan een knop om daar verder te gaan.
const liveBack = id => { const g = gameOfReview(id); return g ? `<a class="btn btn-small live-back" href="#/live?partij=${g.id}">${ICON.back} Terug naar het live bord</a>` : ''; };
const sessionAnalyses = new Map(); // oefenpartijen: alleen voor deze sessie, niet in je statistieken

// opts.record = dit record (opnieuw) analyseren, ook als er al een analyse is ("Opnieuw analyseren")
export async function renderReview(root, id, params, opts = {}) {
  activeView?.destroy();
  activeView = null;
  root.innerHTML = '';
  const shell = h(`<div class="review"><div class="board-col"><div class="player-bar"></div><div class="board-wrap"><div class="evalbar"><div class="fill" style="height:50%"></div></div><div class="board-holder"><div class="cg-wrap" id="board"></div></div></div><div class="player-bar"></div></div>
    <aside class="panel"><div class="panel-head">Partij-analyse</div>${liveBack(id)}<div class="panel-body" id="pbody"><div class="big-msg"><h2>Partij laden…</h2></div></div></aside></div>`);
  root.append(shell);
  Chessground($('#board'), { viewOnly: true, coordinates: true });
  const body = $('#pbody');
  const openingsP = store.openings(); // tegelijk met de opgeslagen analyse ophalen
  let analysis = opts.record ? null : sessionAnalyses.get(id) || await store.getAnalysis(id);
  if (!analysis && !opts.record && id.startsWith('cc-')) { await settle(2500); analysis = await store.getAnalysis(id); } // net op een ander apparaat berekend?
  if (!body.isConnected) return;
  const openings = await openingsP;
  let notice = opts.notice || null;
  // Stond er een andere gebruikersnaam ingesteld toen deze partij werd geanalyseerd? Dan nu vanuit jouw kant bekijken.
  if (analysis && !sessionAnalyses.has(id)) {
    const want = colorOf(analysis, store.setting('user'));
    if (want && want !== analysis.playerColor) {
      const old = analysis.playerColor;
      analysis = withPerspective(analysis, want, { openings });
      await store.saveAnalysis(analysis);
      notice = `${old ? `Deze partij stond opgeslagen alsof je ${escRaw(otherName(analysis, want))} was.` : 'Deze partij stond opgeslagen zonder jouw kant.'} Nu bekijk je hem vanuit jouw kant (${want === 'w' ? 'wit' : 'zwart'}).`;
    }
  }
  if (analysis && !sessionAnalyses.has(id)) analysis = await store.upgradeAnalysis(analysis);
  if (!analysis) {
    let rec = opts.record || null;
    // engines alvast opstarten terwijl de partij nog wordt opgezocht (scheelt wachten)
    aa.remove(id);
    aa.pause(); // achtergrond-analyse even stil, zodat deze partij alle rekenkracht krijgt
    const enginesP = borrowEngines(poolSize());
    enginesP.catch(() => {});
    let finished = false;
    const release = () => {
      if (finished) return;
      finished = true;
      enginesP.then(() => returnEngines({ stop: !body.isConnected }), () => {});
      aa.resume();
    };
    try {
      rec ||= (await favorites()).get(id)?.game || store.foundGames().find(g => g.id === id) || null; // bewaard met partij en al
      if (rec) { /* al bekend: opnieuw analyseren, een favoriet of eerder gevonden */ } else if (id.startsWith('cc-')) {
        body.innerHTML = '<div class="big-msg"><h2>Partij opzoeken…</h2><p>In de openbare archieven van chess.com.</p></div>';
        rec = await store.findGame(id.slice(3), (params.get('u') || '').split(',').filter(Boolean));
        if (rec) store.addFound([rec]).catch(e => console.warn('Gevonden potje bewaren', e));
      } else if (id.startsWith('pgn-')) {
        const pgn = sessionStorage.getItem('pgn:' + id);
        if (pgn) rec = store.pgnToRecord(pgn);
      }
    } catch (e) {
      release();
      body.innerHTML = `<div class="err">Kon chess.com niet bereiken: ${esc(e.message)}</div>`;
      return;
    }
    if (!rec) {
      release();
      body.innerHTML = `<div class="big-msg"><h2>Partij niet gevonden</h2><p>Deze partij staat (nog) niet in de openbare archieven van chess.com.</p>
        <p class="muted">Is de partij nog bezig? Analyse werkt alleen voor afgelopen partijen: hulp van een engine tijdens een partij is valsspelen. Net afgelopen? Probeer het over een minuutje opnieuw.</p>
        <p><a class="btn btn-green" href="#/">Naar mijn partijen</a> <a class="btn" href="#/pgn">Zoek via je tegenstander</a></p></div>`;
      return;
    }
    const practice = rec.pgn.includes(PRACTICE_EVENT);
    const depth = store.setting('depth');
    body.innerHTML = `<div class="big-msg"><h2>Partij wordt geanalyseerd</h2><p>${escRaw(rec.white.name)} – ${escRaw(rec.black.name)} · Stockfish 19 · diepte ${depth}</p><div class="progress"><div style="width:0%"></div></div><p class="muted" id="prog-txt">Engines starten…</p></div>`;
    let engines = [];
    try {
      engines = await enginesP;
      const bar = $('.progress > div', body);
      const txt = $('#prog-txt', body);
      const t0 = performance.now();
      analysis = await analyseGameRecord(engines, rec, {
        depth, multipv: 2, movetime: PER_POSITION_MS, openings,
        shouldStop: () => !body.isConnected,
        onProgress: (k, n) => {
          bar.style.width = `${(100 * k / n).toFixed(0)}%`;
          const left = k > 3 ? Math.round(((performance.now() - t0) / k) * (n - k) / 1000) : null;
          txt.textContent = `Stelling ${k} van ${n} · ${engines.length} engine${engines.length > 1 ? 's' : ''} tegelijk${left !== null ? ` · nog ±${left} s` : ''}`;
        },
      });
      if (practice) sessionAnalyses.set(id, analysis);
      else await store.saveAnalysis(analysis);
    } catch (e) {
      if (body.isConnected) body.innerHTML = `<div class="err">Analyse mislukt: ${esc(e.message)}</div>`;
      return;
    } finally {
      release();
    }
  }
  if (!body.isConnected) return;
  root.innerHTML = '';
  activeView = new ReviewView(root, analysis, openings, params, { notice, practice: sessionAnalyses.has(id) });
}
const otherName = (a, c) => (c === 'w' ? a.black?.name : a.white?.name) || 'de tegenstander';

class ReviewView {
  constructor(root, analysis, openings, params, extra = {}) {
    this.root = root;
    this.a = analysis;
    this.openings = openings;
    this.notice = extra.notice || null;
    this.practice = !!extra.practice;
    this.game = parseGame(analysis.pgn);
    this.review = reviewGame(this.game, analysis.positions, reviewOptions(analysis, this.game, { openings }));
    markSpecial(this.game, this.review, analysis.positions);
    this.n = this.game.moves.length;
    this.times = moveTimes(this.game.moves, analysis.timeControl || this.game.headers.TimeControl); // seconden per zet
    this.ply = 0;
    this.mode = 'summary';
    this.orientation = analysis.playerColor === 'b' ? 'black' : 'white';
    this.showBest = store.setting('showBest');
    this.live = new LiveAnalyser();
    this.explore = null;
    this.retry = null;
    this.play = null;
    this.preview = null;
    this.links = [];
    this.hoverLink = null;
    this.leaveT = null;
    this.chainSeq = 0;
    this.playLevelId = null;
    this.botEngine = null;
    this.explCache = new Map();
    this.baseTime = parseInt(String(analysis.timeControl || this.game.headers.TimeControl || '').split('+')[0], 10) || null;
    const start = parseInt(params.get('ply') || '', 10);
    if (Number.isFinite(start)) { this.ply = Math.max(0, Math.min(this.n, start)); this.mode = 'review'; }
    this.gameEnd = endOfGame(new Chess(fenAt(this.game, this.n)), this.game.headers, analysis);
    // Hoeveel rating deze partij je opleverde of kostte: komt uit je partijenlijst bij chess.com, dus iets later
    this.rateDelta = null;
    store.ratingChangesFor((analysis.playerColor === 'b' ? analysis.black : analysis.white)?.name, [analysis]).then(m => {
      this.rateDelta = m.get(analysis.id) ?? null;
      if (this.rateDelta !== null && this.root.isConnected && activeView === this) this.playerBars();
    }).catch(() => { /* chess.com niet bereikbaar: dan alleen je rating */ });
    this.endT0 = null; // begintijd van de animatie aan het einde van een partij
    this.layout();
    this.onKey = e => this.key(e);
    window.addEventListener('keydown', this.onKey);
    // Alleen opnieuw tekenen als het scherm echt anders is: op een telefoon geeft het in-/uitklappen
    // van de adresbalk tijdens het scrollen ook een resize (alleen de hoogte verandert dan een beetje).
    this.size = [window.innerWidth, window.innerHeight];
    this.onResize = () => {
      clearTimeout(this.resizeT);
      this.resizeT = setTimeout(() => {
        const [w, hgt] = this.size;
        if (window.innerWidth === w && Math.abs(window.innerHeight - hgt) < 160) return;
        this.size = [window.innerWidth, window.innerHeight];
        if (activeView === this) this.renderPanel();
      }, 150);
    };
    window.addEventListener('resize', this.onResize);
    if (store.IS_SERVER) window.__review = this; // alleen lokaal: handig bij debuggen
    this.update();
    if (this.mode === 'review') this.toBoard();
  }

  destroy() {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.onResize);
    clearTimeout(this.resizeT);
    clearTimeout(this.autoT);
    clearTimeout(this.endSoundT);
    this.live.cancel();
    this.live.enginePromise?.then(e => e.terminate());
    if (this.play) this.play.token++;
    this.botEngine?.then(e => e.terminate());
    this.cg?.destroy();
  }

  layout() {
    this.root.innerHTML = `
      <div class="review analysis">
        <div class="board-col">
          <div class="verdict" id="verdict"></div>
          <div class="player-bar" id="pb-top"></div>
          <div class="board-wrap">
            ${EVALBAR_HTML}
            <div class="board-holder" id="bholder"><div class="cg-wrap" id="board"></div><div class="overlay" id="overlay"></div></div>
          </div>
          <div class="player-bar" id="pb-bottom"></div>
          <div class="strip" id="strip" aria-label="Zetten"></div>
        </div>
        <aside class="panel">
          ${liveBack(this.a.id)}
          <div class="a-top" id="ptop"></div>
          <div class="a-mid">
            <div class="a-card panel-body" id="pbody"></div>
            <div class="a-card a-side" id="pside"></div>
          </div>
          <div class="panel-dock" id="pdock"></div>
          <div class="m-tools">
            <button class="btn btn-small" data-nav="first">${ICON.first} Begin</button>
            <button class="btn btn-small" data-nav="last">${ICON.last} Einde</button>
            <button class="btn btn-small" data-nav="flip">${ICON.flip} Draai bord</button>
            <button class="btn btn-small" data-snd aria-label="Geluid aan/uit">${soundEnabled() ? ICON.sound : ICON.mute}</button>
          </div>
          <div class="m-bar" id="mbar"></div>
          <div class="panel-nav" id="pnav"></div>
        </aside>
      </div>`;
    $$('.m-tools [data-nav]', this.root).forEach(b => b.addEventListener('click', () => this.nav(b.dataset.nav)));
    this.root.firstElementChild.addEventListener('click', e => {
      if (e.target.closest('[data-fav]')) this.nav('fav');
      if (!e.target.closest('[data-snd]')) return;
      const on = !soundEnabled();
      store.setSetting('sound', on);
      for (const x of $$('[data-snd]', this.root)) x.innerHTML = on ? ICON.sound : ICON.mute;
      if (on) { wakeSound(); playSound('move'); }
    });
    this.buildStrip();
    // klikbare zetten in de uitleg: één keer luisteren op het hele paneel (en op de uitspraak boven het bord)
    this.listenLinks($('.panel', this.root));
    this.listenLinks($('#verdict', this.root));
    this.makeBoard();
  }

  listenLinks(panel) {
    panel.addEventListener('mouseover', e => {
      const a = e.target.closest('.mvlink');
      if (!a) return;
      clearTimeout(this.leaveT);
      if (a === this.hoverLink) return;
      this.linkPreview(this.links[+a.dataset.k], a);
    });
    panel.addEventListener('mouseout', e => {
      const a = e.target.closest('.mvlink');
      if (!a || (e.relatedTarget && a.contains(e.relatedTarget))) return;
      // Even wachten: tussen twee zetten zit een spatie (of een regelovergang). Zonder pauze sprong het bord
      // daar steeds terug naar de partij en meteen weer vooruit.
      clearTimeout(this.leaveT);
      this.leaveT = setTimeout(() => this.clearPreview(), 400);
    });
    panel.addEventListener('mouseleave', () => { clearTimeout(this.leaveT); this.clearPreview(); });
    panel.addEventListener('click', e => {
      const sp = e.target.closest('.spoiler');
      if (sp) { e.preventDefault(); e.stopPropagation(); this.setShowBest(true); return; }
      const a = e.target.closest('.mvlink');
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(this.leaveT);
      this.markLinks(null);
      this.followLink(this.links[+a.dataset.k]);
    }, true);
  }

  makeBoard() {
    this.cg = Chessground($('#board', this.root), {
      addDimensionsCssVarsTo: $('.board-wrap', this.root), // zodat .overlay en de balk precies even groot zijn als het bord (css/app.css)
      orientation: this.orientation,
      coordinates: true,
      ranksPosition: 'left',
      animation: { enabled: true, duration: 220 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, color: 'both', showDests: true, events: { after: (o, d) => this.onUserMove(o, d) } },
      draggable: { showGhost: true },
      premovable: { enabled: false },
      drawable: {
        enabled: true, visible: true,
        brushes: BRUSHES,
      },
    });
    attachArrows(this.cg);
    attachFx(this.cg);
  }

  // ---------- navigatie ----------
  key(e) {
    if (e.target.closest?.('input, textarea, select')) return;
    const map = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last', f: 'flip', F: 'flip', o: 'summary', O: 'summary', s: 'fav', S: 'fav' };
    if (map[e.key]) { e.preventDefault(); this.nav(map[e.key]); }
  }
  // Ster (favoriet): in het overzicht op een telefoon, bij de knoppen op een groter scherm
  star(cls = '') {
    if (this.practice) return '';
    favorites().then(m => { for (const b of $$('[data-fav]', this.root)) setStar(b, m.has(this.a.id)); });
    return starButton(false, cls);
  }
  nav(what) {
    if (what === 'fav') {
      if (this.practice) return;
      toggleFavorite({ ...this.a, plies: this.n }, this.rateDelta).then(on => { for (const b of $$('[data-fav]', this.root)) setStar(b, on); })
        .catch(e => console.warn('Favoriet bewaren', e));
      return;
    }
    if (what === 'flip') {
      this.orientation = this.orientation === 'white' ? 'black' : 'white';
      this.cg.set({ orientation: this.orientation });
      return this.update(false);
    }
    if (this.play) return; // tijdens een partij tegen de computer: zie de knoppen in het paneel
    if (what === 'summary') {
      // terug naar het eerste overzicht (belangrijke momenten); "Verder met review" gaat weer naar deze zet
      this.explore = null;
      this.retry = null;
      this.preview = null;
      this.mode = 'summary';
      this.update();
      this.toBoard();
      // stond er een lijst met zetten van één soort open, ga dan daarnaar terug (handig om ze één voor één te bekijken)
      $('.cls-row.open', this.root)?.scrollIntoView({ block: 'center' });
      return;
    }
    if (this.explore) {
      if (what === 'prev') return this.undoExplore();
      if (what === 'next') {
        const pos = this.linePos();
        if (pos !== null) this.exploreTo(pos + 1);
        return;
      }
      if (what === 'first' || what === 'last') this.explore = null;
      else return;
    }
    if (this.retry) this.retry = null;
    if (this.mode === 'summary') this.mode = 'review';
    if (what === 'next' && this.ply >= this.n) { if (this.endBusy()) return; this.endT0 = null; this.celebrate = null; return this.drawOverlay(); } // nog een keer laten zien hoe het afliep
    const p = { first: 0, prev: this.ply - 1, next: this.ply + 1, last: this.n }[what];
    this.goTo(p);
  }
  goTo(p) {
    const wasExploring = !!(this.explore || this.retry);
    const old = this.ply;
    this.explore = null;
    this.retry = null;
    this.preview = null;
    this.ply = Math.max(0, Math.min(this.n, p));
    if (this.mode === 'summary') this.mode = 'review';
    // bijzondere zet (Briljant/Geweldig/Lastig) bereikt: korte animatie op het bord, zoals bij chess.com
    const cm = this.curMove();
    this.celebrate = this.ply !== old && cm && SPECIAL.includes(cm.cls) ? { ply: this.ply, t0: performance.now() } : null;
    if (this.ply !== old) this.tag = { ply: this.ply, t0: performance.now() + (this.celebrate ? CELEBRATE_MS : 160) };
    this.update();
    this.toBoard();
    // geluid: vooruit = het geluid van die zet (slaan, schaak …), terug = gewone tik
    if (this.ply !== old || wasExploring) {
      if (this.ply > old && this.ply > 0) playMove(this.review.moves[this.ply - 1].san);
      else playSound('move');
      if (this.ply > old && this.ply === this.n && this.gameEnd && this.gameEnd.kind !== 'mate') {
        clearTimeout(this.endSoundT);
        this.endSoundT = setTimeout(() => playSound('end'), 200); // mat heeft al een eigen geluid
      }
    }
  }

  // ---------- bord ----------
  currentFen() {
    if (this.preview) return this.preview.fen;
    if (this.play) return this.play.chess.fen();
    if (this.retry) return this.retry.solved && this.retry.fenShown ? this.retry.fenShown : this.retry.fen;
    if (this.explore) return this.explore.chess.fen();
    return fenAt(this.game, this.ply);
  }
  curMove() { return this.ply > 0 ? this.review.moves[this.ply - 1] : null; }
  moveLabel(m) { return `${m.moveNo}${m.color === 'w' ? '.' : '...'} ${m.san}`; }

  syncBoard() {
    const fen = this.currentFen();
    const chess = new Chess(fen);
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    let lastMove;
    let lm = null;
    let movable = 'both';
    const shapes = [];
    let squares = [];
    if (this.preview) {
      lastMove = this.preview.lastMove;
      if (this.preview.ply) shapes.push(...this.tactics(this.preview.ply));
      lm = this.preview.color || PREVIEW_BLUE;
      movable = undefined;
    } else if (this.play) {
      const p = this.play;
      const hist = p.chess.history({ verbose: true });
      if (hist.length) lastMove = [hist[hist.length - 1].from, hist[hist.length - 1].to];
      if (p.hint) shapes.push(arrow(p.hint, 'best'));
      const myTurn = !p.over && !p.thinking && p.chess.turn() === p.userColor;
      movable = myTurn ? (p.userColor === 'w' ? 'white' : 'black') : undefined;
    } else if (this.retry) {
      const r = this.retry;
      if (r.solved && r.lastMove) lastMove = r.lastMove;
      if (r.showSolution && r.best) shapes.push(arrow(r.best, 'best'));
      movable = r.solved ? undefined : (r.color === 'w' ? 'white' : 'black');
    } else if (this.explore) {
      const hist = this.explore.chess.history({ verbose: true });
      if (hist.length) lastMove = [hist[hist.length - 1].from, hist[hist.length - 1].to];
      if (this.explore.best) shapes.push(arrow(this.explore.best, 'best'));
    } else {
      const m = this.curMove();
      if (m) {
        lastMove = [m.from, m.to];
        lm = CLS[m.cls].color;
        // de groene pijl volgt alleen de knop "Toon/Verberg beste zet"
        if (this.mode === 'review' && this.showBest && m.bestUci && m.bestUci !== m.uci) shapes.push(arrow(m.bestUci, 'best'));
        // oranje pijlen als de zet een tactiek maakt (vork, aftrekschaak, penning …)
        shapes.push(...this.tactics(this.ply));
        // pijlen en velden bij de uitleg: waar valt de zet op aan, wat dekt hij, of hoe wordt hij afgestraft (rood)
        if (this.mode === 'review') {
          squares = m.show.squares;
          shapes.push(...m.show.arrows.filter(a => !shapes.some(x => x.orig === a.orig && (x.dest === a.dest || x.heads?.includes(a.dest)))));
        }
      }
    }
    const holder = $('#bholder', this.root);
    holder.style.setProperty('--lm', lm ? hexA(lm, 0.55) : 'rgba(255, 255, 51, 0.45)');
    holder.classList.toggle('previewing', !!this.preview);
    const dests = new Map();
    if (movable) {
      for (const mv of chess.moves({ verbose: true })) {
        if (!dests.has(mv.from)) dests.set(mv.from, []);
        dests.get(mv.from).push(mv.to);
      }
    }
    const hang = this.preview || this.play || this.retry || this.mode !== 'review' ? [] : this.loose(fen, lastMove)
      // het stuk dat nu zelf gaat slaan (rode pijl) staat niet in gevaar, het deelt juist uit
      .filter(p => p.now || !shapes.some(s => s.brush === 'bad' && s.orig === p.square));
    this.cg.set({ fen, turnColor: turn, lastMove, check: chess.inCheck() ? turn : false, movable: { color: movable, dests }, highlight: { custom: markSquares([...hang.filter(p => !squares.some(([sq]) => sq === p.square)).map(p => [p.square, p.now ? 'hang' : 'hang-soon']), ...squares]) } });
    this.cg.setAutoShapes(shapes);
    this.cg.fxHang(hang.map(p => p.square));
    this.drawOverlay();
  }

  // Stukken (geen pionnen) die zomaar geslagen kunnen worden. Wie net iets sloeg telt niet mee: terugslaan is gewoon ruilen.
  // now = de ander is aan zet en kan het stuk meteen pakken; anders kun je het nog redden.
  loose(fen, lastMove) {
    if (!store.setting('hangWiggle')) return [];
    const m = this.explore ? this.explore.chess.history({ verbose: true }).at(-1) : this.game.moves[this.ply - 1];
    const took = m?.captured || m?.san?.includes('x') ? lastMove?.[1] : null;
    return [...hanging(fen, 'w'), ...hanging(fen, 'b')].filter(p => p.type !== 'p' && p.square !== took).map(p => ({ square: p.square, now: p.color !== fen.split(' ')[1] }));
  }

  // Tactiekpijlen voor zet `ply` van de partij (onthouden per zet)
  tactics(ply) {
    this.tacticCache ||= new Map();
    if (!this.tacticCache.has(ply)) {
      const mv = this.game.moves[ply - 1];
      let list = [];
      try { list = mv ? tacticArrows(mv.fenBefore, mv.uci) : []; } catch (e) { console.warn('tactiekpijlen', e); }
      this.tacticCache.set(ply, list.map(a => ({ ...a, brush: 'tactic' })));
    }
    return this.tacticCache.get(ply);
  }

  drawOverlay() {
    const ov = $('#overlay', this.root);
    ov.innerHTML = '';
    if (this.preview) {
      if (this.preview.cls && this.preview.to) ov.append(this.badge(this.preview.cls, this.preview.to));
      if (this.preview.label) ov.append(h(`<div class="pv-label">${this.preview.label}</div>`));
      return;
    }
    this.drawEnd(ov);
    if (this.explore || this.retry || this.play) return;
    const m = this.curMove();
    if (!m) return;
    const cel = this.celebrate;
    const elapsed = cel && cel.ply === this.ply ? performance.now() - cel.t0 : Infinity;
    if (elapsed < CELEBRATE_MS) {
      // Het bord wordt soms opnieuw getekend tijdens de animatie (bijv. bij bewegen over het paneel):
      // met een negatieve vertraging loopt de animatie dan gewoon door in plaats van opnieuw te beginnen.
      const { col, row } = this.sqPos(m.to);
      const delay = `${-Math.round(elapsed)}ms`;
      const glyph = { brilliant: '!!', great: '!', tricky: '!?' }[m.cls] || '';
      const sqEl = h(`<div class="cel-square"><span>${glyph}</span></div>`);
      Object.assign(sqEl.style, { left: `${col * 12.5}%`, top: `${row * 12.5}%`, animationDelay: delay });
      sqEl.style.setProperty('--cel', CLS[m.cls].color);
      sqEl.firstChild.style.animationDelay = delay;
      const label = h(`<div class="cel-label ${col >= 6 ? 'left' : ''}">${CLS[m.cls].label}!</div>`);
      Object.assign(label.style, { left: `${(col >= 6 ? col : col + 1) * 12.5}%`, top: `${row * 12.5}%`, color: CLS[m.cls].color, animationDelay: delay });
      ov.append(sqEl, label);
    }
    const b = this.badge(m.cls, m.to, m.special);
    if (elapsed < CELEBRATE_MS) { b.classList.add('pop'); b.style.animationDelay = `${-Math.round(elapsed)}ms`; }
    this.drawTag(ov, m);
    ov.append(b);
  }

  // Bij een vork, penning of iets anders dat echt materiaal wint: het icoontje klapt even uit tot een labeltje met de naam
  tagWon(m) {
    const won = wonText(m.tag, m.color === this.a.playerColor || !this.a.playerColor);
    return won ? ` ${won}` : '';
  }
  drawTag(ov, m) {
    if (this.mode !== 'review' || this.tag?.ply !== this.ply || !store.setting('moveTags')) return;
    // eerst "Briljant!", daarna klapt het teken uit met de naam (voor nul = nog even wachten)
    const at = performance.now() - this.tag.t0 - (this.celebrate?.ply === this.ply ? CELEBRATE_MS - 200 : 0);
    if (at > TAG_MS) return;
    const t = m.tag;
    if (!t || t.key === 'matename') return; // de naam van het mat staat op het bordje van de uitslag
    const { col, row } = this.sqPos(m.to);
    const mine = m.color === this.a.playerColor || !this.a.playerColor;
    const el = h(`<div class="move-tag ${col > 3 ? 'left' : ''} ${m.special ? 'gold' : ''}"><span><b>${(!mine && t.theirs) || t.label}</b>${this.tagWon(m)}</span></div>`);
    Object.assign(el.style, { left: `${(col + 1) * 12.5}%`, top: `${row * 12.5}%`, animationDelay: `${-Math.round(at)}ms` });
    el.style.setProperty('--cls', CLS[m.cls].color);
    el.firstChild.style.animationDelay = el.style.animationDelay;
    ov.append(el);
  }

  // Is de partij hier afgelopen (ook tijdens verkennen of tegen de computer)? null = nee.
  endHere() {
    if (this.retry) return null;
    if (this.play) return endOfPosition(this.play.chess);
    if (this.explore) return endOfPosition(this.explore.chess);
    return this.mode === 'review' && this.ply === this.n ? this.gameEnd : null;
  }
  endSub(end) {
    if (!end.winner) return end.sub;
    const color = end.winner === 'w' ? 'wit' : 'zwart';
    if (this.play) return end.winner === this.play.userColor ? `Jij wint met ${color}` : `De computer wint met ${color}`;
    if (this.explore) return `${end.winner === 'w' ? 'Wit' : 'Zwart'} wint`;
    const name = (end.winner === 'w' ? this.a.white : this.a.black)?.name;
    return end.winner === this.a.playerColor ? `Jij wint met ${color}` : name ? `${name} wint met ${color}` : `${end.winner === 'w' ? 'Wit' : 'Zwart'} wint`;
  }

  // Koppen van het bordje aan het einde: eerst wat het voor jou betekent, dan hoe het kwam
  endTexts(end) {
    const mine = this.play ? this.play.userColor : this.explore ? null : this.a.playerColor;
    const name = end.kind === 'mate' ? this.mateName() : null;
    if (!end.winner || !mine) return { tone: end.winner ? 'win' : 'draw', head: name ? `${name}!` : end.title, sub: this.endSub(end) };
    const won = end.winner === mine;
    const opp = this.play ? 'de computer' : (mine === 'w' ? this.a.black : this.a.white)?.name || 'je tegenstander';
    const sub = {
      mate: name || 'Schaakmat', resigned: won ? `${opp} gaf op` : 'Je gaf op', timeout: won ? `De tijd van ${opp} was op` : 'Je tijd was op',
      abandoned: won ? `${opp} ging weg` : 'Je verliet de partij',
    }[end.how] || '';
    return { tone: won ? 'win' : 'loss', head: won ? 'Gewonnen!' : 'Verloren', sub };
  }
  // Heeft het mat een eigen naam? Van de partij zelf, of van wat je hier op het bord speelde.
  mateName() {
    const own = (this.play || this.explore)?.chess.history({ verbose: true });
    return own ? mateName(own.at(-1), 99) : mateName(this.game.moves.at(-1), this.n);
  }
  // Net aangekomen op de laatste zet: wie snel doorklikt mag de uitslag niet per ongeluk overslaan
  endBusy() { return this.endT0 !== null && performance.now() < this.endT0 + END_HOLD_MS; }
  finish() { if (!this.endBusy()) this.nav('summary'); }

  // Einde van de partij: een golf over het bord vanaf de koning die won en een bordje met de uitslag, dat na een paar tellen
  // verdwijnt. De tekens bij de koningen (kroon = gewonnen, # = mat, ½ = remise) blijven staan.
  drawEnd(ov) {
    const end = this.endHere();
    if (!end) { this.endT0 = null; return; }
    const now = performance.now();
    // meteen als het laatste stuk stilstaat; na een bijzondere zet mag het grote teken daar eerst even staan
    this.endT0 ??= now + (this.celebrate?.ply === this.ply && !this.explore && !this.play ? 750 : 160);
    const at = ms => `${Math.round(this.endT0 - now + ms)}ms`; // negatief bij opnieuw tekenen: de animatie loopt dan gewoon door
    const { tone, head, sub } = this.endTexts(end);
    let from = null;
    for (const row of new Chess(this.currentFen()).board()) {
      for (const sq of row) {
        if (sq?.type !== 'k') continue;
        const won = sq.color === end.winner;
        const pos = this.sqPos(sq.square);
        if (won) from = pos;
        const kind = !end.winner ? 'draw' : won ? 'won' : 'lost';
        const mark = h(`<div class="end-king ${kind}"><span>${won ? ICON.crown : !end.winner ? '½' : end.kind === 'mate' ? '#' : ICON.flag}</span></div>`);
        Object.assign(mark.style, { left: `${pos.col * 12.5}%`, top: `${pos.row * 12.5}%`, animationDelay: at(0) });
        ov.append(mark);
      }
    }
    if (now > this.endT0 + END_MS) return;
    const scene = h(`<div class="end-scene ${tone}"><i class="end-dim"></i></div>`);
    if (tone === 'win' && from) {
      for (let i = 0; i < 64; i++) {
        const [col, row] = [i % 8, i >> 3];
        const c = h('<i class="end-sq"></i>');
        Object.assign(c.style, { left: `${col * 12.5}%`, top: `${row * 12.5}%`, animationDelay: at(Math.hypot(col - from.col, row - from.row) * 55) });
        scene.append(c);
      }
    }
    const rate = !this.play && !this.explore && Number.isFinite(this.rateDelta) ? rateDiff(this.rateDelta) : '';
    const card = h(`<div class="end-card"><span class="ic">${tone === 'win' ? ICON.crown : tone === 'loss' ? ICON.king_down : '½'}</span><b class="head">${esc(head)}</b>${sub ? `<span class="sub">${escRaw(sub)}</span>` : ''}${rate ? `<span class="rate">${rate} rating</span>` : ''}</div>`);
    scene.append(card);
    for (const el of [scene.firstChild, card, card.firstChild]) el.style.animationDelay = at(0);
    card.style.setProperty('--at', at(0));
    ov.append(scene);
  }

  sqPos(sq) { return squarePos(sq, this.orientation); }
  badge(cls, sq, gold) { return clsBadge(cls, sq, this.orientation, gold); }
  setEvalBar(ev) { paintEvalBar($('#evalbar', this.root), ev, this.orientation); }

  currentEval() {
    if (this.play) return this.play.showEval ? this.play.ev : null;
    if (this.explore || this.retry) return this.liveEval || this.review.evals[this.ply];
    return this.review.evals[this.ply];
  }

  playerBars() {
    const fen = this.play ? this.play.chess.fen() : this.currentFen();
    const mat = material(fen);
    const turn = fen.split(' ')[1];
    const info = c => {
      const diff = c === 'w' ? mat.w - mat.b : mat.b - mat.w;
      const md = matDiff(diff);
      if (this.play) {
        const mine = c === this.play.userColor;
        const name = mine ? (store.setting('user') || 'Jij') : `Computer (${this.play.level.label})`;
        return `<div class="avatar ${mine ? c : 'bot'}">${mine ? escRaw(name.slice(0, 2).toUpperCase()) : ICON.bot}</div><span class="name">${escRaw(name)}</span>${mine ? '<span class="you-tag">jij</span>' : ''}${md}
          ${turn === c && !this.play.over ? `<span class="clock active turn">${mine ? 'aan zet' : this.play.thinking ? 'denkt…' : 'aan zet'}</span>` : ''}`;
      }
      const p = c === 'w' ? this.a.white : this.a.black;
      // hoe lang duurde de zet die er net staat? Alleen bij wie hem deed.
      const spent = this.curMove()?.color === c && !this.explore ? this.times[this.ply - 1] : null;
      let clock = this.baseTime;
      for (let i = Math.min(this.ply, this.n) - 1; i >= 0; i--) {
        const mv = this.game.moves[i];
        if (mv.color === c && mv.clock !== null) { clock = mv.clock; break; }
      }
      return `<div class="avatar ${c}">${escRaw((p?.name || '?').slice(0, 2).toUpperCase())}</div>
        <span class="name">${escRaw(p?.name || (c === 'w' ? 'Wit' : 'Zwart'))}</span>${c === this.a.playerColor ? '<span class="you-tag">jij</span>' : ''}
        ${p?.rating ? `<span class="rating">(${escRaw(p.rating)})</span>` : ''}${c === this.a.playerColor ? rateDiff(this.rateDelta) : ''}${md}
        ${spent !== null ? `<span class="spent" title="Zo lang duurde deze zet">${timeText(spent)}</span>` : ''}${clock !== null && clock !== undefined ? `<span class="clock ${turn === c ? 'active' : ''}">${fmtClock(clock)}</span>` : ''}`;
    };
    const topColor = this.orientation === 'white' ? 'b' : 'w';
    $('#pb-top', this.root).innerHTML = info(topColor);
    $('#pb-bottom', this.root).innerHTML = info(topColor === 'w' ? 'b' : 'w');
  }

  update(full = true) {
    this.syncBoard();
    this.playerBars();
    this.setEvalBar(this.currentEval());
    if (full) this.renderPanel();
  }

  // ---------- voorbeeld op het bord (bij bewegen over een zet) ----------
  setPreview(p, linkEl = null) {
    clearTimeout(this.leaveT);
    this.markLinks(linkEl);
    this.preview = p;
    this.syncBoard();
    if (p.ev) this.setEvalBar(p.ev);
  }
  clearPreview() {
    this.markLinks(null);
    if (!this.preview) return;
    this.preview = null;
    this.syncBoard();
    this.setEvalBar(this.currentEval());
  }

  // ---------- klikbare zetten in teksten ----------
  // ctxPly = de zet waar de tekst over gaat (1 = eerste zet van de partij).
  // Zetten uit de partij springen naar die zet; andere zetten openen de variant om te verkennen.
  // hide: de beste zet (en de variant erna) vervangen door "beste zet verborgen".
  linkify(raw, ctxPly, { hide = false } = {}) {
    const text = String(raw ?? '');
    const game = this.game;
    const first = game.moves[0];
    const ctxMove = ctxPly ? this.review.moves[ctxPly - 1] : null;
    const newChain = idx => (idx >= 0 && idx <= this.n
      ? { id: ++this.chainSeq, chess: new Chess(fenAt(game, idx)), idx, onGame: true, base: null, baseIdx: null, ucis: [], masked: false, maskShown: false }
      : null);
    let out = '';
    let last = 0;
    let chain = null;
    for (const mt of text.matchAll(SAN_RE)) {
      const [full, num, dots, san, chk] = mt;
      const start = mt.index;
      const end = start + full.length;
      const gap = text.slice(last, start);
      // alleen zetten direct na elkaar horen bij één variant, en "Slaat … met Rxc1, dan volgt Rfxc1"
      if (chain && !/^(?:\s*|, dan (?:volgt|heb je bijvoorbeeld|heeft .{1,40} bijvoorbeeld|is het mat in \d+:) )$/.test(gap)) chain = null;
      let tries = [];
      if (chain) tries = [chain];
      else if (num && first) {
        const idx = (parseInt(num, 10) - first.moveNo) * 2 + (dots === '.' ? 0 : 1) - (first.color === 'b' ? 1 : 0);
        tries = [newChain(idx)];
      } else if (/^[a-h][1-8]$/.test(san) && !chk && !PAWN_INTRO.test(text.slice(Math.max(0, start - 16), start))) {
        tries = [];
      } else if (ctxPly) {
        tries = [newChain(ctxPly - 1), newChain(ctxPly)]; // eerst de stelling vóór de zet, dan erna
      }
      const hits = [];
      for (const c of tries.filter(Boolean)) {
        try {
          const mv = c.chess.move(san + chk);
          if (mv) hits.push({ c, mv });
        } catch { /* geen legale zet in deze stelling */ }
      }
      let hit = hits[0] || null;
      if (hits.length === 2 && ctxPly && ctxPly <= this.n) {
        // Kan het in beide stellingen? Kijk naar de zin: "kon/was/stond/beter" = vóór de zet,
        // "kan/kunt/kans voor jou" = het antwoord erna. Anders: is het de gespeelde zet zelf, dan bedoelt
        // de tekst bijna altijd het antwoord van de tegenstander ("♘xe4 slaat hem").
        const sentence = text.slice(0, start).split(/[.!?]\s/).pop().toLowerCase();
        const mv0 = hits[0].mv;
        if (/(kan|kunt|kun)|kans voor jou/.test(sentence)) hit = hits[1];
        else if (/(kon|was|stond|beter)/.test(sentence)) hit = hits[0];
        else if (mv0.from + mv0.to + (mv0.promotion || '') === game.moves[ctxPly - 1].uci) hit = hits[1];
      }
      if (!hit) {
        out += esc(text.slice(last, end));
        last = end;
        chain = null;
        continue;
      }
      const { c, mv } = hit;
      chain = c;
      const uci = mv.from + mv.to + (mv.promotion || '');
      let link;
      if (c.onGame && c.idx < this.n && game.moves[c.idx].uci === uci) {
        c.idx++;
        link = { type: 'game', ply: c.idx };
      } else {
        if (c.onGame) { c.onGame = false; c.base = fenAt(game, c.idx); c.baseIdx = c.idx; }
        c.ucis.push(uci);
        // chain: na het hele tekstje staan hier álle zetten van de variant (voor "zet 2 van 5" en stap voor stap volgen)
        link = { type: 'var', base: c.base, baseIdx: c.baseIdx, ucis: [...c.ucis], chain: c, fen: c.chess.fen(), lastMove: [mv.from, mv.to], san: mv.san };
        if (hide && ctxMove?.bestUci && ctxMove.bestUci !== ctxMove.uci && c.ucis.length === 1 && c.baseIdx === ctxPly - 1 && uci === ctxMove.bestUci) c.masked = true;
      }
      if (c.masked) {
        if (!c.maskShown) out += `${esc(gap)}<span class="spoiler" title="Klik om de beste zet te tonen">beste zet verborgen</span>`;
        c.maskShown = true;
        last = end;
        continue;
      }
      const k = this.links.push(link) - 1;
      out += `${esc(gap)}<span class="mvlink ${link.type}" data-k="${k}" data-ch="${c.id}">${esc(full)}</span>`;
      last = end;
    }
    return out + esc(text.slice(last));
  }

  gameLink(ply, label) {
    const k = this.links.push({ type: 'game', ply }) - 1;
    return `<span class="mvlink game" data-k="${k}">${esc(label)}</span>`;
  }

  linkPreview(link, el = null) {
    if (!link || this.play) return;
    if (link.type === 'game') {
      const m = this.review.moves[link.ply - 1];
      if (!m) return;
      this.setPreview({
        fen: fenAt(this.game, link.ply), lastMove: [m.from, m.to], color: CLS[m.cls].color, cls: m.cls, to: m.to, ply: link.ply,
        ev: this.review.evals[link.ply], label: `In de partij: <b>${esc(this.moveLabel(m))}</b> <span class="sub">(klik om erheen te gaan)</span>`,
      }, el);
    } else {
      const total = link.chain?.ucis.length || 1;
      const label = total > 1
        ? `Zet ${link.ucis.length} van ${total}: na <b>${esc(link.san)}</b> <span class="sub">(klik om stap voor stap te volgen)</span>`
        : `Voorbeeld: na <b>${esc(link.san)}</b> <span class="sub">(klik om verder te proberen)</span>`;
      this.setPreview({ fen: link.fen, lastMove: link.lastMove, color: PREVIEW_BLUE, label }, el);
    }
  }

  // Laat in de tekst zien waar je bent: de zet onder de muis donker, de zetten ervoor in dezelfde variant licht.
  markLinks(el) {
    this.hoverLink = el;
    for (const x of $$('.mvlink.pv-on, .mvlink.pv-past', this.root)) x.classList.remove('pv-on', 'pv-past');
    if (!el) return;
    el.classList.add('pv-on');
    const k = +el.dataset.k;
    if (el.dataset.ch) for (const x of $$(`.mvlink[data-ch="${el.dataset.ch}"]`, this.root)) if (+x.dataset.k < k) x.classList.add('pv-past');
  }

  followLink(link) {
    if (!link || this.play) return;
    this.preview = null;
    this.mode = 'review';
    if (link.type === 'game') return this.goTo(link.ply);
    this.retry = null;
    this.ply = Math.max(0, Math.min(this.n, link.baseIdx + 1));
    this.startExplore(link.base, link.ucis, link.chain?.ucis);
  }

  setShowBest(v) {
    this.showBest = v;
    store.setSetting('showBest', v);
    this.update();
  }

  // ---------- telefoon ----------
  get phone() { return PHONE.matches; }

  // Schuif zo dat uitspraak, bord en knoppen samen in beeld staan (het menu verdwijnt dan boven het scherm).
  // Staat het bord al goed in beeld, dan blijft de pagina staan waar hij staat.
  toBoard() {
    if (!this.phone) return;
    const top = $('.review', this.root).getBoundingClientRect().top;
    const board = $('#bholder', this.root).getBoundingClientRect();
    if (top > 0 || board.top < -board.height * 0.15) window.scrollTo(0, window.scrollY + top);
  }

  // De uitleg: op een telefoon in het vaste vak boven het bord, anders in de kaart bovenaan het paneel
  say(body, coach) {
    if (!this.phone) return void $('#ptop', this.root).append(coach);
    if (this.mode === 'summary') return void body.append(coach);
    const box = $('#verdict', this.root);
    box.append(coach);
    this.fitVerdict();
  }

  // De uitleg moet in het vak passen, zonder scrollen en zonder dat het bord verspringt (js/board-ui.js)
  fitVerdict() { fitCloud($('#verdict', this.root), this); }

  buildStrip() {
    const el = $('#strip', this.root);
    this.review.moves.forEach((m, i) => {
      if (m.color === 'w' || i === 0) el.append(h(`<span class="no">${m.moveNo}${m.color === 'w' ? '.' : '...'}</span>`));
      const b = h(`<button class="mv" data-ply="${m.ply}" title="${escRaw(`${sanWords(m.san)} (${CLS[m.cls].label})`)}">${clsIcon(m.cls, 17, m.special)}<span>${esc(m.san)}</span></button>`);
      b.addEventListener('click', () => this.goTo(m.ply));
      el.append(b);
    });
  }

  paintStrip() {
    const el = $('#strip', this.root);
    el.classList.toggle('hidden', this.mode === 'summary' || !!this.play);
    $('.cur', el)?.classList.remove('cur');
    const cur = $(`[data-ply="${this.ply}"]`, el);
    if (!this.explore) cur?.classList.add('cur');
    if (el.clientWidth) el.scrollTo({ left: cur ? cur.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2 : 0, behavior: 'smooth' });
  }

  // Knoppenbalk onderin op een telefoon: kleine knoppen links, terug en verder groot rechts
  renderBar() {
    const bar = $('#mbar', this.root);
    bar.innerHTML = '';
    const add = (cls, icon, label, fn, { off = false, on = false, title = '' } = {}) => {
      const b = h(`<button class="${cls}${on ? ' on' : ''}" ${off ? 'disabled' : ''} ${title ? `aria-label="${title}"` : ''}>${icon}${label ? `<span>${label}</span>` : ''}</button>`);
      b.addEventListener('click', fn);
      bar.append(b);
    };
    const small = (...a) => add('m-small', ...a);
    const prev = (fn, off) => add('m-prev', ICON.prev, '', fn, { off, title: 'Vorige zet' });
    const next = (label, fn, off) => add('m-next', '', `${label} ${ICON.next}`, fn, { off });
    const toGame = () => { this.explore = null; this.retry = null; this.liveEval = null; this.update(); };
    if (this.play) {
      const p = this.play;
      small(ICON.back, 'Stoppen', () => this.stopPlay());
      small(ICON.bulb, 'Hint', () => this.playHint(), { off: !!p.over || p.thinking || p.chess.turn() !== p.userColor });
      small(ICON.eye, 'Evaluatie', () => this.togglePlayEval(), { on: p.showEval });
      if (p.over) next('Analyseer', () => this.analysePlay());
      else add('m-next grey', ICON.prev, 'Zet terug', () => this.undoPlay(), { off: !p.chess.history().length });
    } else if (this.retry) {
      const r = this.retry;
      small(ICON.back, 'Stoppen', toGame);
      if (!r.solved) small(ICON.bulb, 'Oplossing', () => this.showSolution(), { on: r.showSolution });
      next(r.solved || r.showSolution ? 'Verder' : 'Overslaan', () => this.nav('next'), this.ply >= this.n);
    } else if (this.explore) {
      const pos = this.linePos();
      const more = pos !== null && pos < this.explore.line.ucis.length;
      if (more) small(ICON.back, 'Partij', toGame);
      prev(() => this.undoExplore());
      if (more) next('Verder', () => this.nav('next'));
      else next('Naar partij', toGame);
    } else if (this.mode === 'summary') {
      small(ICON.list, 'Partijen', () => { location.hash = '#/'; });
      next(this.ply > 0 ? 'Verder met de analyse' : 'Start de analyse', () => this.resumeReview());
    } else {
      const m = this.curMove();
      small(ICON.overview, 'Overzicht', () => this.nav('summary'));
      small(ICON.bulb, 'Beste zet', () => this.setShowBest(!this.showBest), { on: this.showBest });
      small(ICON.play, 'Laat zien', () => this.playLine(m.show.line), { off: !(m?.show.line.length > 1) });
      prev(() => this.nav('prev'), this.ply <= 0);
      if (this.ply < this.n) next('Verder', () => this.nav('next'));
      else next('Klaar', () => this.finish());
    }
  }

  // Terug en verder onderin het paneel (computer en tablet): altijd op dezelfde plek, de tekst zegt wat er gebeurt
  renderNav() {
    const nav = $('#pnav', this.root);
    const toGame = () => { this.explore = null; this.retry = null; this.liveEval = null; this.update(); };
    let prev = () => this.nav('prev');
    let next = () => this.nav('next');
    let label = 'Volgende zet';
    let off = this.ply <= 0;
    let grey = false;
    let nextOff = false;
    if (this.play) {
      const p = this.play;
      off = !p.chess.history().length;
      prev = () => this.undoPlay();
      if (p.over && p.chess.history().length >= 2) { label = 'Analyseer deze partij'; next = () => this.analysePlay(); }
      else { label = 'Terug naar de partij'; next = () => this.stopPlay(); grey = true; }
    } else if (this.retry) {
      off = false;
      prev = toGame;
      label = this.retry.solved || this.retry.showSolution ? 'Volgende zet' : 'Overslaan';
      nextOff = this.ply >= this.n;
    } else if (this.explore) {
      const pos = this.linePos();
      off = false;
      prev = () => this.undoExplore();
      if (pos !== null && pos < this.explore.line.ucis.length) label = 'Volgende zet van de variant';
      else { label = 'Terug naar de partij'; next = toGame; }
    } else if (this.mode === 'summary') {
      off = true;
      label = this.ply > 0 ? `Verder bij zet ${this.review.moves[this.ply - 1].moveNo}` : 'Start de analyse';
      next = () => this.resumeReview();
    } else if (this.ply >= this.n) {
      label = 'Naar het overzicht';
      next = () => this.finish();
    }
    const title = this.play ? 'Zet terug' : 'Vorige zet (←)';
    nav.replaceChildren(
      h(`<button class="btn nav-prev" title="${title}" aria-label="${title}" ${off ? 'disabled' : ''}>${ICON.prev}</button>`),
      h(`<button class="btn nav-next ${grey ? '' : 'btn-green'}" ${nextOff ? 'disabled' : ''}>${label} ${ICON.next}</button>`),
    );
    nav.firstChild.addEventListener('click', prev);
    nav.lastChild.addEventListener('click', next);
  }

  resumeReview() {
    this.mode = 'review';
    this.goTo(this.ply > 0 ? this.ply : 1);
  }

  // ---------- paneel ----------
  renderPanel() {
    // Staat het paneel onder het bord, dan schuift een pagina die korter wordt het bord weg als je naar beneden gescrold
    // bent. Daarom tijdens het tekenen de hoogte vasthouden …
    const panel = $('.panel', this.root);
    const stacked = STACKED.matches && !this.phone;
    panel.style.minHeight = stacked ? `${Math.ceil(panel.getBoundingClientRect().height)}px` : '';
    const body = $('#pbody', this.root);
    body.innerHTML = '';
    const side = $('#pside', this.root);
    side.innerHTML = '';
    $('#ptop', this.root).innerHTML = '';
    $('.analysis', this.root).dataset.mode = this.play ? 'play' : this.retry ? 'retry' : this.explore ? 'explore' : this.mode;
    const verdict = $('#verdict', this.root);
    verdict.innerHTML = '';
    verdict.classList.toggle('hidden', this.mode === 'summary');
    this.renderBar();
    this.renderNav();
    this.links = [];
    this.hoverLink = null;
    if (this.play) this.renderPlay(body);
    else if (this.retry) this.renderRetry(body);
    else if (this.explore) this.renderExplore(body);
    else if (this.mode === 'summary') this.renderSummary(body);
    else this.renderReviewMode(body);
    body.scrollTop = 0;
    this.renderDock();
    // en de uitleg wordt alleen groter en nooit kleiner
    const top = $('#ptop', this.root);
    if (stacked) top.style.minHeight = `${this.topH = Math.max(this.topH || 0, top.offsetHeight)}px`;
    else top.style.minHeight = '';
    panel.style.minHeight = '';
    this.paintStrip();
  }

  // Vaste delen: de zettenlijst rechts, en onderin de grafiek met een rij knoppen. Ze verspringen niet per zet.
  renderDock() {
    const dock = $('#pdock', this.root);
    const side = $('#pside', this.root);
    const summary = this.mode === 'summary' && !this.play;
    dock.innerHTML = '';
    dock.classList.toggle('hidden', !!this.play || (summary && this.phone));
    if (!summary && !this.play && !this.phone) {
      const list = this.moveList();
      const head = h(`<div class="a-head"><h3>Zetten</h3>
        <button class="icon-only" data-go="first" title="Naar het begin (Home)" aria-label="Naar het begin">${ICON.first}</button>
        <button class="icon-only" data-go="last" title="Naar het einde (End)" aria-label="Naar het einde">${ICON.last}</button>
        <button class="icon-only" data-snd title="Geluid aan/uit" aria-label="Geluid aan/uit">${soundEnabled() ? ICON.sound : ICON.mute}</button></div>`);
      $$('[data-go]', head).forEach(b => b.addEventListener('click', () => this.nav(b.dataset.go)));
      side.append(head, list);
      const cur = $('.cur', list);
      if (cur) list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2 + cur.offsetHeight / 2);
    }
    if (dock.classList.contains('hidden')) return;
    const pad = parseFloat(getComputedStyle(dock).paddingLeft) * 2;
    dock.append(this.graph(Math.max(56, Math.min(96, window.innerHeight * 0.085)), dock.clientWidth - pad));
    if (this.phone) return;
    const tools = h('<div class="a-tools"></div>');
    if (!summary) {
      const over = h(`<button class="btn" title="Overzicht van de partij (O)">${ICON.overview} Overzicht</button>`);
      over.addEventListener('click', () => this.nav('summary'));
      tools.append(over);
    }
    const play = this.playButton(summary ? fenAt(this.game, this.ply) : this.currentFen());
    if (play) tools.append(play);
    const flip = h(`<button class="btn icon-btn" title="Draai bord (F)" aria-label="Draai bord">${ICON.flip}</button>`);
    flip.addEventListener('click', () => this.nav('flip'));
    tools.append(flip);
    if (!this.practice && !summary) tools.append(h(this.star('btn icon-btn')));
    dock.append(tools);
  }

  coach(inner) {
    return h(`<div class="coach"><div class="face">${ICON.coach}</div><div class="bubble">${inner}</div></div>`);
  }

  playerName(c) { return escRaw((c === 'w' ? this.a.white : this.a.black)?.name || (c === 'w' ? 'Wit' : 'Zwart')); }

  summaryText() {
    const pc = this.a.playerColor || 'w';
    const s = this.review.summary[pc];
    const mine = this.review.moves.filter(m => m.color === pc);
    const parts = [];
    if (this.a.outcome === 'win') parts.push('Gewonnen, goed gedaan!');
    else if (this.a.outcome === 'loss') parts.push('Verloren, maar hier kun je veel van leren.');
    else if (this.a.outcome === 'draw') parts.push('Remise.');
    if (s.accuracy !== null) parts.push(`Je nauwkeurigheid was <b>${nl(s.accuracy)}%</b> ${info('accuracy')}.`);
    const great = (s.counts.brilliant || 0) + (s.counts.great || 0);
    if (great) parts.push(`Je speelde ${great} geweldige zet${great > 1 ? 'ten' : ''}!`);
    if (s.counts.tricky) parts.push(`${s.counts.tricky === 1 ? 'Eén zet was' : `${s.counts.tricky} zetten waren`} lastig voor je tegenstander.`);
    const worst = mine.filter(m => BAD.includes(m.cls)).sort((a, b) => b.loss - a.loss)[0];
    if (worst) parts.push(`Grootste leermoment: <b>${this.gameLink(worst.ply, this.moveLabel(worst))}</b>. ${this.linkify(worst.brief, worst.ply)}`);
    const tags = Object.entries(s.tags).filter(([t]) => t !== 'delivered_mate').sort((a, b) => b[1] - a[1]);
    if (tags.length && !this.a.playerColor) parts.push(`Let vooral op: <b>${esc(TAG_LABEL[tags[0][0]] || tags[0][0])}</b> (${tags[0][1]}×).`);
    return parts.join(' ');
  }

  summaryTitle() {
    const other = this.a.opponent ? escRaw(this.a.opponent) : '';
    const t = { win: 'Gewonnen', loss: 'Verloren', draw: 'Remise' }[this.a.outcome];
    if (!t) return `${this.playerName('w')} tegen ${this.playerName('b')}`;
    return other ? `${t} ${this.a.outcome === 'draw' ? 'tegen' : 'van'} ${other}` : t;
  }

  renderSummary(body) {
    const r = this.review;
    const sw = r.summary.w;
    const sb = r.summary.b;
    if (this.notice) body.append(h(`<div class="notice">${this.notice}</div>`));
    this.say(body, this.coach(`${this.phone ? this.star() : `<div class="head">${this.a.outcome ? resultIcon(this.a.outcome) : ''}<span class="ttl">${this.summaryTitle()}</span>${this.star()}</div>`}<div>${this.summaryText()}</div>`));
    if (!this.practice) body.append(noteBox(this.a.id));
    if (this.a.playerColor) body.append(this.takeaways());
    if (this.phone) body.append(this.graph(Math.max(90, Math.min(130, window.innerHeight * 0.11)), body.clientWidth - 28));
    const rows = CLS_ORDER.map(k => {
      const a = sw.counts[k] || 0;
      const b = sb.counts[k] || 0;
      return `<tr class="cls-row ${a + b === 0 ? 'zero' : 'can-open'}" ${a + b ? `data-cls="${k}"` : ''} title="${escRaw(CLS_HELP[k])}"><td class="label" style="color:${CLS[k].color}">${a + b ? `<button type="button" aria-expanded="false">${CLS[k].label}${ICON.back}</button>` : CLS[k].label}</td><td class="cnt" style="color:${a ? CLS[k].color : ''}">${a}</td><td class="ic">${clsIcon(k, 22)}</td><td class="cnt" style="color:${b ? CLS[k].color : ''}">${b}</td></tr>`;
    }).join('');
    // speciale zetten (vork, offer, gevangen stuk …) tellen ook gewoon mee bij hun eigen soort
    const [ga, gb] = ['w', 'b'].map(c => r.moves.filter(m => m.color === c && m.special).length);
    const gold = ga + gb ? `<tr class="cls-row can-open gold-row" data-cls="gold" title="Een zet met een naam, zoals een vork, een offer of een gevangen stuk, die ook echt werkt"><td class="label"><button type="button" aria-expanded="false"><span class="gold-text">Speciaal</span>${ICON.back}</button></td><td class="cnt">${ga}</td><td class="ic">${goldIcon(22)}</td><td class="cnt">${gb}</td></tr>` : '';
    const table = h(`<table class="acc-table">
      <tr><td class="label">Spelers</td>${['w', 'b'].map(c => `<td class="pname">${c === this.a.playerColor ? '<span class="you-tag">jij</span>' : this.playerName(c)}<small>${c === 'w' ? 'wit' : 'zwart'}</small></td>`).join('<td></td>')}</tr>
      <tr><td class="label">Nauwkeurigheid ${info('accuracy')}</td><td><span class="acc-box w">${nl(sw.accuracy ?? '–')}</span></td><td></td><td><span class="acc-box b">${nl(sb.accuracy ?? '–')}</span></td></tr>
      <tr><td colspan="4"><div class="sep"></div></td></tr>
      ${gold}${rows}
      <tr><td colspan="4"><div class="sep"></div></td></tr>
      <tr><td class="label">Partijrating ${info('gamerating')}</td><td><span class="acc-box w" data-gr="w"></span></td><td></td><td><span class="acc-box b" data-gr="b"></span></td></tr>
      <tr><td colspan="4"><div class="sep"></div></td></tr>
      <tr><td colspan="4" class="adv-title">Vaardigheden ${info('skills')}</td></tr>
      ${SKILLS.map(k => `<tr class="cls-row"><td class="label">${SKILL_NL[k]}</td><td data-sk="w-${k}"></td><td></td><td data-sk="b-${k}"></td></tr>`).join('')}
    </table>`);
    this.paintSkills(table);
    $$('[data-cls]', table).forEach(row => row.addEventListener('click', () => this.toggleClass(table, row.dataset.cls)));
    (this.phone ? body : $('#pside', this.root)).append(table); // naast elkaar als er plek is
    if (this.openCls) { // terug uit een zet: de lijst staat nog open
      const cls = this.openCls;
      this.openCls = null;
      this.toggleClass(table, cls);
    }
    const pcTimes = this.a.playerColor && timeSummary(this.game.moves, this.times, this.a.playerColor);
    if (r.opening) body.append(h(`<div class="muted">Opening: <b style="color:var(--text)">${esc(r.opening.name)}</b> (${esc(r.opening.eco)})</div>`));
    const time = pcTimes && `<div class="muted">Tijd per zet: meestal <b style="color:var(--text)">${timeText(pcTimes.usual)}</b>, het langst ${timeText(pcTimes.longest.t)} bij ${this.gameLink(pcTimes.longest.ply, this.moveLabel(r.moves[pcTimes.longest.ply - 1]))}</div>`;
    if (time) body.append(h(time));
    const off = offLine(this.a);
    if (off) body.append(h(`<a class="off-line" href="#/openingen/trainer/${off.line}">Zet ${Math.ceil(off.ply / 2)}: jij speelde <b>${esc(off.san)}</b>, in de trainer is het <b>${esc(off.want)}</b>. <span>Oefen dit</span></a>`));
    // belangrijke momenten
    const pc = this.a.playerColor;
    const key = r.moves.filter(m => (!pc || m.color === pc) && ((m.special && m.tag.key !== 'enpassant') || ['blunder', 'mistake', 'miss', ...SPECIAL].includes(m.cls)));
    if (key.length) {
      body.append(h(`<div class="section-title">Belangrijke momenten <span class="hint">${pc ? 'van jou' : ''} – klik om erheen te gaan</span>${this.canPractise() ? `<a class="btn btn-small" href="#/training/potje/${encodeURIComponent(this.a.id)}/partij">${ICON.target} Oefen</a>` : ''}</div>`));
      const list = h('<div class="moments"></div>');
      for (const m of key.slice(0, 12)) {
        list.append(this.momentRow(m));
      }
      body.append(list);
    }
    body.append(this.legend());
    body.append(h(`<div class="muted small" style="margin-top:6px">Wijkt het af van chess.com? ${info('chesscom')}</div>`));
    if (!this.practice) body.append(this.gameTools());
  }

  // Valt er iets te oefenen uit deze partij? (Training: "Oefen je laatste potje")
  canPractise() { return !this.practice && (this.nMoments ??= gameMoments(this.a).length) > 0; }

  momentRow(m) {
    const b = h(`<button class="moment">${clsIcon(m.cls, 20, m.special)}<span class="mv">${esc(this.moveLabel(m))}</span><span class="txt">${m.special ? `<b class="gold-text">${esc(m.tag.label)}${this.tagWon(m)}.</b> ` : ''}${this.linkify(m.brief, m.ply)}</span></button>`);
    b.addEventListener('click', () => { this.mode = 'review'; this.goTo(m.ply); });
    return b;
  }

  // Alle zetten van één soort uitklappen onder de rij in de tabel (nog een keer klikken = dicht)
  toggleClass(table, cls) {
    const close = this.openCls === cls;
    const old = $('.cls-row.open', table);
    if (old) {
      old.classList.remove('open');
      $('button', old).setAttribute('aria-expanded', 'false');
      old.nextElementSibling.remove();
    }
    this.openCls = close ? null : cls;
    if (close) return;
    const row = $(`[data-cls="${cls}"]`, table);
    row.classList.add('open');
    $('button', row).setAttribute('aria-expanded', 'true');
    const out = document.createElement('tr');
    out.className = 'cls-moves';
    out.innerHTML = '<td colspan="4"><div class="moments"></div></td>';
    const list = $('.moments', out);
    const me = this.a.playerColor;
    for (const c of me === 'b' ? ['b', 'w'] : ['w', 'b']) {
      const moves = this.review.moves.filter(m => m.color === c && (cls === 'gold' ? m.special : m.cls === cls));
      if (!moves.length) continue;
      list.append(h(`<div class="who"><span class="colordot ${c}"></span>${c === me ? 'Jij' : this.playerName(c)} <span class="muted">${moves.length}×</span></div>`), ...moves.map(m => this.momentRow(m)));
    }
    row.after(out);
  }

  // Partijrating en vaardigheden. Eerst met vaste gemiddelden, daarna vergeleken met je andere partijen.
  paintSkills(table) {
    const paint = base => {
      for (const c of ['w', 'b']) {
        const sum = this.review.summary[c];
        const rating = +(c === 'w' ? this.a.white : this.a.black)?.rating || null;
        $(`[data-gr="${c}"]`, table).textContent = gameRating(sum.accuracy, sum.moves, rating, base) ?? '–';
        const grades = skillGrades(sum.skills, rating, base);
        for (const k of SKILLS) $(`[data-sk="${c}-${k}"]`, table).innerHTML = grades[k] ? `<span title="${CLS[grades[k]].label}">${clsIcon(grades[k], 22)}</span>` : '<span class="muted">–</span>';
      }
    };
    paint(null);
    this.history().then(all => { if (table.isConnected && all.length) paint(baseline(all)); });
  }

  // Eerdere analyses waarin jouw kant bekend is, nieuwste eerst
  history() {
    this.historyP ||= store.allAnalyses()
      .then(all => all.filter(a => a.id !== this.a.id && a.playerColor && a.review)
        .sort((x, y) => (y.endTime || Date.parse(y.date) / 1000 || 0) - (x.endTime || Date.parse(x.date) / 1000 || 0)))
      .catch(() => []);
    return this.historyP;
  }

  // "Kort samengevat": fases, je valkuil (ook vergeleken met eerdere partijen) + tip, je sterkste moment.
  // Eerst zonder geschiedenis tekenen, daarna bijwerken zodra de eerdere partijen geladen zijn.
  takeaways() {
    const box = h(`<div class="takeaways"><div class="section-title">Kort samengevat${this.practice ? '' : `<button type="button" class="btn btn-small" data-share title="Deel een moment als bewegend plaatje">${ICON.share} Deel</button>`}</div><ul></ul></div>`);
    $('[data-share]', box)?.addEventListener('click', () => openShare(this.root, { game: this.game, review: this.review, a: this.a, orientation: this.orientation }));
    const paint = history => {
      const items = gameTakeaways(this.review, this.a.playerColor, history);
      $('ul', box).innerHTML = items.map(it => `<li class="tk-${it.kind}">${it.kind === 'strong'
        ? `Sterkste moment: ${this.gameLink(it.ply, this.moveLabel(this.review.moves[it.ply - 1]))}.`
        : esc(it.text)}</li>`).join('');
    };
    paint([]);
    this.history().then(hist => { if (box.isConnected && hist.length) paint(hist); });
    return box;
  }

  legend() {
    return h(`<details class="help"><summary>Wat betekenen de symbolen en getallen?</summary><div class="legend" style="margin-top:8px">${CLS_ORDER.map(k => `${clsIcon(k, 20)}<div><b style="color:${CLS[k].color}">${CLS[k].label}</b>: ${esc(CLS_HELP[k])}</div>`).join('')}${goldIcon(20)}<div><b class="gold-text">Speciaal</b>: een zet met een naam, zoals een vork, een offer of een gevangen stuk, die ook echt werkt. Het teken houdt zijn eigen kleur en krijgt een gouden rand.</div></div>
      <p class="muted" style="font-size:12px">De getallen (+1,0 / −0,5) zeggen wie beter staat: + is goed voor wit, − goed voor zwart, in "pionnen" (+1 = ongeveer één pion voor). M3 = mat in 3. ${info('eval')} Meer uitleg: <a href="#/uitleg">Uitleg</a>.</p></details>`);
  }

  // Jouw kant kiezen (bijv. als er een verkeerde naam was ingesteld) en de partij opnieuw laten analyseren
  gameTools() {
    const a = this.a;
    const opt = (v, t) => `<option value="${v}" ${(a.playerColor || '') === v ? 'selected' : ''}>${t}</option>`;
    const box = h(`<details class="help game-tools"><summary>Klopt er iets niet? Opnieuw analyseren of je kant wijzigen</summary>
      <div class="gt-row"><label>Jij was in deze partij <select>${opt('w', `${escRaw(a.white?.name || 'Wit')} (wit)`)}${opt('b', `${escRaw(a.black?.name || 'Zwart')} (zwart)`)}${opt('', 'geen van beiden')}</select></label></div>
      <div class="gt-row"><button class="btn btn-small" data-act="re">${ICON.retry} Opnieuw analyseren</button>
        <span class="muted small">Geanalyseerd ${a.analysedAt ? new Date(a.analysedAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) : ''}${a.engine?.depth ? ` op diepte ${a.engine.depth}` : ''}. Opnieuw gebeurt op diepte ${store.setting('depth')} (zie Instellingen).</span></div>
    </details>`);
    $('select', box).addEventListener('change', async e => {
      const pc = e.target.value || null;
      const next = withPerspective(this.a, pc, { openings: this.openings });
      await store.saveAnalysis(next);
      const root = this.root;
      this.destroy();
      activeView = new ReviewView(root, next, this.openings, new URLSearchParams(), { notice: pc ? `Nu bekeken vanuit ${pc === 'w' ? 'wit' : 'zwart'} (${escRaw((pc === 'w' ? next.white : next.black)?.name || '')}).` : 'Nu bekeken zonder "jouw" kant.' });
    });
    $('[data-act="re"]', box).addEventListener('click', () => {
      const rec = recordOf(this.a);
      const want = colorOf(rec, store.setting('user'));
      const pc = want || this.a.playerColor;
      const fixed = pc !== rec.playerColor ? recordWithPerspective(rec, pc) : rec;
      renderReview(this.root, this.a.id, new URLSearchParams(), { record: fixed, notice: 'Opnieuw geanalyseerd.' });
    });
    return box;
  }

  playButton(fen) {
    const c = new Chess(fen);
    if (c.isGameOver()) return null;
    const b = h(`<button class="btn btn-play">${ICON.bot} Speel vanaf hier tegen computer</button>`);
    b.addEventListener('click', () => this.startPlay(fen));
    return b;
  }

  renderReviewMode(body) {
    const m = this.curMove();
    const hide = !this.showBest;
    if (!m) {
      this.say(body, this.coach(`<div class="head">Beginstelling</div><div class="txt">Loop met ▶ (of de pijltjestoetsen) door de partij. Bij elke zet zie ik hoe goed hij was, en welke zetten óók goed waren en waarom.</div>`));
    } else {
      const ev = m.evalAfter;
      // telefoon: de reden staat los van de regel "Beste was", dus noem de zet zelf in plaats van "Die zet"
      const why = !hide && m.bestWhy ? ` ${this.linkify(this.phone ? m.bestWhy.replace(/^Die zet/, m.bestSan) : m.bestWhy, this.ply)}` : '';
      const bestPv = this.a.positions[this.ply - 1]?.lines?.[0]?.pv || [];
      const bestLine = formatLine(fenAt(this.game, this.ply - 1), pvToSan(fenAt(this.game, this.ply - 1), bestPv, 5));
      const label = BAD.includes(m.cls) ? 'Beste was' : 'Sterker was';
      const showLine = !hide && m.bestLineSan && (why || BAD.includes(m.cls) || (this.phone && m.bestUci !== m.uci && m.cls !== 'book'));
      // telefoon: "Een fout." of "Uitstekend van Jan." staat al in de kop erboven
      const short = t => (this.phone ? t.replace(/^(?:De beste zet|Uitstekend|Goede zet|Een fout|Niet de beste keuze|Gemiste kans)(?: van [^\s.]+)?\. (?=\S)/, '') : t);
      const text = this.linkify(short(showLine ? m.text.replace(/ (?:(?:Beter(?: voor .+?)? was|Nog sterker was) .*|\S+ was net iets beter\.|Objectief was \S+ iets sterker\.)$/, '') : m.text), this.ply, { hide });
      // hoe lang duurde deze zet? Op een telefoon in de kop, anders naast de klok; een snelle fout krijgt een zin achteraan
      const spent = this.times[this.ply - 1];
      const rush = m.color === this.a.playerColor && rushed(m, spent) ? ` <span class="rush">Je speelde dit in ${timeText(spent)}, met nog ${fmtClock(m.clock)} op de klok.</span>` : '';
      const play = (t, title) => `<button type="button" class="play-line" title="${title}">${t}</button>`;
      let best = '';
      // telefoon: de beste zet staat altijd in beeld op een vaste regel onderin het vak, de reden loopt mee in de tekst
      if (showLine && !this.phone) best = `<div class="bestline"><b>${label}:</b> ${this.linkify(bestLine, this.ply)}.${why} ${play('Bekijk', 'Loop zelf zet voor zet door deze variant')}</div>`;
      // Hoe gaat het verder?
      const after = fenAt(this.game, this.ply);
      const follow = hide && BAD.includes(m.cls) ? [] : m.follow;
      const lineOf = f => this.linkify(formatLine(after, pvToSan(after, f.ucis, f.ucis.length)), this.ply);
      const next = this.phone ? '' : follow.map((f, k) => `<div class="bestline"><b>${f.label}:</b> ${lineOf(f)} <button type="button" class="play-line" data-follow="${k}" title="Loop zelf zet voor zet door dit vervolg">Bekijk</button></div>`).join('');
      // telefoon: één regel met zetten; zijn er meer reeksen, dan kies je met de knopjes erboven welke je ziet
      const lines = !this.phone ? [] : [
        ...(showLine ? [{ tab: label, html: this.linkify(bestLine, this.ply), fen: fenAt(this.game, this.ply - 1), ucis: bestPv.slice(0, 7) }] : []),
        ...follow.map(f => ({ tab: f.accepted ? 'Offer aangenomen' : follow.length > 1 ? 'Niet aangenomen' : BAD.includes(m.cls) ? 'Afgestraft' : 'Vervolg', html: lineOf(f), fen: after, ucis: f.ucis })).reverse(),
      ];
      if (lines.length > 1) best = `<div class="line-tabs">${lines.map((l, k) => `<button type="button" data-line="${k}" aria-pressed="${!k}">${l.tab}</button>`).join('')}</div>`;
      if (lines.length) best += `<div class="bestline one">${lines.length > 1 ? '' : `<b>${lines[0].tab}</b>`}<span class="bl-moves">${lines[0].html}</span>${play('Bekijk', 'Loop zelf zet voor zet door deze variant')}</div>`;
      let shownLine = lines[0];
      const retryLine = this.phone && hide && BAD.includes(m.cls) ? '<div class="bestline one"><span class="bl-moves">Zie jij een betere zet?</span><button type="button" class="play-line" data-retry>Probeer opnieuw</button></div>' : '';
      const end = this.endHere();
      const endLine = end ? `<div class="end-line"><b>${esc(end.title)}</b> ${escRaw(this.endSub(end))}</div>` : '';
      const coach = this.coach(`${endLine}<div class="head">${clsIcon(m.cls, 24, m.special)}<span class="ttl" title="${escRaw(sanWords(m.san))}">${esc(this.moveLabel(m))} ${VERB[m.cls]}</span>${this.phone && spent !== null ? `<span class="spent" title="Zo lang duurde deze zet">${timeText(spent)}</span>` : ''}<span class="ev ${evClass(ev)}" title="${escRaw(evalWords(ev))}">${esc(fmtEval(ev))}</span>${info('eval')}</div>
        <div class="txt">${text}${this.phone && showLine ? why : ''}${rush}</div>${best}${next}${retryLine}`);
      $('[data-retry]', coach)?.addEventListener('click', () => this.startRetry());
      $$('[data-follow]', coach).forEach(b => b.addEventListener('click', () => { const { ucis } = follow[b.dataset.follow]; this.startExplore(after, ucis[0], ucis); }));
      $$('[data-line]', coach).forEach(b => b.addEventListener('click', () => {
        shownLine = lines[b.dataset.line];
        $$('[data-line]', coach).forEach(x => x.setAttribute('aria-pressed', x === b));
        $('.bl-moves', coach).innerHTML = shownLine.html;
      }));
      $('.play-line:not([data-retry], [data-follow])', coach)?.addEventListener('click', () => {
        const { fen, ucis } = shownLine || { fen: fenAt(this.game, this.ply - 1), ucis: bestPv.slice(0, 7) };
        this.startExplore(fen, ucis[0], ucis);
      });
      this.say(body, coach);
    }
    const actions = this.reviewActions(m);
    if (this.phone) {
      if (actions) body.append(actions);
      const play = this.playButton(fenAt(this.game, this.ply));
      if (play) body.append(play);
    }
    // goede zetten in de stelling vóór deze zet
    const idx = m ? this.ply - 1 : 0;
    const fen = fenAt(this.game, idx);
    const mover = fen.split(' ')[1];
    const title = m ? `Goede zetten voor ${mover === 'w' ? 'wit' : 'zwart'} op zet ${m.moveNo}` : 'Goede eerste zetten';
    body.append(this.phone ? h(`<div class="section-title">${title}</div>`) : h(`<div class="a-head"><h3 title="${title}">Goede zetten hier</h3></div>`));
    if (hide) {
      const box = h('<div class="cands-hidden"><span>Verborgen, zodat je eerst zelf kunt zoeken. Tip: speel je idee gewoon op het bord.</span></div>');
      const b = h(`<button class="btn btn-small">${ICON.eye} Toon goede zetten</button>`);
      b.addEventListener('click', () => this.setShowBest(true));
      box.append(b);
      body.append(box);
    } else {
      const cands = h('<div class="cands"></div>');
      body.append(cands);
      this.fillCandidates(cands, fen, this.a.positions[idx]?.lines || [], m ? m.uci : null, m);
    }
    if (!this.phone && actions) body.append(actions);
  }

  // Beste zet, Laat zien en Probeer opnieuw. Op een telefoon zitten de eerste twee al in de balk onderin.
  reviewActions(m) {
    const box = h('<div class="a-acts"></div>');
    const add = (html, fn, { on = null, off = false, title = '' } = {}) => {
      const b = h(`<button class="btn" ${on === null ? '' : `aria-pressed="${on}"`} ${off ? 'disabled' : ''} title="${title}">${html}</button>`);
      b.addEventListener('click', fn);
      box.append(b);
    };
    const retry = !!m && BAD.includes(m.cls);
    if (!this.phone) {
      add(`${ICON.bulb} Beste zet`, () => this.setShowBest(!this.showBest), { on: this.showBest, title: 'Pijl, beste zet in de uitleg en de lijst met goede zetten' });
      add(`${ICON.play} Laat zien`, () => this.playLine(m.show.line), { off: !(m?.show.line.length > 1), title: 'Speel af wat er na deze zet gebeurt' });
    } else if (!retry) return null;
    add(`${ICON.retry} Probeer opnieuw`, () => this.startRetry(), { off: !retry, title: 'Zoek zelf een betere zet' });
    return box;
  }

  fillCandidates(el, fen, storedLines, playedUci, playedMove) {
    const mover = fen.split(' ')[1];
    const mine = mover === this.a.playerColor;
    const render = (lines, done) => {
      if (!el.isConnected) return;
      el.innerHTML = '';
      if (!lines.length) { el.append(h('<div class="loading">Engine rekent…</div>')); return; }
      const best = lines[0];
      let playedShown = false;
      const seen = new Set(); // tijdens het rekenen kan dezelfde zet even twee keer in de lijst staan
      for (const l of lines) {
        if (seen.has(l.uci)) continue;
        seen.add(l.uci);
        const { cls } = candidateClass(best, l, mover);
        const why = this.explain(fen, l);
        const isPlayed = l.uci === playedUci;
        if (isPlayed) playedShown = true;
        el.append(this.candRow({ fen, uci: l.uci, pv: l.pv, san: why.san, cls, ev: lineEval(l), why: why.reasons.slice(0, 2).join(' '), played: isPlayed, mine, playedSan: playedMove?.san }));
      }
      if (playedUci && !playedShown && playedMove) {
        const why = this.explain(fen, { uci: playedUci, pv: [] });
        el.append(this.candRow({ fen, uci: playedUci, san: playedMove.san, cls: playedMove.cls, ev: playedMove.evalAfter, evStr: playedMove.evalAfterStr, why: playedMove.brief || why.main, played: true, mine }));
      }
      if (!done) el.append(h('<div class="loading">Engine rekent verder…</div>'));
    };
    render(storedLines, false);
    let last = 0;
    this.live.analyse(fen, {
      depth: 14, multipv: 5, movetime: 4000,
      onUpdate: (res, done) => {
        const now = performance.now();
        if (!done && (now - last < 500 || res.depth < 10)) return;
        last = now;
        render(res.lines, done);
      },
    }).catch(e => console.warn(e));
  }

  // you = false als de zet van de tegenstander is (dan "het paard" i.p.v. "je paard")
  explain(fen, line, you = fen.split(' ')[1] === (this.a.playerColor || fen.split(' ')[1])) {
    const key = `${fen}|${line.uci}|${line.mate ?? ''}|${(line.pv || []).slice(0, 4).join(',')}|${you}`;
    if (!this.explCache.has(key)) this.explCache.set(key, explainCandidate(fen, line.uci, { pv: line.pv, mate: line.mate, cp: line.cp, you }));
    return this.explCache.get(key);
  }

  // o: { fen, uci, pv?, san, cls, ev, evStr?, why, played, mine, playedSan? }
  candRow(o) {
    const evStr = o.evStr || fmtEval(o.ev);
    const tag = o.played ? `<span class="tag">${o.mine ? 'jouw zet' : 'gespeeld'}</span>` : '';
    const row = h(`<button class="cand ${o.played ? 'played' : ''} ${GOODISH.includes(o.cls) ? '' : 'weak'}" title="${escRaw(`${sanWords(o.san)} · ${CLS[o.cls]?.label || ''}`)}">${clsIcon(o.cls, 20)}<span class="san">${esc(o.san)}${tag}</span><span class="ev ${evClass(o.ev)}" title="${escRaw(evalWords(o.ev))}">${esc(evStr)}</span><span class="why">${esc(o.why)}</span></button>`);
    row.addEventListener('mouseenter', () => this.candPreview(o));
    row.addEventListener('mouseleave', () => this.clearPreview());
    row.addEventListener('click', () => { this.preview = null; this.startExplore(o.fen, o.uci, o.pv); });
    return row;
  }

  // Laat het bord zien NA deze zet (in plaats van de zet die gespeeld is), met de zet blauw gemarkeerd.
  candPreview(o) {
    const c = new Chess(o.fen);
    let mv;
    try { mv = c.move(uciMove(o.uci)); } catch { return; }
    let label;
    if (o.played) label = `${o.mine ? 'Jouw zet' : 'Gespeeld in de partij'}: <b>${esc(mv.san)}</b>`;
    else label = `Voorbeeld: na <b>${esc(mv.san)}</b>${o.playedSan ? ` <span class="sub">(${o.mine ? 'jij speelde' : 'gespeeld'}: ${esc(o.playedSan)})</span>` : ''}`;
    this.setPreview({ fen: c.fen(), lastMove: [mv.from, mv.to], color: o.played ? CLS[o.cls]?.color : PREVIEW_BLUE, cls: o.cls, to: mv.to, ev: o.ev, label });
  }

  graph(height, width = 392) {
    return graphSvg(this.review, {
      width, height, ply: this.explore || this.retry ? null : this.ply, me: this.a.playerColor, game: this.game,
      onPick: i => { if (this.mode === 'summary') this.mode = 'review'; this.goTo(i); },
    });
  }

  moveList() {
    const el = h('<div class="movelist"></div>');
    const ms = this.review.moves;
    if (ms[0]?.color === 'b') { el.append(h(`<div class="no">${ms[0].moveNo}.</div>`), h('<div class="mv"></div>')); }
    for (const m of ms) {
      if (m.color === 'w') el.append(h(`<div class="no">${m.moveNo}.</div>`));
      const cell = h(`<div class="mv ${m.ply === this.ply && !this.explore ? 'cur' : ''}" title="${escRaw(`${m.moveNo}${m.color === 'w' ? '.' : '...'} ${sanWords(m.san)} (${CLS[m.cls]?.label || ''})`)}">${clsIcon(m.cls, 18, m.special)}<span>${esc(m.san)}</span></div>`);
      cell.addEventListener('click', () => { if (this.mode === 'summary') this.mode = 'review'; this.goTo(m.ply); });
      el.append(cell);
    }
    return el;
  }

  // ---------- zelf zetten doen ----------
  onUserMove(orig, dest) {
    const fen = this.currentFen();
    const chess = new Chess(fen);
    const piece = chess.get(orig);
    const promo = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : undefined;
    const uci = orig + dest + (promo || '');
    if (this.play) return this.playUserMove(orig, dest, promo);
    if (this.retry) return this.checkRetry(uci);
    if (this.explore) {
      try { playMove(this.explore.chess.move({ from: orig, to: dest, promotion: promo }).san); } catch { return this.update(); }
      this.explore.best = null;
      this.liveEval = null;
      return this.update();
    }
    this.startExplore(fen, uci);
  }

  // ---------- verkennen ----------
  // line: optioneel de hele variant (uci's vanaf fen), bijv. "Beste was …" of de engine-lijn van een goede zet.
  // Dan kun je er met ◀ ▶ (of de pijltjestoetsen) zet voor zet doorheen stappen.
  startExplore(fen, ucis, line = null) {
    const list = Array.isArray(ucis) ? ucis : [ucis];
    const chess = new Chess(fen);
    for (const u of list) {
      try { chess.move(uciMove(u)); } catch { break; }
    }
    const hist = chess.history();
    if (!hist.length) return;
    this.preview = null;
    this.retry = null;
    this.explore = { baseFen: fen, chess, best: null, line: this.lineInfo(fen, line) };
    if (this.linePos() === null) this.explore.line = null; // de zetten horen niet bij die variant
    this.liveEval = null;
    this.update();
    this.toBoard();
    playMove(hist[hist.length - 1]);
  }

  // Een variant vanaf de stelling vóór de huidige zet vanzelf afspelen. Doet de lezer zelf iets, dan stopt het.
  playLine(ucis) {
    this.startExplore(fenAt(this.game, this.ply - 1), ucis[0], ucis);
    const x = this.explore;
    const step = n => {
      clearTimeout(this.autoT);
      this.autoT = setTimeout(() => {
        if (this.explore !== x || this.linePos() !== n || n >= (x.line?.ucis.length || 0) || this.preview) return;
        this.exploreTo(n + 1);
        step(n + 1);
      }, 1100);
    };
    step(1);
  }

  lineInfo(fen, ucis) {
    if (!Array.isArray(ucis) || ucis.length < 2) return null;
    const c = new Chess(fen);
    const out = { ucis: [], sans: [] };
    for (const u of ucis) {
      let mv;
      try { mv = c.move(uciMove(u)); } catch { break; }
      out.ucis.push(mv.from + mv.to + (mv.promotion || ''));
      out.sans.push(mv.san);
    }
    return out.ucis.length >= 2 ? out : null;
  }

  // Hoeveel zetten van de variant staan er nu op het bord? null = je speelt er zelf naast (of er is geen variant).
  linePos() {
    const x = this.explore;
    if (!x?.line) return null;
    const hist = x.chess.history({ verbose: true });
    if (hist.length > x.line.ucis.length) return null;
    for (let i = 0; i < hist.length; i++) {
      if (hist[i].from + hist[i].to + (hist[i].promotion || '') !== x.line.ucis[i]) return null;
    }
    return hist.length;
  }

  // Naar zet n van de variant (terug of vooruit).
  exploreTo(n) {
    const x = this.explore;
    if (!x) return;
    const chess = x.chess;
    const before = chess.history().length;
    while (chess.history().length > n) chess.undo();
    let san = null;
    let pos = this.linePos();
    while (pos !== null && pos < n && pos < x.line.ucis.length) {
      san = chess.move(uciMove(x.line.ucis[pos])).san;
      pos++;
    }
    if (chess.history().length === before && !san) return;
    x.best = null;
    this.liveEval = null;
    this.update();
    if (san) playMove(san);
    else playSound('move');
  }

  undoExplore(toLength = null) {
    if (!this.explore) return;
    const chess = this.explore.chess;
    // in een variant kun je terug tot de stelling vóór de eerste zet; nog een keer terug = naar de partij
    if (toLength === null && !chess.history().length) this.explore = null;
    else {
      if (toLength === null) chess.undo();
      else while (chess.history().length > toLength) chess.undo();
      if (!chess.history().length && !this.explore.line) this.explore = null;
      else this.explore.best = null;
    }
    this.liveEval = null;
    this.update();
    playSound('move');
  }

  renderExplore(body) {
    const x = this.explore;
    const chess = x.chess;
    const fen = chess.fen();
    const pos = this.linePos();
    const total = x.line?.sans.length || 0;
    const intro = pos !== null
      ? this.phone ? `Zet <b>${pos} van ${total}</b> van de variant.` : `Zet <b>${pos} van ${total}</b> van de variant. Stap er rustig doorheen met ◀ ▶ (of de pijltjestoetsen), of klik op een zet. Je mag ook zelf een andere zet proberen.`
      : 'Je speelt nu zelf zetten op het bord. De engine kijkt mee. Klik op een zet hieronder om daarheen terug te gaan.';
    const coach = this.coach(`<div class="head">${pos !== null ? 'Variant volgen' : 'Verkennen'}<span class="ev white" id="xev">…</span></div><div class="txt">${intro}<div class="explore-line" style="margin-top:6px"></div></div>`);
    const spans = pos !== null
      ? this.lineSpans(x.baseFen, x.line.sans, i => this.exploreTo(i + 1), pos - 1)
      : this.lineSpans(x.baseFen, chess.history(), i => this.undoExplore(i + 1));
    $('.explore-line', coach).append(...spans);
    this.say(body, coach);
    const acts = h('<div class="coach-actions"></div>');
    if (pos === null) {
      if (x.line) {
        const toLine = h(`<button class="btn btn-small" title="Terug naar de stelling waar je van de variant afging">Terug naar de variant</button>`);
        toLine.addEventListener('click', () => {
          while (chess.history().length && this.linePos() === null) chess.undo();
          x.best = null;
          this.liveEval = null;
          this.update();
          playSound('move');
        });
        acts.append(toLine);
      }
    }
    if (!this.phone && pos !== null && pos < total) {
      const back = h('<button class="btn btn-small">Terug naar de partij</button>');
      back.addEventListener('click', () => { this.explore = null; this.liveEval = null; this.update(); });
      acts.append(back);
    }
    if (acts.childElementCount) body.append(acts);
    const play = this.phone && this.playButton(fen);
    if (play) body.append(play);
    const st = gameOverText(chess);
    if (st) { body.append(h(`<div class="notice">${esc(st)}</div>`)); return; }
    body.append(h(`<div class="a-head"><h3>Goede zetten voor ${chess.turn() === 'w' ? 'wit' : 'zwart'}</h3></div>`));
    const cands = h('<div class="cands"><div class="loading">Engine rekent…</div></div>');
    body.append(cands);
    const mover = fen.split(' ')[1];
    const mine = mover === this.a.playerColor;
    let last = 0;
    this.live.analyse(fen, {
      depth: 16, multipv: 5, movetime: 6000,
      onUpdate: (res, done) => {
        if (!res.lines.length || !cands.isConnected) return;
        const ev = lineEval(res.lines[0]);
        this.liveEval = ev;
        this.explore.best = res.lines[0].uci;
        const xev = $('#xev', this.root);
        if (xev) { xev.textContent = fmtEval(ev); xev.className = `ev ${evClass(ev)}`; }
        if (!this.preview) this.setEvalBar(ev);
        const now = performance.now();
        if (!done && now - last < 500) return;
        last = now;
        if (!this.preview) this.cg.setAutoShapes([arrow(res.lines[0].uci, 'best')]);
        cands.innerHTML = '';
        for (const l of res.lines) {
          const { cls } = candidateClass(res.lines[0], l, mover);
          const why = this.explain(fen, l);
          cands.append(this.candRow({ fen, uci: l.uci, pv: l.pv, san: why.san, cls, ev: lineEval(l), why: why.reasons.slice(0, 2).join(' '), played: false, mine }));
        }
      },
    }).catch(e => console.warn(e));
  }

  // zetten met nummers als klikbare blokjes ("12. ♘f3", "12... e5"); cur = de zet die nu op het bord staat,
  // zetten erna (nog niet gespeeld) worden lichter getoond
  lineSpans(startFen, sans, onClick, cur = sans.length - 1) {
    const parts = startFen.split(' ');
    let no = parseInt(parts[5], 10) || 1;
    let white = parts[1] === 'w';
    return sans.map((s, i) => {
      const t = white ? `${no}. ${s}` : (i === 0 ? `${no}... ${s}` : s);
      if (!white) no++;
      white = !white;
      const el = h(`<span class="${i === cur ? 'cur' : i > cur ? 'future' : ''}">${esc(t)}</span>`);
      if (onClick) el.addEventListener('click', () => onClick(i));
      return el;
    });
  }

  // ---------- probeer opnieuw ----------
  startRetry() {
    const m = this.curMove();
    if (!m) return;
    const fen = fenAt(this.game, this.ply - 1);
    this.retry = { fen, color: m.color, move: m, best: m.bestUci, tries: 0, msg: null, showSolution: false };
    this.update();
    this.toBoard();
  }

  async checkRetry(uci) {
    const r = this.retry;
    r.tries++;
    r.msg = { ok: null, text: 'Even kijken…' };
    try { playMove(new Chess(r.fen).move(uciMove(uci)).san); } catch { /* ongeldig */ }
    this.renderPanel();
    const res = await this.live.analyse(r.fen, { depth: 14, multipv: 5, movetime: 4000 });
    if (this.retry !== r) return;
    const lines = res?.lines?.length ? res.lines : (this.a.positions[this.ply - 1]?.lines || []);
    const best = lines[0];
    let line = lines.find(l => l.uci === uci);
    if (!line) {
      const c = new Chess(r.fen);
      c.move(uciMove(uci));
      const after = await this.live.analyse(c.fen(), { depth: 12, multipv: 1, movetime: 3000 });
      const l0 = after?.lines?.[0];
      line = l0 ? { uci, pv: [uci, ...l0.pv], cp: l0.cp, mate: l0.mate } : { uci, pv: [uci], cp: 0 };
      if (c.isCheckmate()) line = { uci, pv: [uci], mate: r.color === 'w' ? 1 : -1 };
    }
    if (this.retry !== r) return;
    const { cls } = candidateClass(best, line, r.color);
    const why = this.explain(r.fen, line);
    const ok = ['best', 'excellent', 'good'].includes(cls) || uci === best?.uci;
    if (ok) {
      r.msg = { ok: true, text: `Goed gevonden! ${why.san} ${VERB[cls]}. ${why.reasons.slice(0, 2).join(' ')}` };
      r.solved = true;
      playSound('good');
      const c = new Chess(r.fen);
      const mv = c.move(uciMove(uci));
      r.fenShown = c.fen();
      r.lastMove = [mv.from, mv.to];
    } else {
      r.msg = { ok: false, text: `${why.san} ${VERB[cls]}, dat is nog niet goed genoeg. ${why.reasons.slice(0, 2).join(' ')} Probeer het nog eens!` };
      playSound('wrong');
    }
    this.update();
  }

  showSolution() {
    const r = this.retry;
    const m = r.move;
    r.showSolution = true;
    r.msg = { ok: null, text: `De beste zet was ${m.bestSan}. ${m.bestLineSan ? 'Variant: ' + m.bestLineSan : ''}` };
    this.update();
  }

  renderRetry(body) {
    const r = this.retry;
    const m = r.move;
    const coach = this.coach(`<div class="head">${ICON.retry.replace('<svg', '<svg width="20" height="20" style="color:var(--green)"')} Probeer opnieuw</div>
      <div class="txt">In de partij speelde ${r.color === 'w' ? 'wit' : 'zwart'} <b>${esc(m.san)}</b> (${CLS[m.cls].label.toLowerCase()}). Vind jij een betere zet? Speel hem op het bord.</div>`);
    const msg = r.msg && h(`<div class="retry-msg ${r.msg.ok === true ? 'ok' : r.msg.ok === false ? 'no' : ''}">${this.linkify(r.msg.text, this.ply)}</div>`);
    if (msg && this.phone) $('.txt', coach).replaceChildren(msg); // vast vak: het antwoord komt op de plek van de vraag
    this.say(body, coach);
    if (msg && !this.phone) $('.txt', coach).append(msg);
    if (!this.phone) body.append(h('<div class="a-head"><h3>Tip</h3></div>'), h('<p class="muted" style="margin:0">Kijk eerst naar schaak, slaan en dreigingen. Je mag zo vaak proberen als je wilt.</p>'));
    const acts = h('<div class="coach-actions"></div>');
    if (!r.solved) {
      const sol = h(`<button class="btn m-dup">${ICON.bulb} Toon oplossing</button>`);
      sol.addEventListener('click', () => this.showSolution());
      acts.append(sol);
    }
    const stop = h('<button class="btn m-dup">Terug naar de partij</button>');
    stop.addEventListener('click', () => { this.retry = null; this.update(); });
    acts.append(stop);
    body.append(acts);
  }

  // ---------- spelen tegen de computer ----------
  startPlay(fen) {
    const chess = new Chess(fen);
    if (chess.isGameOver()) return;
    const userColor = this.a.playerColor || chess.turn();
    const oppRating = (userColor === 'w' ? this.a.black : this.a.white)?.rating;
    const suggested = levelForRating(oppRating);
    this.live.cancel();
    this.preview = null;
    this.retry = null;
    this.explore = null;
    // de partij tot hier telt mee: een menselijke tegenstander kijkt ook naar de zetten ervoor
    const fens = [this.game.moves[0]?.fenBefore, ...this.game.moves.map(m => m.fenAfter)];
    this.play = {
      chess, startFen: fen, before: fens.slice(0, Math.max(0, fens.indexOf(fen))), userColor, level: levelById(this.playLevelId || suggested.id), suggested: oppRating ? suggested.id : null,
      thinking: false, hint: null, hints: 0, showEval: false, ev: null, over: null, token: 0, lastBotSan: null,
      prevOrientation: this.orientation,
    };
    this.setOrientation(userColor);
    this.update();
    this.toBoard();
    this.maybeBotMove();
  }

  setOrientation(color) {
    this.orientation = color === 'w' ? 'white' : 'black';
    this.cg.set({ orientation: this.orientation });
  }

  stopPlay() {
    const p = this.play;
    if (!p) return;
    p.token++;
    this.play = null;
    this.orientation = p.prevOrientation;
    this.cg.set({ orientation: this.orientation });
    this.update();
  }

  playUserMove(orig, dest, promo) {
    const p = this.play;
    if (p.over || p.thinking || p.chess.turn() !== p.userColor) return this.syncBoard();
    try { playMove(p.chess.move({ from: orig, to: dest, promotion: promo }).san); } catch { return this.syncBoard(); }
    this.afterPlayMove();
  }

  afterPlayMove() {
    const p = this.play;
    p.over = playOverText(p.chess, p.userColor);
    p.hint = null;
    this.update();
    this.evalPlay();
    if (p.over && !p.chess.isCheckmate()) playSound('end');
    if (!p.over) this.maybeBotMove();
  }

  async maybeBotMove() {
    const p = this.play;
    if (!p || p.over || p.chess.turn() === p.userColor) return;
    const my = ++p.token;
    p.thinking = true;
    p.hint = null;
    this.update();
    const t0 = performance.now();
    let res = null;
    try {
      res = await opponentMove(() => (this.botEngine ||= createEngine()), fensOf(p.chess, p.before), p.level);
    } catch (e) {
      console.warn('Computerzet mislukt', e);
    }
    const wait = 350 + Math.random() * 450 - (performance.now() - t0); // even "nadenken", voelt natuurlijker
    if (wait > 0) await sleep(wait);
    if (this.play !== p || my !== p.token) return;
    p.thinking = false;
    if (res?.uci) {
      try { p.lastBotSan = p.chess.move(uciMove(res.uci)).san; playMove(p.lastBotSan); } catch { /* zou niet mogen gebeuren */ }
    }
    this.afterPlayMove();
  }

  undoPlay() {
    const p = this.play;
    if (!p.chess.history().length) return;
    p.token++;
    p.thinking = false;
    p.chess.undo();
    while (p.chess.history().length && p.chess.turn() !== p.userColor) p.chess.undo();
    p.over = null;
    p.hint = null;
    p.lastBotSan = null;
    this.update();
    this.evalPlay();
    this.maybeBotMove();
  }

  switchPlayColor() {
    const p = this.play;
    p.token++;
    p.thinking = false;
    p.hint = null;
    p.userColor = p.userColor === 'w' ? 'b' : 'w';
    this.setOrientation(p.userColor);
    this.update();
    this.maybeBotMove();
  }

  restartPlay() {
    const p = this.play;
    p.token++;
    p.chess = new Chess(p.startFen);
    p.thinking = false;
    p.over = null;
    p.hint = null;
    p.hints = 0;
    p.lastBotSan = null;
    this.update();
    this.evalPlay();
    this.maybeBotMove();
  }

  async playHint() {
    const p = this.play;
    if (p.over || p.thinking || p.chess.turn() !== p.userColor) return;
    const fen = p.chess.fen();
    const res = await this.live.analyse(fen, { depth: 14, multipv: 1, movetime: 1500 });
    if (this.play !== p || p.chess.fen() !== fen || !res?.lines?.length) return;
    p.hint = res.lines[0].uci;
    p.hints++;
    this.update();
  }

  togglePlayEval() {
    const p = this.play;
    p.showEval = !p.showEval;
    this.update();
    this.evalPlay();
  }

  evalPlay() {
    const p = this.play;
    if (!p?.showEval) return;
    const chess = p.chess;
    if (chess.isCheckmate()) { p.ev = { mate: 0, winner: chess.turn() === 'w' ? 'b' : 'w' }; return this.setEvalBar(p.ev); }
    if (chess.isDraw()) { p.ev = { draw: true, cp: 0 }; return this.setEvalBar(p.ev); }
    const fen = chess.fen();
    this.live.analyse(fen, {
      depth: 12, multipv: 1, movetime: 1500,
      onUpdate: res => {
        if (this.play !== p || !p.showEval || p.chess.fen() !== fen || !res.lines.length) return;
        p.ev = lineEval(res.lines[0]);
        if (!this.preview) this.setEvalBar(p.ev);
      },
    }).catch(() => {});
  }

  analysePlay() {
    const p = this.play;
    p.token++;
    openPractice({ startFen: p.startFen, moves: p.chess.history({ verbose: true }), userColor: p.userColor, level: p.level });
  }

  renderPlay(body) {
    const p = this.play;
    const youW = p.userColor === 'w';
    const myTurn = p.chess.turn() === p.userColor;
    let status;
    if (p.over) status = `<b>${esc(p.over)}</b>`;
    else if (p.thinking) status = 'De computer denkt na…';
    else status = `${p.lastBotSan ? `De computer speelde <b>${esc(p.lastBotSan)}</b>. ` : ''}Jij bent aan zet (${youW ? 'wit' : 'zwart'}): sleep of klik een stuk.`;
    this.say(body, this.coach(`<div class="head">${ICON.bot.replace('<svg', '<svg width="22" height="22" style="color:var(--green)"')} Speel tegen de computer</div><div class="txt">${status}
      ${p.hint ? '<div class="words">Hint: de groene pijl is de beste zet volgens de engine.</div>' : ''}</div>`));

    const settings = h(`<div class="play-settings"><label>Niveau computer <select>${levelOptions(p.level.id, { [p.suggested]: ' (niveau tegenstander)' })}</select></label><div class="you">Jij speelt <span class="colordot ${p.userColor}"></span><b>${youW ? 'wit' : 'zwart'}</b></div></div>`);
    $('select', settings).addEventListener('change', e => {
      p.level = levelById(e.target.value);
      this.playLevelId = p.level.id;
      this.playerBars();
    });
    body.append(settings);

    const acts = h('<div class="coach-actions"></div>');
    const btn = (html, fn, extra = '') => { const b = h(`<button class="btn btn-small ${extra}">${html}</button>`); b.addEventListener('click', fn); acts.append(b); return b; };
    btn(`${ICON.prev} Zet terug`, () => this.undoPlay()).disabled = !p.chess.history().length;
    btn(`${ICON.bulb} Hint`, () => this.playHint()).disabled = !!p.over || p.thinking || !myTurn;
    btn(`${ICON.flip} Wissel kleur`, () => this.switchPlayColor());
    btn(`${ICON.eye} ${p.showEval ? 'Verberg' : 'Toon'} evaluatie`, () => this.togglePlayEval());
    body.append(acts);

    const acts2 = h('<div class="coach-actions"></div>');
    if (p.chess.history().length >= 2) {
      const an = h(`<button class="btn btn-small ${p.over ? 'btn-green' : ''}" ${p.over ? 'style="font-size:14px;padding:8px 12px"' : ''}>${ICON.star} Analyseer deze partij</button>`);
      an.addEventListener('click', () => this.analysePlay());
      acts2.append(an);
    }
    const again = h(`<button class="btn btn-small">${ICON.retry} Opnieuw vanaf het begin</button>`);
    again.addEventListener('click', () => this.restartPlay());
    acts2.append(again);
    if (this.phone || p.over) { // anders is het de grote knop onderin
      const stop = h(`<button class="btn btn-small">${ICON.back} Terug naar de partij</button>`);
      stop.addEventListener('click', () => this.stopPlay());
      acts2.append(stop);
    }
    body.append(acts2);

    const sans = p.chess.history();
    if (sans.length) {
      body.append(h('<div class="section-title">Zetten in deze oefenpartij</div>'));
      const line = h('<div class="explore-line"></div>');
      line.append(...this.lineSpans(p.startFen, sans, null));
      body.append(line);
    }
    body.append(h(`<p class="muted small">Het niveau is een benadering. Tot en met ~1500 speelt de computer zoals mensen op dat niveau: hij leerde het van miljoenen echte partijen, ook de fouten. Daarboven is het Stockfish.${p.hints ? ` Hints gebruikt: ${p.hints}.` : ''}</p>`));
  }
}

export { PIECE_NAME };

export function cleanupReview() {
  activeView?.destroy();
  activeView = null;
}
