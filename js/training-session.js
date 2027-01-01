// Eén oefening op het bord: een basiseindspel, een gewonnen stelling uit je eigen partij, of een puzzel uit je eigen partijen.
// Los te gebruiken (één onderdeel achter elkaar) of in de training van vandaag, die onderdelen afwisselt (js/mix.js, `mix`).
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { $, h, esc as escRaw, figHtml as esc, pieceIcons } from './util.js';
import { ICON, clsIcon } from './icons.js';
import { startPosition, randomMateIn1, promotedSafely, kingMoves, realBlunder } from '../lib/training.js';
import { judgeMove } from '../lib/judge.js';
import { walkSteps, lineResult, moveSentence, whyNotMate, escapeMove, whyWrong, quietLine, solvedText, toMove } from '../lib/walk.js';
import { PIECE_NAME, fenKey } from '../lib/game.js';
import { BoardSession } from './board-session.js';
import { uciMove, arrow } from './board-ui.js';
import { playSound, playMove } from './sound.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const COLOR_NL = { w: 'wit', b: 'zwart' };
const fmtDay = iso => (iso ? new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// ---------- voortgang ----------
export function progress() {
  const p = store.setting('training');
  return p && typeof p === 'object' ? JSON.parse(JSON.stringify(p)) : {};
}
function saveProgress(p) { store.setSetting('training', p); }
function modProgress(p, id) {
  p.modules ||= {};
  return (p.modules[id] ||= { solves: [], tries: 0 });
}
function recordSolve(id, puzzleId = null, extra = {}) {
  const p = progress();
  const m = modProgress(p, id);
  m.solves.push(Date.now());
  if (m.solves.length > 200) m.solves = m.solves.slice(-200);
  for (const [k, v] of Object.entries(extra)) m[k] = (m[k] || 0) + v;
  if (puzzleId) (p.solved ||= {})[puzzleId] = Date.now();
  saveProgress(p);
}
function recordStat(id, key, n = 1) {
  const p = progress();
  const m = modProgress(p, id);
  m[key] = (m[key] || 0) + n;
  saveProgress(p);
}

const afterMove = (fen, uci) => { const c = new Chess(fen); c.move(toMove(uci)); return c; };

export class Session extends BoardSession {
  constructor(root, mod, list, mix = null) {
    super(root, { title: '', icon: '', mix });
    this.use(mod, list);
  }
  // Ander onderdeel, zelfde bord
  use(mod, list) {
    this.mod = mod;
    this.list = list;
    this.setTitle(mod.title, /^[+♔♕♖♗♘♙♟♜]+$/.test(mod.icon) ? `<span class="head-fig">${pieceIcons(mod.icon)}</span>` : ICON.target);
    this.next();
  }
  // Verder: hier de volgende van dit onderdeel, in de training van vandaag kiest die
  go() {
    if (!this.mix) return this.next();
    this.token++;
    this.live.cancel();
    this.mix.next();
  }

  // Volgende oefening kiezen
  next() {
    this.token++;
    this.live.cancel();
    this.walk = null;
    this.readAll = false;
    const m = this.mod;
    if (m.kind === 'endgame') return this.startGame(startPosition(m), null);
    if (m.kind === 'drill') {
      const d = randomMateIn1();
      return this.startPuzzle({ id: null, drill: true, fen: d.fen, n: 1, solution: [d.solutions[0]], solutions: d.solutions, set: d.set, mine: true });
    }
    const solved = progress().solved || {};
    const skipped = this.skipped ||= new Set();
    // Blundercheck: alleen stellingen waarin je zet je echt snel iets kostte (pas nakijken als hij aan de beurt is, dat scheelt rekenen)
    const fair = x => m.id !== 'safe' || realBlunder(x);
    let p = this.list.find(x => !solved[x.id] && !skipped.has(x.id) && fair(x));
    const at = Math.floor(Math.random() * this.list.length);
    if (!p && this.list.length) { skipped.clear(); p = this.list.find(x => !solved[x.id] && fair(x)) || [...this.list.slice(at), ...this.list.slice(0, at)].find(fair); }
    if (!p) return this.renderEmpty();
    if (m.kind === 'convert') return this.startGame(p.fen, p);
    return this.startPuzzle(p);
  }

  skip() {
    const cur = this.pz?.p || this.g?.puzzle;
    if (cur?.id) (this.skipped ||= new Set()).add(cur.id);
    this.go();
  }

  // "Mat zien" en de mat-in-1-basispuzzels: controleren op mat (niet op engine-score)
  isMate() { return this.mod.id === 'mate' || !!this.pz?.p.drill; }

  renderEmpty() {
    this.g = null;
    this.pz = null;
    this.cg.set({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', movable: { color: undefined } });
    this.standing.reset();
    $('#pbody', this.root).innerHTML = '';
    this.cloud({ head: 'Nog geen oefeningen', html: 'Voor dit onderdeel zoekt de app stellingen in je eigen geanalyseerde partijen, maar die zijn er nog niet. Analyseer eerst een paar partijen (op de pagina <a href="#/">Partijen</a>), dan verschijnen ze hier vanzelf.' });
    this.strip('8/8/8/8/8/8/8/8 w - - 0 1', []);
    this.bar({});
  }

  render() { if (this.g) this.updateGame(); else if (this.pz) this.updatePuzzle(); }

  players() {
    const mine = this.pz?.p.mine !== false;
    const color = this.g?.userColor || this.pz?.color || 'w';
    return {
      color,
      you: mine ? 'Jij' : `Jij (als ${this.pz.p.opponent || COLOR_NL[color]})`,
      other: this.g ? 'Computer' : mine ? (this.pz?.p.opponent || 'Tegenstander') : 'Jij (andere kant)',
    };
  }

  onUserMove(orig, dest) {
    if (this.g) return this.gameMove(orig, dest);
    if (this.pz) return this.puzzleMove(orig, dest);
  }

  // ================= eindspel / gewonnen stelling afmaken: spelen tegen de computer =================
  startGame(fen, puzzle) {
    const chess = new Chess(fen);
    const userColor = chess.turn();
    this.pz = null;
    this.g = { chess, startFen: fen, puzzle, userColor, thinking: false, over: null, hint: null, mateStart: null, mateLeft: null, adv: null, msg: null, notes: [], lost: false };
    this.setOrientation(userColor);
    this.updateGame();
    this.estimate();
  }

  // Hoeveel zetten tot mat bij perfect spel (doel om naar te streven)
  async estimate() {
    const g = this.g;
    const my = this.token;
    try {
      const eng = await this.def();
      const r = await eng.analyse(g.startFen, { depth: 20, multipv: 1, movetime: 900 });
      if (my !== this.token || this.g !== g) return;
      this.standing.learn(g.startFen, r);
      const l = r.lines[0];
      if (l?.mate !== undefined) {
        const k = g.userColor === 'w' ? l.mate : -l.mate;
        if (k > 0) { g.mateStart = k; g.mateLeft = k; }
      }
      this.updateGame();
    } catch { /* geen schatting, geen probleem */ }
  }

  userMoveCount() {
    const g = this.g;
    return Math.ceil(g.chess.history().length / 2);
  }

  gameMove(orig, dest) {
    const g = this.g;
    if (g.over || g.thinking || g.chess.turn() !== g.userColor) return this.updateGame();
    const piece = g.chess.get(orig);
    const promo = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : undefined;
    let mv;
    try { mv = g.chess.move({ from: orig, to: dest, promotion: promo }); } catch { return this.updateGame(); }
    playMove(mv.san);
    g.hint = null;
    g.msg = null;
    // Pion naar de overkant: gelukt zodra de nieuwe dame veilig staat
    if (this.mod.goal === 'promote' && mv.promotion) {
      if (promotedSafely(g.chess.fen(), mv.to) && !g.chess.isStalemate()) {
        return this.endgameDone(n => `Je pion is een dame geworden, in ${n}! Goed gedaan. Met je dame geef je nu makkelijk mat (oefen dat bij "Mat met dame").`);
      }
      g.msg = { ok: false, text: 'Let op: je nieuwe dame staat niet gedekt en kan geslagen worden.' };
    }
    // Dame tegen pion: klaar zodra de pion geslagen is
    if (this.mod.goal === 'catch' && mv.captured) return this.endgameDone(n => `Je hebt de pion gepakt, in ${n}! Met alleen een koning kan de ander niets meer. Mat geven oefen je bij "Mat met dame".`);
    if (this.checkGameOver()) return;
    this.updateGame();
    this.defend();
  }

  // Doel van een eindspeloefening gehaald. text krijgt "3 zetten"
  endgameDone(text) {
    const moves = this.userMoveCount();
    this.g.over = { ok: true, text: text(`${moves} ${moves === 1 ? 'zet' : 'zetten'}`) };
    recordSolve(this.mod.id);
    this.mix?.done(!this.g.helped);
    const p = progress();
    const mp = modProgress(p, this.mod.id);
    if (!mp.best || moves < mp.best) { mp.best = moves; saveProgress(p); }
    setTimeout(() => playSound('good'), 450);
    this.updateGame();
  }

  checkGameOver() {
    const g = this.g;
    const c = g.chess;
    const moves = this.userMoveCount();
    if (this.mod.goal === 'draw' && c.isDraw()) {
      this.endgameDone(n => (c.isStalemate() ? `Pat, dus remise! Je hield het vol in ${n}.` : `Remise! Je hield het vol in ${n}.`));
      return true;
    }
    if (c.isCheckmate()) {
      if (c.turn() !== g.userColor) {
        const perfect = g.mateStart ? ` Perfect spel was mat in ${g.mateStart}.` : '';
        g.over = { ok: true, text: `Schaakmat in ${moves} ${moves === 1 ? 'zet' : 'zetten'}! Goed gedaan.${perfect}` };
        recordSolve(this.mod.id, g.puzzle?.id || null);
        this.mix?.done(!g.helped);
        if (this.mod.kind === 'endgame') {
          const p = progress();
          const mp = modProgress(p, this.mod.id);
          if (!mp.best || moves < mp.best) { mp.best = moves; saveProgress(p); }
        }
        setTimeout(() => playSound('good'), 450);
      } else {
        g.over = { ok: false, text: 'Schaakmat: de computer wint. Neem een paar zetten terug en probeer het opnieuw.' };
        playSound('wrong');
      }
    } else if (c.isStalemate()) {
      const k = c.turn() === 'w' ? 'witte' : 'zwarte';
      g.over = { ok: false, stalemate: true, text: `Pat! De ${k} koning staat niet schaak, maar kan nergens heen. Dat is remise: je gewonnen stelling is weg. Neem je zet terug en kies een zet waarna de koning nog minstens één veld heeft (of geef schaak).` };
      recordStat(this.mod.id, 'stalemates');
      playSound('wrong');
    } else if (c.isInsufficientMaterial()) {
      g.over = { ok: false, text: ['promote', 'catch'].includes(this.mod.goal)
        ? 'Je pion (of nieuwe dame) is geslagen, dus het is remise. Tip: houd je koning dicht bij de pion, vóór de pion. Neem een paar zetten terug.'
        : 'Remise: er is niet genoeg materiaal meer om mat te geven. Was je stuk niet gedekt? Neem een paar zetten terug.' };
      playSound('wrong');
    } else if (c.isThreefoldRepetition()) {
      g.over = { ok: false, text: 'Remise door herhaling van zetten (drie keer dezelfde stelling). Probeer steeds vooruitgang te boeken.' };
      playSound('wrong');
    } else if (c.isDraw()) {
      g.over = { ok: false, text: 'Remise: 50 zetten lang niet geslagen en geen pionzet. Probeer het sneller.' };
      playSound('wrong');
    }
    if (g.over) { this.updateGame(); return true; }
    return false;
  }

  async defend() {
    const g = this.g;
    const my = ++this.token;
    g.thinking = true;
    this.updateGame();
    const t0 = performance.now();
    const fen = g.chess.fen();
    let uci = null;
    let promoted = null;
    try {
      const eng = await this.def();
      // de computer verdedigt zo goed mogelijk (op lage diepte, want het moet snel)
      const r = await eng.analyse(fen, { depth: 14, multipv: 1, movetime: this.mod.kind === 'endgame' ? 350 : 500 });
      uci = r.bestmove || r.lines[0]?.uci;
      this.standing.learn(fen, r);
      const l = r.lines[0];
      if (l) {
        const userPov = g.userColor === 'w' ? 1 : -1;
        if (l.mate !== undefined) { const k = l.mate * userPov; g.mateLeft = k > 0 ? k : null; g.adv = k > 0 ? 9999 : -9999; }
        else { g.mateLeft = null; g.adv = l.cp * userPov; }
        this.noteTurn(g);
      }
    } catch (e) { console.warn('Computerzet mislukt', e); }
    const wait = 300 + Math.random() * 300 - (performance.now() - t0);
    if (wait > 0) await sleep(wait);
    if (my !== this.token || this.g !== g) return;
    g.thinking = false;
    if (uci) {
      try { const mv = g.chess.move(uciMove(uci)); playMove(mv.san); if (mv.promotion) promoted = mv.to; } catch { /* zou niet mogen */ }
    }
    if (this.goalMissed(promoted)) { playSound('wrong'); return this.updateGame(); }
    if ((this.mod.kind === 'convert' || this.mod.id === 'up') && g.adv !== null && g.adv < 150) {
      g.msg = { ok: false, text: 'Let op: je grote voordeel is weg. Kijk of je net iets liet hangen. Je kunt een zet terugnemen.' };
    }
    if (g.over || this.checkGameOver()) return;
    this.updateGame();
  }

  // Onthoudt bij welke zet van jou het misging, voor het naspelen
  noteTurn(g) {
    const gone = this.mod.goal === 'draw' ? g.adv < -300 : this.mod.goal === 'catch' ? g.adv < 100 : g.adv < 150;
    if (gone && !g.lost) g.notes[g.chess.history().length - 1] = this.mod.goal === 'draw' ? 'Hier ging het mis: vóór deze zet was het nog remise.' : 'Hier ging het mis: vóór deze zet stond je nog gewonnen.';
    g.lost = gone;
  }

  // Is het doel na de zet van de computer niet meer te halen, of juist lang genoeg volgehouden?
  goalMissed(promoted) {
    const g = this.g;
    const { goal, hold } = this.mod;
    if (g.chess.isGameOver()) return false;
    const safe = promoted && promotedSafely(g.chess.fen(), promoted);
    if (goal === 'catch' && safe) g.over = { ok: false, text: 'De pion is een dame geworden en je kunt haar niet slaan. Neem een zet terug: geef schaak, of ga op het veld voor de pion staan.' };
    if (goal === 'draw') {
      if (safe || g.adv < -300) g.over = { ok: false, text: `${safe ? 'De pion is een dame geworden' : 'Nu is de pion niet meer te stoppen'}. Neem een zet terug en kijk nog eens naar de tips.` };
      else if (this.userMoveCount() >= hold && g.adv > -200) { this.endgameDone(n => `Remise gehouden! Na ${n} komt de computer er nog steeds niet door.`); return false; }
    }
    return !!g.over && !g.over.ok;
  }

  undoGame() {
    const g = this.g;
    if (!g.chess.history().length) return;
    if (g.over) g.helped = true; // na pat of mat opnieuw proberen is niet meer in een keer
    this.mix?.tried();
    this.token++;
    g.thinking = false;
    g.chess.undo();
    while (g.chess.history().length && g.chess.turn() !== g.userColor) g.chess.undo();
    g.over = null;
    g.hint = null;
    g.msg = null;
    this.walk = null;
    g.notes.length = Math.min(g.notes.length, g.chess.history().length);
    g.lost = g.notes.some(Boolean);
    playSound('move');
    this.updateGame();
  }

  restartGame() {
    const g = this.g;
    this.token++;
    g.chess = new Chess(g.startFen);
    g.over = null; g.hint = null; g.msg = null; g.thinking = false;
    g.mateLeft = g.mateStart;
    g.notes = []; g.lost = false;
    this.walk = null;
    this.updateGame();
    this.showBoard();
  }

  async hintGame() {
    const g = this.g;
    if (g.over || g.thinking || g.chess.turn() !== g.userColor) return;
    const fen = g.chess.fen();
    const res = await this.live.analyse(fen, { depth: 16, multipv: 1, movetime: 1200 });
    if (this.g !== g || g.chess.fen() !== fen || !res?.lines?.length) return;
    g.hint = res.lines[0].uci;
    g.helped = true;
    this.updateGame();
  }

  // Eindspel tegen een kale koning: dan gaat het om de velden die hij nog heeft
  get bareKing() { return ['q', 'r', 'rr', 'bb'].includes(this.mod.piece); }
  gameTab() {
    const g = this.g;
    return { label: 'Jouw partij', fen: g.startFen, ucis: g.chess.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || '')), color: g.userColor, box: this.bareKing, notes: g.notes };
  }
  // Hoe hoort het? De engine speelt beide kanten vanaf deze stelling.
  demoTab(fen, label = 'Zo hoort het') {
    return { label, fen, color: this.g.userColor, box: this.bareKing, ucis: [], intro: 'De computer speelt hier voor beide kanten de beste zetten.', load: t => this.demo(t) };
  }
  async demo(t) {
    const { goal } = this.mod;
    const c = new Chess(t.fen);
    const max = goal === 'draw' ? this.mod.hold * 2 : this.bareKing ? 90 : 40;
    const done = mv => {
      if (goal === 'promote' && mv.color === t.color && mv.promotion && promotedSafely(c.fen(), mv.to)) t.end = 'Doel gehaald: je nieuwe dame staat veilig.';
      if (goal === 'catch' && mv.color === t.color && mv.captured) t.end = 'Doel gehaald: de pion is weg.';
      return !!t.end || c.isGameOver();
    };
    const seen = new Set([fenKey(t.fen)]);
    while (t.ucis.length < max && this.walk?.tabs.includes(t)) {
      const res = await this.live.analyse(c.fen(), { depth: 40, multipv: this.bareKing ? 1 : 3, movetime: this.bareKing ? 900 : t.ucis.length ? 450 : 1200 });
      if (!res?.lines?.length) return;
      // niet in kringetjes: liever een zet naar een stelling die er nog niet was, zolang die ook goed is
      const score = x => (x.mate !== undefined ? Math.sign(x.mate) * 9000 : x.cp) * (t.color === 'w' ? 1 : -1);
      const l = res.lines.find(x => {
        const n = new Chess(c.fen());
        try { n.move(toMove(x.uci)); } catch { return false; }
        return score(x) >= score(res.lines[0]) - 300 && !seen.has(fenKey(n.fen()));
      }) || res.lines[0];
      const mating = l.mate !== undefined && l.pv.length >= Math.abs(l.mate) * 2 - 1;
      let stop = false;
      for (const u of l.pv.slice(0, mating ? 99 : 2)) {
        let mv;
        try { mv = c.move(toMove(u)); } catch { break; }
        t.ucis.push(u);
        seen.add(fenKey(c.fen()));
        if (done(mv) || t.ucis.length >= max) { stop = true; break; }
      }
      if (stop || !l.pv.length) break;
      this.walkGrow(t);
    }
    if (goal === 'draw' && c.turn()) t.end = c.isDraw() ? 'Remise: doel gehaald.' : 'De pion komt er niet door: zo houd je remise.';
    else if (!t.end && !c.isGameOver() && t.ucis.length >= max) t.end = 'Op deze manier speel je door tot mat.';
  }
  showDemo() {
    const g = this.g;
    this.openWalk({
      tabs: [this.demoTab(g.chess.fen(), 'Zo ga je verder'), this.gameTab()],
      main: ['Zelf spelen', () => { this.live.cancel(); this.closeWalk(); }, { green: true }],
    });
  }
  // Na afloop: je eigen partij en het voorbeeld naspelen
  reviewGame(pos = null) {
    const g = this.g;
    const own = this.gameTab();
    const restart = [ICON.retry, 'Opnieuw', () => this.restartGame()];
    if (!g.over) return this.openWalk({ tabs: [own], pos, main: ['Verder spelen', () => this.closeWalk(), { green: true }] });
    this.openWalk({
      tabs: [own, this.demoTab(g.startFen)], pos: pos ?? own.ucis.length,
      note: pos === null ? { head: g.over.ok ? 'Gelukt!' : 'Nog niet gelukt', mood: g.over.ok ? 'ok' : 'no', html: `${esc(g.over.text)}${g.notes.some(Boolean) ? ' Blader terug om te zien waar het misging.' : ''}` } : null,
      small: g.over.ok ? [restart] : [restart, [ICON.next, 'Andere', () => this.skip()]],
      main: g.over.ok ? ['Volgende', () => this.go(), { green: true }] : ['Zet terug', () => this.undoGame(), { green: true }],
    });
  }

  updateGame() {
    const g = this.g;
    const c = g.chess;
    const hist = c.history({ verbose: true });
    const last = hist[hist.length - 1];
    if (g.over && !this.walk) { this.gameBody(hist); return this.reviewGame(); }
    if (this.walk) return this.renderWalk();
    const myTurn = !g.over && !g.thinking && c.turn() === g.userColor;
    const shapes = [];
    if (g.hint) shapes.push(arrow(g.hint, 'best'));
    // pat-waarschuwing: de andere koning heeft bijna geen velden meer
    const other = g.userColor === 'w' ? 'b' : 'w';
    let kSquares = null;
    if (myTurn && this.mod.kind === 'endgame' && this.mod.goal !== 'draw') {
      kSquares = kingMoves(c.fen(), other);
      if (kSquares.length <= 2) for (const sq of kSquares) shapes.push({ orig: sq, brush: 'warn' });
    }
    this.syncBoard({ fen: c.fen(), lastMove: last ? [last.from, last.to] : undefined, movableColor: myTurn ? (g.userColor === 'w' ? 'white' : 'black') : undefined, shapes });

    const m = this.mod;
    const zetten = k => `${k} ${k === 1 ? 'zet' : 'zetten'}`;
    let goal = '';
    if (m.goal === 'promote') goal = `breng je pion naar rij ${g.userColor === 'w' ? 8 : 1} zonder dat hij geslagen wordt.`;
    else if (m.goal === 'draw') goal = `houd het ${m.hold} zetten vol, dan is het remise${hist.length ? ` (nog ${Math.max(1, m.hold - this.userMoveCount())})` : ''}.`;
    else if (m.goal === 'catch') goal = 'sla de pion zonder je dame te verliezen.';
    else if (g.mateStart) {
      goal = hist.length && g.mateLeft ? `geef mat. Met de beste zetten kan dat vanaf hier in ${zetten(g.mateLeft)}.` : `geef mat. Met de beste zetten kan dat in ${zetten(g.mateStart)}.`;
    } else goal = 'geef mat, zonder iets weg te geven of pat te zetten.';
    const parts = [];
    let mood = null;
    let head = `Jij bent aan zet (${COLOR_NL[g.userColor]})`;
    if (g.thinking) head = 'De computer denkt na…';
    if (g.msg) { parts.push(`<b>${esc(g.msg.text)}</b>`); mood = 'no'; }
    if (g.hint) {
      const s = walkSteps(c.fen(), [g.hint], g.userColor, { box: this.bareKing })[0];
      head = `Hint: ${esc(s.san)}`;
      parts.push(esc(s.text));
    }
    if (kSquares && kSquares.length <= 2) {
      parts.push(`<b>Pas op voor pat:</b> de ${COLOR_NL[other]}e koning kan ${kSquares.length ? `alleen nog naar ${kSquares.join(' en ')} (rood)` : 'nergens meer heen'}. Laat hem een veld over, of geef schaak.`);
    }
    if (!hist.length && !g.hint) {
      parts.push(m.kind === 'endgame'
        ? esc(m.intro || `Geef mat met je ${PIECE_NAME[m.piece]} en koning. De computer verdedigt zo goed mogelijk.`)
        : `${g.puzzle?.notWon ? 'Deze stelling uit je eigen partij won je toen niet. ' : 'Deze stelling komt uit je eigen partij. '}Je staat gewonnen: maak het nu af.`);
    } else if (!g.thinking && !g.hint && last && last.color !== g.userColor) parts.push(esc(moveSentence(last, false).replace(/^Je tegenstander/, 'De computer')));
    parts.push(`<b>Doel:</b> ${goal}`);
    this.cloud({ head, mood, html: parts.join(' ') });
    this.strip(g.startFen, hist.map(x => x.san), i => { if (!g.thinking) this.reviewGame(i + 1); }, hist.length - 1);
    this.bar({
      small: [
        [ICON.bulb, 'Hint', () => this.hintGame(), { off: !myTurn, on: !!g.hint }],
        [ICON.eye, 'Voorbeeld', () => this.showDemo(), { off: !myTurn }],
        ...(this.mix ? [[ICON.last, 'Overslaan', () => this.skip()]] : []),
      ],
      main: [`${ICON.prev} Zet terug`, () => this.undoGame(), { off: !hist.length }],
    });
    this.gameBody(hist);
  }

  // Onder het bord (telefoon) of in het paneel: wat je minder vaak nodig hebt
  gameBody(hist) {
    const g = this.g;
    const m = this.mod;
    const body = $('#pbody', this.root);
    body.innerHTML = '';
    body.append(this.actions([
      [`${ICON.retry} Opnieuw beginnen`, () => this.restartGame(), { off: !hist.length }],
      [`${ICON.next} Andere stelling`, () => this.skip()],
    ]));
    if (g.puzzle) body.append(this.sourceLine(g.puzzle));
    if (m.tips) body.append(h(`<div class="tips"><div class="section-title">Zo doe je het</div><ol>${m.tips.map(t => `<li>${t}</li>`).join('')}</ol></div>`));
  }

  sourceLine(p) {
    const parts = [];
    if (p.opponent) parts.push(`tegen ${escRaw(p.opponent)}`);
    if (p.date) parts.push(fmtDay(p.date));
    return h(`<p class="muted small">Uit je partij ${parts.join(', ')}. <a href="#/game/${encodeURIComponent(p.gameId)}?ply=${p.idx}">Bekijk in de partij</a></p>`);
  }

  // ================= puzzels: mat zien, gratis stukken, blundercheck =================
  startPuzzle(p) {
    this.g = null;
    this.walk = null;
    const color = p.fen.split(' ')[1];
    this.pz = { p, color, chess: new Chess(p.fen), stage: 0, tries: 0, msg: null, solved: false, showSolution: false, hintSq: null, busy: false, opponentReply: null };
    this.setOrientation(color);
    if (p.lines) this.standing.learn(p.fen, { depth: 14, lines: p.lines }); // al uitgerekend bij de analyse
    this.updatePuzzle();
  }

  resetPuzzlePosition() {
    const z = this.pz;
    z.chess = new Chess(z.p.fen);
    z.stage = 0;
    z.opponentReply = null;
  }

  async puzzleMove(orig, dest) {
    const z = this.pz;
    if (z.solved || z.busy || z.chess.turn() !== z.color) return this.updatePuzzle();
    const piece = z.chess.get(orig);
    const promo = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : undefined;
    const fenBefore = z.chess.fen();
    let mv;
    try { mv = z.chess.move({ from: orig, to: dest, promotion: promo }); } catch { return this.updatePuzzle(); }
    playMove(mv.san);
    const uci = mv.from + mv.to + (mv.promotion || '');
    z.hintSq = null;
    z.wrong = null;
    if (this.isMate()) return this.checkMate(z, uci, mv);
    return this.checkBest(z, fenBefore, uci);
  }

  async checkMate(z, uci, mv) {
    const p = z.p;
    const line = () => z.chess.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
    if (z.chess.isCheckmate()) return this.puzzleSolved(z, { label: 'Oplossing', fen: p.fen, ucis: line(), color: z.color });
    const movesLeft = p.n - z.stage - 1; // zetten die je hierna nog hebt
    if (movesLeft <= 0) {
      const out = escapeMove(z.chess, mv);
      return this.puzzleWrong(z, whyNotMate(z.chess, mv), out ? [...line(), out] : null);
    }
    // mat in 2: is er na deze zet nog steeds een gedwongen mat?
    z.busy = true;
    z.msg = { ok: null, text: 'Even kijken…' };
    this.updatePuzzle();
    let ok = uci === p.solution[0];
    let reply = ok ? p.solution[1] : null;
    let pv = [];
    if (!ok || !reply) {
      const my = this.token;
      try {
        const eng = await this.def();
        const r = await eng.analyse(z.chess.fen(), { depth: 12, multipv: 1, movetime: 800 });
        if (my !== this.token || this.pz !== z) return;
        const l = r.lines[0];
        const k = l?.mate !== undefined ? (z.color === 'w' ? l.mate : -l.mate) : null;
        ok = k !== null && k > 0 && k <= movesLeft;
        reply = r.bestmove || l?.uci;
        pv = l?.pv || [];
      } catch { ok = false; }
    }
    z.busy = false;
    if (!ok) {
      const answer = reply && walkSteps(z.chess.fen(), [reply], z.color)[0];
      const why = z.chess.isStalemate() ? whyNotMate(z.chess, mv)
        : `Na ${mv.san} ontsnapt je tegenstander${answer ? ` met ${answer.san}` : ''}, en dan is er geen mat in ${movesLeft} meer. Zoek een zet waarna de koning bijna geen velden over heeft.`;
      return this.puzzleWrong(z, why, answer ? [...line(), ...(pv.length ? pv.slice(0, 3) : [reply])] : null);
    }
    const my = this.token;
    await sleep(350);
    if (this.pz !== z || my !== this.token) return;
    let r = null;
    try { r = z.chess.move(toMove(reply)); playMove(r.san); } catch { /* geen antwoord mogelijk */ }
    z.stage++;
    z.msg = { ok: true, text: `Goed, ${mv.san} klopt! ${r ? moveSentence(r, false) : ''} Geef nu mat.` };
    this.updatePuzzle();
  }

  async checkBest(z, fen, uci) {
    const p = z.p;
    z.busy = true;
    z.msg = { ok: null, text: 'Even kijken…' };
    this.updatePuzzle();
    const my = this.token;
    // de stelling na een zet doorrekenen; geeft een regel zoals in de opgeslagen lijst
    const calc = async (move, pos) => {
      if (pos.isCheckmate()) return { uci: move, pv: [move], mate: z.color === 'w' ? 1 : -1 };
      const l = (await this.live.analyse(pos.fen(), { depth: 14, multipv: 1, movetime: 1500 }))?.lines?.[0];
      return l ? { uci: move, pv: [move, ...l.pv], cp: l.cp, mate: l.mate } : null;
    };
    const stale = () => my !== this.token || this.pz !== z;
    const judge = (a, b) => judgeMove({ fen, best: a, line: b, color: z.color, rating: p.rating, goal: this.mod.id === 'free' ? 'win' : 'keep' });
    const known = p.lines.find(l => l.uci === uci);
    let best = p.lines[0];
    let line = known || await calc(uci, z.chess);
    if (stale()) return;
    line ||= { uci, pv: [uci], cp: 0 };
    const again = !!p.playedUci && uci === p.playedUci;
    let v = judge(best, line);
    if (!v.ok && !again && v.why !== 'mate' && v.drop < 0.25) {
      // twijfelgeval: de bewaarde lijst kan minder diep gerekend zijn, dus reken beide zetten nog even na voor je hem afkeurt
      const deep = z.deep ||= await calc(best.uci, afterMove(fen, best.uci));
      const own = known ? await calc(uci, z.chess) : line;
      if (stale()) return;
      if (deep && own) { best = deep; line = own; v = judge(best, line); }
    }
    z.busy = false;
    const ucis = quietLine(fen, line.pv?.length ? line.pv : [uci]);
    if (v.ok && !again) return this.puzzleSolved(z, { label: v.best ? 'Beste zet' : 'Jouw zet', fen, ucis, color: z.color, engine: true, best: v.best, bestNet: v.bestNet, at: v.at });
    const mate = line.mate !== undefined ? (z.color === 'w' ? line.mate : -line.mate) : 0;
    const why = whyWrong(fen, ucis, z.color, { mate, goal: lineResult(fen, quietLine(fen, best.pv), z.color, { engine: true }), at: v.at, eval: v.why === 'eval' });
    return this.puzzleWrong(z, `${again ? 'Deze zet speelde je ook in de partij. ' : ''}${why}`, ucis, v.near && !again);
  }

  // De reeksen die je bij deze oefening kunt naspelen; own = jouw eigen (goede) zet
  puzzleTabs(z, own = null) {
    const p = z.p;
    const pv = this.isMate() ? p.solution : quietLine(p.fen, p.lines[0].pv?.length ? p.lines[0].pv : [p.lines[0].uci]);
    const prev = p.prev ? [p.prev.from, p.prev.to] : undefined;
    const base = { fen: p.fen, color: z.color, last: prev };
    const best = { ...base, label: this.isMate() ? 'Oplossing' : 'Beste zet', ucis: pv, intro: this.isMate() ? `Zo geef je mat in ${p.n}.` : '', end: this.isMate() ? '' : lineResult(p.fen, pv, z.color, { engine: true }).text };
    const replaces = own && (this.isMate() || own.best);
    const played = p.played && p.played[0] !== pv[0] && p.played[0] !== own?.ucis[0]
      ? { ...base, label: 'In de partij', ucis: quietLine(p.fen, p.played), intro: 'Zo ging het in de partij.', end: lineResult(p.fen, quietLine(p.fen, p.played), z.color, { engine: true }).text } : null;
    return [own && { ...own, last: prev }, replaces ? null : best, played, this.leadTab(z)].filter(Boolean);
  }
  leadTab(z) {
    const { lead } = z.p;
    return lead?.ucis.length ? { label: 'Verloop', fen: lead.fen, ucis: lead.ucis, color: z.color, start: 0, intro: 'Zo ontstond de stelling in de partij.', end: 'Hier begint de oefening.' } : null;
  }

  puzzleSolved(z, own) {
    z.solved = true;
    this.mix?.done(!z.tries && !z.peeked && !z.helped);
    recordSolve(this.mod.id, z.p.id, z.tries ? { retried: 1 } : {});
    setTimeout(() => playSound('good'), 300);
    this.updatePuzzle();
    const result = lineResult(own.fen, own.ucis, z.color, { engine: own.engine });
    // soms was er al iets kwijt: dan is de beste zet die met de minste schade
    const lower = t => t.charAt(0).toLowerCase() + t.slice(1);
    if (own.engine && result.net < 0 && result.net >= -2 && !result.won.length && String(result.lost) === 'p') result.text = 'Het kost je hooguit een pion.';
    else if (own.engine && result.net < 0 && result.text) result.text = own.bestNet >= 0 ? `${own.at > 4 ? 'Later kost het je wel iets' : 'Het kost je wel iets'}: ${lower(result.text)}` : `Helemaal zonder schade kan het hier niet meer. ${result.text}`;
    if (own.engine) own.end = result.text;
    let html = solvedText(walkSteps(own.fen, own.ucis, z.color), result);
    if (own.engine && !own.best) html += '\nEr was nog een iets betere zet: kijk bij Beste zet.';
    this.openWalk({
      tabs: this.puzzleTabs(z, own), pos: z.chess.history().length,
      note: { head: z.tries || z.near || z.peeked ? 'Goed!' : 'Goed, in één keer!', mood: 'ok', html: esc(html).replaceAll('\n', '<br>') },
      small: [[ICON.retry, 'Opnieuw', () => this.startPuzzle(z.p)]],
      main: ['Volgende', () => this.go(), { green: true }],
    });
  }

  // line = de zetten vanaf het begin van de oefening die laten zien waarom het niet werkt
  // near = geen echte fout, maar er is duidelijk iets beters: nog een keer proberen mag, zonder dat het als fout telt
  puzzleWrong(z, text, line = null, near = false) {
    if (near) z.near = true; else z.tries++;
    this.mix?.tried();
    z.msg = { ok: false, near, text: near ? `${text} Er is een betere zet, zoek nog even verder.` : text };
    z.wrong = line;
    z.wrongPos = z.chess.history().length;
    if (!near) { recordStat(this.mod.id, 'tries'); playSound('wrong'); }
    this.updatePuzzle();
    // na een seconde terug naar de beginstelling, zodat je opnieuw kunt proberen
    const my = this.token;
    setTimeout(() => {
      if (this.pz !== z || my !== this.token || z.solved) return;
      this.resetPuzzlePosition();
      this.updatePuzzle();
    }, 1000);
  }
  backToPuzzle() {
    this.resetPuzzlePosition();
    this.pz.msg = null;
    this.closeWalk();
  }

  showSolution() {
    const z = this.pz;
    z.peeked = true;
    this.mix?.tried();
    this.openWalk({
      tabs: this.puzzleTabs(z),
      small: [[ICON.retry, 'Zelf doen', () => this.backToPuzzle()]],
      main: ['Volgende', () => this.skip()],
    });
  }
  showWrong() {
    const z = this.pz;
    this.openWalk({
      tabs: [{ label: 'Jouw zet', fen: z.p.fen, ucis: z.wrong, color: z.color, end: this.isMate() ? 'Zo is het nog geen mat.' : lineResult(z.p.fen, z.wrong, z.color, { engine: true }).text }],
      pos: z.wrongPos, main: ['Probeer opnieuw', () => this.backToPuzzle(), { green: true }],
    });
  }
  showLead() {
    const tab = this.leadTab(this.pz);
    this.openWalk({ tabs: [tab], pos: 0, main: ['Naar de oefening', () => this.closeWalk()] });
  }

  hintPuzzle() {
    const z = this.pz;
    const uci = this.isMate() ? z.p.solution[0] : z.p.lines[0].uci;
    const say = sq => {
      z.hintSq = sq;
      z.helped = true;
      z.msg = { ok: null, text: `Hint: de goede zet doe je met je ${PIECE_NAME[z.chess.get(sq)?.type] || 'stuk'} op ${sq} (blauw).` };
      z.wrong = null;
      this.updatePuzzle();
    };
    if (z.stage > 0 && this.isMate()) {
      // na een eigen variant: laat de engine-zet zien vanaf de huidige stelling
      const fen = z.chess.fen();
      this.live.analyse(fen, { depth: 12, multipv: 1, movetime: 800 }).then(res => {
        if (this.pz === z && z.chess.fen() === fen && res?.lines?.length) say(res.lines[0].uci.slice(0, 2));
      });
      return;
    }
    say(uci.slice(0, 2));
  }

  // Wat is de opdracht? { head, html }
  task() {
    const z = this.pz;
    const p = z.p;
    const side = COLOR_NL[z.color];
    if (p.drill) {
      const tip = p.set === 'r' ? 'Geef schaak langs de rand met je toren. Je koning houdt de rij ervoor dicht.'
        : p.set === 'q' ? 'Zet je dame vlak naast de koning, op een veld dat je eigen koning dekt. Of geef schaak langs de rand.'
          : 'Met het ene stuk geef je schaak, met het andere houd je de vluchtvelden dicht.';
      return { head: 'Geef mat in 1 zet', html: `Jij speelt ${side}. ${tip}` };
    }
    if (this.mod.id === 'mate') {
      const how = p.n === 1 ? 'Zoek een schaak waarna de koning nergens heen kan.' : 'Zoek eerst een zet waarna de koning bijna geen velden meer heeft. Daarna geef je mat.';
      const played = p.playedSan?.includes('#') ? ' In de partij vond je het mat.' : p.playedSan ? ` In de partij werd ${esc(p.playedSan)} gespeeld en bleef het mat liggen.` : '';
      return { head: `Geef mat in ${p.n} ${p.n === 1 ? 'zet' : 'zetten'}`, html: `Jij speelt ${side}${p.mine ? '' : `, de kant van ${escRaw(p.opponent || 'je tegenstander')}`}. ${how}${played}` };
    }
    if (this.mod.id === 'free') {
      return { head: 'Wat kun je hier winnen?', html: `Jij speelt ${side}. ${p.prev ? `Je tegenstander speelde net <b>${esc(p.prev.san)}</b>, en dat was een fout. ` : ''}Kijk welke stukken je kunt slaan, en of ze gedekt zijn.${p.tookIt === false && p.playedSan ? ` In de partij speelde je ${esc(p.playedSan)} en miste je deze kans.` : ''}` };
    }
    if (this.mod.id === 'moment') return { head: 'Zoek een betere zet', html: `Jij speelt ${side}. In de partij speelde je hier <b>${esc(p.playedSan)}</b>, en ${p.missed ? 'daarmee liet je een kans liggen' : 'daarna stond je slechter'}. Kijk wat je tegenstander dreigt, en wat je zelf kunt slaan of aanvallen.` };
    const r = p.played ? lineResult(p.fen, quietLine(p.fen, p.played), z.color, { engine: true }) : null;
    const cost = r?.net < 0 && r.text ? ` ${esc(r.text)}` : ' Dat kostte je materiaal.';
    const least = lineResult(p.fen, quietLine(p.fen, p.lines[0].pv), z.color, { engine: true }).net < 0;
    return { head: least ? 'Beperk de schade' : 'Zoek een veilige zet', html: `Jij speelt ${side}. In de partij speelde je hier <b>${esc(p.playedSan)}</b>.${cost} Kijk eerst welke van je stukken worden aangevallen, en zoek een zet waarbij je ${least ? 'zo weinig mogelijk' : 'niets'} verliest.` };
  }

  updatePuzzle() {
    if (this.walk) return this.renderWalk();
    const z = this.pz;
    const p = z.p;
    const m = this.mod;
    const hist = z.chess.history({ verbose: true });
    const last = hist[hist.length - 1];
    const lastMove = last ? [last.from, last.to] : (p.prev ? [p.prev.from, p.prev.to] : undefined);
    const shapes = [];
    if (z.hintSq) shapes.push({ orig: z.hintSq, brush: 'hint' });
    const canMove = !z.solved && !z.busy && z.chess.turn() === z.color;
    this.syncBoard({ fen: z.chess.fen(), lastMove, movableColor: canMove ? (z.color === 'w' ? 'white' : 'black') : undefined, shapes });

    const task = this.task();
    if (z.msg) {
      let extra = null;
      if (z.wrong) {
        extra = h('<div class="bestline"><span class="bl-moves">Zie je niet waarom?</span><button type="button" class="play-line">Bekijk op het bord</button></div>');
        $('button', extra).addEventListener('click', () => this.showWrong());
      }
      this.cloud({ head: z.msg.near ? 'Bijna goed' : z.msg.ok === false ? 'Nog niet goed' : task.head, mood: z.msg.near ? null : z.msg.ok === false ? 'no' : z.msg.ok ? 'ok' : null, icon: z.msg.near ? clsIcon('inaccuracy', 24) : '', html: esc(z.msg.text), extra });
    } else this.cloud(task);
    this.strip(p.fen, hist.map(x => x.san), null, hist.length - 1);
    const lead = p.lead?.ucis.length;
    this.bar({
      small: [
        [ICON.bulb, 'Hint', () => this.hintPuzzle(), { off: z.busy, on: !!z.hintSq }],
        [ICON.eye, 'Oplossing', () => this.showSolution(), { off: z.busy }],
        ...(lead ? [[ICON.undo, 'Verloop', () => this.showLead(), { off: z.busy }]] : []),
      ],
      main: ['Overslaan', () => this.skip()],
    });

    const body = $('#pbody', this.root);
    body.innerHTML = '';
    if (p.drill) {
      const mp = progress().modules?.[m.id] || {};
      body.append(h(`<p class="muted small">${mp.solves?.length || 0}× opgelost. Elke puzzel is nieuw (door de computer gemaakt), dus je kunt eindeloos oefenen.</p>`));
      if (m.tips) body.append(h(`<div class="tips"><div class="section-title">Zo herken je een mat</div><ol>${m.tips.map(t => `<li>${t}</li>`).join('')}</ol></div>`));
      return;
    }
    body.append(this.sourceLine(p));
    if (this.mix) return;
    const solved = Object.keys(progress().solved || {}).filter(k => k.endsWith(':' + m.id)).length;
    body.append(h(`<p class="muted small">${solved} van ${this.list.length} opgelost in dit onderdeel. Opgeloste oefeningen komen niet meer terug, overgeslagen wel (later).</p>`));
  }
}
