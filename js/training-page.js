// Trainingspagina: overzicht met "dit kun je het beste oefenen" + oefensessies op het bord.
// Oefenstof: basiseindspelen (K+D/K+T tegen K) en stellingen uit je eigen geanalyseerde partijen.
import { Chessground } from '../vendor/chessground.js';
import { attachArrows } from './arrows.js';
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { $, $$, h, esc as escRaw, figText } from './util.js';
import { ICON } from './icons.js';
import { MODULES, moduleById, buildPuzzlesAsync, recommend, startPosition, randomMateIn1, promotedSafely, kingMoves } from '../lib/training.js';
import { explainCandidate, candidateClass } from '../lib/explain-move.js';
import { PIECE_NAME } from '../lib/game.js';
import { createEngine, LiveAnalyser } from './engine-web.js';
import { playSound, playMove, soundEnabled } from './sound.js';
import * as aa from './auto-analyse.js';

const esc = s => escRaw(figText(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uciMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const arrow = (u, brush) => ({ orig: u.slice(0, 2), dest: u.slice(2, 4), brush });
const COLOR_NL = { w: 'wit', b: 'zwart' };
const fmtDay = iso => (iso ? new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

let active = null;
let dataCache = null; // { key, analyses, puzzles }

// ---------- voortgang ----------
function progress() {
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

async function loadData(onStatus) {
  onStatus?.('Partijen laden…');
  const analyses = await store.fullAnalyses();
  const key = analyses.map(a => a.id).sort().join(',');
  if (dataCache?.key === key) return dataCache;
  onStatus?.('Oefeningen zoeken in je partijen…');
  const puzzles = await buildPuzzlesAsync(analyses, (k, n) => onStatus?.(`Oefeningen zoeken in je partijen… ${k}/${n}`));
  dataCache = { key, analyses, puzzles };
  return dataCache;
}

export async function renderTraining(root, parts) {
  cleanupTraining();
  if (parts[1]) return renderSession(root, parts[1]);
  return renderOverview(root);
}

export function cleanupTraining() {
  active?.destroy();
  active = null;
}

// ---------- overzicht ----------
async function renderOverview(root) {
  root.innerHTML = '<div class="home"><h1>Training</h1><div class="muted" id="tr-status">Laden…</div></div>';
  const status = $('#tr-status', root);
  let data;
  try {
    data = await loadData(t => { status.textContent = t; });
  } catch (e) {
    status.innerHTML = `<div class="err">Kon je partijen niet laden: ${esc(e.message)}</div>`;
    return;
  }
  if (!root.isConnected || !$('#tr-status', root)) return;
  const prog = progress();
  const { games, recs } = recommend(data.analyses, prog.modules || {});
  const top = recs[0];
  const topMod = moduleById(top.id);
  const count = id => (data.puzzles[id] ? data.puzzles[id].length : null);
  const solvedIn = id => Object.keys(prog.solved || {}).filter(k => k.endsWith(':' + id)).length;
  const statLine = m => {
    const mp = prog.modules?.[m.id] || {};
    if (m.kind === 'endgame') {
      const parts = [`${mp.solves?.length || 0}× ${m.goal === 'promote' ? 'een dame gehaald' : 'mat gegeven'}`];
      if (mp.stalemates) parts.push(`${mp.stalemates}× pat`);
      if (mp.best) parts.push(`snelste: ${mp.best} zetten`);
      return parts.join(' · ');
    }
    if (m.kind === 'drill') return `${mp.solves?.length || 0}× opgelost${mp.tries ? ` · ${mp.tries}× mis` : ''}`;
    const n = count(m.id);
    if (!n) return 'Nog geen stellingen: analyseer eerst een paar partijen.';
    return `${solvedIn(m.id)} van ${n} opgelost`;
  };
  const pct = m => {
    if (m.kind === 'endgame') return Math.min(100, ((prog.modules?.[m.id]?.solves?.length || 0) / 5) * 100);
    if (m.kind === 'drill') return Math.min(100, ((prog.modules?.[m.id]?.solves?.length || 0) / 20) * 100);
    const n = count(m.id);
    return n ? Math.min(100, (100 * solvedIn(m.id)) / n) : 0;
  };
  const reasonOf = id => recs.find(r => r.id === id)?.reason || '';
  const card = m => `<a class="mod-card ${m.id === top.id ? 'is-rec' : ''}" href="#/training/${m.id}">
        ${m.id === top.id ? '<span class="mod-flag">Aanbevolen</span>' : ''}
        <div class="mod-top"><div class="mod-icon ${m.icon.length > 1 ? 'small' : ''}">${m.icon}</div><div><div class="mod-title">${esc(m.title)}</div><div class="mod-sub">${esc(m.sub)}</div></div></div>
        <div class="mod-desc">${esc(m.desc)}</div>
        <div class="mod-why">${esc(reasonOf(m.id))}</div>
        <div class="mod-prog"><div style="width:${pct(m).toFixed(0)}%"></div></div>
        <div class="mod-stat">${esc(statLine(m))}</div>
      </a>`;

  root.innerHTML = `<div class="home training">
    <h1>Training</h1>
    <div class="muted">Basisoefeningen en oefeningen uit je eigen partijen. De app kiest wat je het meest helpt, op basis van ${games === 1 ? 'je laatste partij' : games ? `je laatste ${games} partijen` : 'je partijen'}.</div>
    <div id="tr-new"></div>
    <div class="card rec-card">
      <div class="rec-label">${ICON.target} Aanbevolen voor jou</div>
      <div class="rec-main">
        <div class="mod-icon big ${topMod.icon.length > 1 ? 'small' : ''}">${topMod.icon}</div>
        <div class="rec-text"><h2>${esc(topMod.title)}</h2><div class="rec-sub">${esc(topMod.sub)}</div><p>${esc(top.reason)}</p></div>
        <a class="btn btn-green" href="#/training/${topMod.id}">Start</a>
      </div>
    </div>
    <h2 class="tr-group">Basistraining <span class="muted small">altijd beschikbaar, met zo min mogelijk stukken</span></h2>
    <div class="mod-grid">${MODULES.filter(m => m.group === 'basis').map(card).join('')}</div>
    <h2 class="tr-group">Uit je eigen partijen <span class="muted small">stellingen waar het bij jou misging</span></h2>
    <div class="mod-grid">${MODULES.filter(m => m.group !== 'basis').map(card).join('')}</div>
    <p class="muted small" style="margin-top:14px">Hoe kiest de app? Hij telt in je laatste partijen hoe vaak je pat zette terwijl je gewonnen stond, stukken liet hangen, gratis materiaal liet liggen en mat miste. Wat het vaakst misgaat (vergeleken met een haalbaar doel) komt bovenaan. Oefen je ergens veel op, dan schuift de volgende vanzelf naar boven. Dit wordt elke keer opnieuw uitgerekend uit je geanalyseerde partijen: nieuwe fouten geven vanzelf nieuwe oefeningen, ook zonder update van de app.</p>
  </div>`;
  checkNewGames(root, data);
}

// Nieuwe partijen die nog niet geanalyseerd zijn? Dan kun je ze hier in één keer laten analyseren,
// zodat hun fouten meetellen in de aanbeveling en de oefeningen.
// Alle partijen van de laatste maand die nog niet geanalyseerd zijn (geen maximum meer: na "Alle N analyseren" is de balk weg).
async function checkNewGames(root, data) {
  const box = $('#tr-new', root);
  const user = store.setting('user');
  if (!box || !user) return;
  let recent;
  try { recent = await store.recentGames(user, 1, 0, 40000); } catch { return; }
  const have = new Set(data.analyses.map(a => a.id));
  const todoAll = () => recent.filter(g => !have.has(g.id) && aa.isAnalysable(g));
  let changed = false;
  const paint = s => {
    if (!box.isConnected) return false;
    if (s.running) {
      const cur = s.current;
      const pct = cur ? (100 * (s.done + cur.k / Math.max(1, cur.n))) / Math.max(1, s.total) : (100 * s.done) / Math.max(1, s.total);
      box.innerHTML = `<div class="card new-games"><div><b>Analyseren: partij ${Math.min(s.done + 1, s.total)} van ${s.total}</b>${cur?.opponent ? ` <span class="muted">(tegen ${esc(cur.opponent)})</span>` : ''}<div class="progress"><div style="width:${pct.toFixed(0)}%"></div></div><div class="muted small">Je kunt intussen gewoon oefenen. Zodra het klaar is, ververst deze pagina de aanbeveling.</div></div><button class="btn btn-small">Stoppen</button></div>`;
      $('button', box).addEventListener('click', () => aa.stop());
      return true;
    }
    const todo = todoAll();
    if (!todo.length) { box.innerHTML = ''; return true; }
    box.innerHTML = `<div class="card new-games"><div><b>${todo.length} ${todo.length === 1 ? 'partij' : 'partijen'}</b> van de afgelopen maand ${todo.length === 1 ? 'is' : 'zijn'} nog niet geanalyseerd. Analyseer ze, dan tellen de fouten daaruit mee in je oefeningen en de aanbeveling.</div><button class="btn btn-small btn-green">${todo.length === 1 ? 'Analyseer deze partij' : `Alle ${todo.length} analyseren`}</button></div>`;
    $('button', box).addEventListener('click', () => aa.enqueue(todo, { fast: true }));
    return true;
  };
  paint(aa.state());
  const unsub = aa.onChange(s => {
    if (s.saved) { have.add(s.saved.id); changed = true; }
    if (!paint(s)) { unsub(); return; }
    // klaar: oefeningen en aanbeveling opnieuw uitrekenen met de nieuwe partijen
    if (!s.running && changed && !$('.session', root)) {
      unsub();
      dataCache = null;
      renderOverview(root);
    }
  });
}

// ---------- sessie ----------
async function renderSession(root, id) {
  const mod = moduleById(id);
  if (!mod) { location.hash = '#/training'; return; }
  root.innerHTML = '<div class="home"><h1>Training</h1><div class="muted" id="tr-status">Laden…</div></div>';
  let data = { puzzles: {} };
  if (mod.kind !== 'endgame' && mod.kind !== 'drill') {
    try {
      data = await loadData(t => { const s = $('#tr-status', root); if (s) s.textContent = t; });
    } catch (e) {
      root.innerHTML = `<div class="home"><div class="err">Kon je partijen niet laden: ${esc(e.message)}</div></div>`;
      return;
    }
    if (!$('#tr-status', root)) return;
  }
  active = new Session(root, mod, data.puzzles[mod.id] || []);
}

class Session {
  constructor(root, mod, list) {
    this.root = root;
    this.mod = mod;
    this.list = list;
    this.live = new LiveAnalyser();
    this.defEngine = null;
    this.token = 0;
    this.layout();
    this.onKey = e => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'f' || e.key === 'F') this.flip();
    };
    window.addEventListener('keydown', this.onKey);
    if (store.IS_SERVER) window.__training = this; // alleen lokaal: handig bij testen
    this.next();
  }

  destroy() {
    this.token++;
    window.removeEventListener('keydown', this.onKey);
    this.live.cancel();
    this.live.enginePromise?.then(e => e.terminate());
    this.defEngine?.then(e => e.terminate());
    this.cg?.destroy();
  }

  layout() {
    const m = this.mod;
    this.root.innerHTML = `
      <div class="review training-session">
        <div class="board-col">
          <div class="player-bar" id="pb-top"></div>
          <div class="board-wrap"><div class="board-holder" id="bholder"><div class="cg-wrap" id="board"></div></div></div>
          <div class="player-bar" id="pb-bottom"></div>
        </div>
        <aside class="panel">
          <div class="panel-head"><a class="head-btn left" href="#/training" title="Terug naar training">${ICON.back}</a>${/^[♔♕♖♗♘♙]+$/.test(m.icon) ? `<span class="head-fig">${m.icon}</span>` : ICON.target} ${escRaw(m.title)}<button class="head-btn" id="snd" title="Geluid aan/uit">${soundEnabled() ? ICON.sound : ICON.mute}</button></div>
          <div class="panel-body" id="pbody"></div>
        </aside>
      </div>`;
    $('#snd', this.root).addEventListener('click', e => {
      const on = !soundEnabled();
      store.setSetting('sound', on);
      e.currentTarget.innerHTML = on ? ICON.sound : ICON.mute;
      if (on) playSound('move');
    });
    this.orientation = 'white';
    this.cg = Chessground($('#board', this.root), {
      orientation: 'white',
      coordinates: true,
      ranksPosition: 'left',
      animation: { enabled: true, duration: 220 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, color: undefined, showDests: true, events: { after: (o, d) => this.onUserMove(o, d) } },
      draggable: { showGhost: true },
      premovable: { enabled: false },
      drawable: {
        enabled: true, visible: true,
        brushes: {
          best: { key: 'bst', color: '#96bc4b', opacity: 0.9, lineWidth: 12 },
          warn: { key: 'wrn', color: '#fa412d', opacity: 0.85, lineWidth: 10 },
          hint: { key: 'hnt', color: '#f7c045', opacity: 0.9, lineWidth: 10 },
        },
      },
    });
    attachArrows(this.cg);
  }

  flip() {
    this.orientation = this.orientation === 'white' ? 'black' : 'white';
    this.cg.set({ orientation: this.orientation });
    this.bars();
  }
  setOrientation(c) {
    this.orientation = c === 'w' ? 'white' : 'black';
    this.cg.set({ orientation: this.orientation });
  }

  // Volgende oefening kiezen
  next() {
    this.token++;
    this.live.cancel();
    const m = this.mod;
    if (m.kind === 'endgame') return this.startGame(startPosition(m), null);
    if (m.kind === 'drill') {
      const d = randomMateIn1();
      return this.startPuzzle({ id: null, drill: true, fen: d.fen, n: 1, solution: [d.solutions[0]], solutions: d.solutions, set: d.set, mine: true });
    }
    const solved = progress().solved || {};
    const skipped = this.skipped ||= new Set();
    let p = this.list.find(x => !solved[x.id] && !skipped.has(x.id));
    if (!p && this.list.length) { skipped.clear(); p = this.list.find(x => !solved[x.id]) || this.list[Math.floor(Math.random() * this.list.length)]; }
    if (!p) return this.renderEmpty();
    if (m.kind === 'convert') return this.startGame(p.fen, p);
    return this.startPuzzle(p);
  }

  skip() {
    const cur = this.pz?.p || this.g?.puzzle;
    if (cur?.id) (this.skipped ||= new Set()).add(cur.id);
    this.next();
  }

  // "Mat zien" en de mat-in-1-basispuzzels: controleren op mat (niet op engine-score)
  isMate() { return this.mod.id === 'mate' || !!this.pz?.p.drill; }

  renderEmpty() {
    this.g = null;
    this.pz = null;
    this.cg.set({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', movable: { color: undefined } });
    const body = $('#pbody', this.root);
    body.innerHTML = '';
    body.append(this.coach(`<div class="head">Nog geen oefeningen</div><div>Voor dit onderdeel zoekt de app stellingen in je eigen geanalyseerde partijen, maar die zijn er nog niet. Analyseer eerst een paar partijen (op de pagina <a href="#/">Partijen</a>), dan verschijnen ze hier vanzelf.</div>`));
  }

  coach(inner) {
    return h(`<div class="coach"><div class="face">${ICON.coach}</div><div class="bubble">${inner}</div></div>`);
  }

  bars() {
    const top = $('#pb-top', this.root);
    const bot = $('#pb-bottom', this.root);
    const userColor = this.g?.userColor || this.pz?.color || 'w';
    const other = userColor === 'w' ? 'b' : 'w';
    const oppName = this.g ? 'Computer' : (this.pz?.p.mine === false ? 'Jij (andere kant)' : (this.pz?.p.opponent || 'Tegenstander'));
    const bar = (c, name) => `<div class="avatar ${c}">${c === 'w' ? 'W' : 'Z'}</div><span class="name">${escRaw(name)}</span>`;
    const userBottom = this.orientation === (userColor === 'w' ? 'white' : 'black');
    const youName = this.pz?.p.mine === false ? `Jij (als ${this.pz.p.opponent || COLOR_NL[userColor]})` : 'Jij';
    top.innerHTML = userBottom ? bar(other, oppName) : bar(userColor, youName);
    bot.innerHTML = userBottom ? bar(userColor, youName) : bar(other, oppName);
  }

  syncBoard({ fen, lastMove, movableColor, shapes = [] }) {
    const chess = new Chess(fen);
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    const dests = new Map();
    if (movableColor) {
      for (const mv of chess.moves({ verbose: true })) {
        if (!dests.has(mv.from)) dests.set(mv.from, []);
        dests.get(mv.from).push(mv.to);
      }
    }
    this.cg.set({ fen, turnColor: turn, lastMove, check: chess.inCheck() ? turn : false, movable: { color: movableColor, dests } });
    this.cg.setAutoShapes(shapes);
  }

  onUserMove(orig, dest) {
    if (this.g) return this.gameMove(orig, dest);
    if (this.pz) return this.puzzleMove(orig, dest);
  }

  async def() {
    this.defEngine ||= createEngine({ Hash: 32 });
    return this.defEngine;
  }

  // ================= eindspel / gewonnen stelling afmaken: spelen tegen de computer =================
  startGame(fen, puzzle) {
    const chess = new Chess(fen);
    const userColor = chess.turn();
    this.pz = null;
    this.g = { chess, startFen: fen, puzzle, userColor, thinking: false, over: null, hint: null, mateStart: null, mateLeft: null, adv: null, msg: null };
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
      const r = await eng.analyse(g.chess.fen(), { depth: 20, multipv: 1, movetime: 900 });
      if (my !== this.token || this.g !== g) return;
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
        const moves = this.userMoveCount();
        g.over = { ok: true, text: `Je pion is een dame geworden, in ${moves} ${moves === 1 ? 'zet' : 'zetten'}! Goed gedaan. Met koning en dame geef je nu makkelijk mat (oefen dat bij "Mat met dame").` };
        recordSolve(this.mod.id);
        const p = progress();
        const mp = modProgress(p, this.mod.id);
        if (!mp.best || moves < mp.best) { mp.best = moves; saveProgress(p); }
        setTimeout(() => playSound('good'), 450);
        this.updateGame();
        return;
      }
      g.msg = { ok: false, text: 'Let op: je nieuwe dame staat niet gedekt en kan geslagen worden.' };
    }
    if (this.checkGameOver()) return;
    this.updateGame();
    this.defend();
  }

  checkGameOver() {
    const g = this.g;
    const c = g.chess;
    const moves = this.userMoveCount();
    if (c.isCheckmate()) {
      if (c.turn() !== g.userColor) {
        const perfect = g.mateStart ? ` Perfect spel was mat in ${g.mateStart}.` : '';
        g.over = { ok: true, text: `Schaakmat in ${moves} ${moves === 1 ? 'zet' : 'zetten'}! Goed gedaan.${perfect}` };
        recordSolve(this.mod.id, g.puzzle?.id || null);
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
      g.over = { ok: false, text: this.mod.goal === 'promote'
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
    let uci = null;
    try {
      const eng = await this.def();
      // de computer verdedigt zo goed mogelijk (op lage diepte, want het moet snel)
      const r = await eng.analyse(g.chess.fen(), { depth: 14, multipv: 1, movetime: this.mod.kind === 'endgame' ? 350 : 500 });
      uci = r.bestmove || r.lines[0]?.uci;
      const l = r.lines[0];
      if (l) {
        const userPov = g.userColor === 'w' ? 1 : -1;
        if (l.mate !== undefined) { const k = l.mate * userPov; g.mateLeft = k > 0 ? k : null; g.adv = k > 0 ? 9999 : -9999; }
        else { g.mateLeft = null; g.adv = l.cp * userPov; }
      }
    } catch (e) { console.warn('Computerzet mislukt', e); }
    const wait = 300 + Math.random() * 300 - (performance.now() - t0);
    if (wait > 0) await sleep(wait);
    if (my !== this.token || this.g !== g) return;
    g.thinking = false;
    if (uci) {
      try { playMove(g.chess.move(uciMove(uci)).san); } catch { /* zou niet mogen */ }
    }
    if (this.mod.kind === 'convert' && g.adv !== null && g.adv < 150) {
      g.msg = { ok: false, text: 'Let op: je grote voordeel is weg. Kijk of je net iets liet hangen. Je kunt een zet terugnemen.' };
    }
    if (this.checkGameOver()) return;
    this.updateGame();
  }

  undoGame() {
    const g = this.g;
    if (!g.chess.history().length) return;
    this.token++;
    g.thinking = false;
    g.chess.undo();
    while (g.chess.history().length && g.chess.turn() !== g.userColor) g.chess.undo();
    g.over = null;
    g.hint = null;
    g.msg = null;
    playSound('move');
    this.updateGame();
  }

  restartGame() {
    const g = this.g;
    this.token++;
    g.chess = new Chess(g.startFen);
    g.over = null; g.hint = null; g.msg = null; g.thinking = false;
    g.mateLeft = g.mateStart;
    this.updateGame();
  }

  async hintGame() {
    const g = this.g;
    if (g.over || g.thinking || g.chess.turn() !== g.userColor) return;
    const fen = g.chess.fen();
    const res = await this.live.analyse(fen, { depth: 16, multipv: 1, movetime: 1200 });
    if (this.g !== g || g.chess.fen() !== fen || !res?.lines?.length) return;
    g.hint = res.lines[0].uci;
    this.updateGame();
  }

  updateGame() {
    const g = this.g;
    const c = g.chess;
    const hist = c.history({ verbose: true });
    const last = hist[hist.length - 1];
    const myTurn = !g.over && !g.thinking && c.turn() === g.userColor;
    const shapes = [];
    if (g.hint) shapes.push(arrow(g.hint, 'best'));
    // pat-waarschuwing: de andere koning heeft bijna geen velden meer
    const other = g.userColor === 'w' ? 'b' : 'w';
    let kSquares = null;
    if (myTurn && this.mod.kind === 'endgame') {
      kSquares = kingMoves(c.fen(), other);
      if (kSquares.length <= 2) for (const sq of kSquares) shapes.push({ orig: sq, brush: 'warn' });
    }
    this.syncBoard({ fen: c.fen(), lastMove: last ? [last.from, last.to] : undefined, movableColor: myTurn ? (g.userColor === 'w' ? 'white' : 'black') : undefined, shapes });
    this.bars();

    const body = $('#pbody', this.root);
    body.innerHTML = '';
    const m = this.mod;
    let status;
    if (g.over) status = `<div class="retry-msg ${g.over.ok ? 'ok' : 'no'}">${esc(g.over.text)}</div>`;
    else if (g.thinking) status = '<div>De computer denkt na…</div>';
    else status = `<div>${last ? `De computer speelde <b>${esc(last.san)}</b>. ` : ''}Jij bent aan zet (${COLOR_NL[g.userColor]}).</div>`;
    const intro = m.kind === 'endgame'
      ? m.intro || `Geef mat met je ${PIECE_NAME[m.piece]} en koning. De computer verdedigt zo goed mogelijk.`
      : `${g.puzzle?.notWon ? 'In de partij won je deze stelling niet. ' : ''}Je staat gewonnen. Maak het af: geef mat, laat niets hangen en zet niet per ongeluk pat.`;
    const zetten = k => `${k} ${k === 1 ? 'zet' : 'zetten'}`;
    let goal = '';
    if (m.goal === 'promote' && !g.over) {
      goal = `<div class="words">Doel: zet je pion op de laatste rij (rij ${g.userColor === 'w' ? 8 : 1}), zonder dat hij geslagen wordt.</div>`;
    } else if (g.mateStart && !g.over) {
      goal = `<div class="words">Doel: mat in ${zetten(g.mateStart)} (perfect spel). Jij bent op zet ${this.userMoveCount() + (myTurn ? 1 : 0)}.`;
      if (hist.length && g.mateLeft) goal += ` Vanaf hier kan het nog in ${zetten(g.mateLeft)}.`;
      goal += '</div>';
    }
    body.append(this.coach(`<div class="head">${m.kind === 'endgame' ? `<span class="head-fig">${m.icon}</span>` : ICON.star.replace('<svg', '<svg width="20" height="20" style="color:#81b64c"')} ${esc(m.title)}</div>
      <div>${intro}</div>${status}${goal}`));
    if (g.msg && !g.over) body.append(h(`<div class="retry-msg no">${esc(g.msg.text)}</div>`));
    if (kSquares && kSquares.length <= 2 && !g.over) {
      const list = kSquares.length ? kSquares.join(' en ') : 'geen enkel veld';
      body.append(h(`<div class="notice">Let op, pat-gevaar: de ${COLOR_NL[other]}e koning heeft nog ${kSquares.length === 1 ? 'maar één veld' : kSquares.length ? 'maar twee velden' : 'geen velden'} (${list}, rood omcirkeld). Heeft hij na jouw zet geen veld meer en staat hij niet schaak? Dan is het pat.</div>`));
    }

    const acts = h('<div class="coach-actions"></div>');
    const btn = (html, fn, cls = '') => { const b = h(`<button class="btn btn-small ${cls}">${html}</button>`); b.addEventListener('click', fn); acts.append(b); return b; };
    btn(`${ICON.prev} Zet terug`, () => this.undoGame()).disabled = !hist.length;
    btn(`${ICON.bulb} Hint`, () => this.hintGame()).disabled = !myTurn;
    btn(`${ICON.retry} Opnieuw`, () => this.restartGame()).disabled = !hist.length;
    body.append(acts);
    const acts2 = h('<div class="coach-actions"></div>');
    const nx = h(`<button class="btn btn-small ${g.over?.ok ? 'btn-green big-next' : ''}">${ICON.next} ${m.kind === 'endgame' ? 'Nieuwe stelling' : 'Volgende stelling'}</button>`);
    nx.addEventListener('click', () => (g.over?.ok ? this.next() : this.skip()));
    acts2.append(nx);
    body.append(acts2);

    if (g.puzzle) body.append(this.sourceLine(g.puzzle));
    if (m.tips) {
      body.append(h(`<div class="tips"><div class="section-title">Zo doe je het</div><ol>${m.tips.map(t => `<li>${t}</li>`).join('')}</ol></div>`));
    }
    if (hist.length) {
      const line = h('<div class="explore-line"></div>');
      const startNo = parseInt(g.startFen.split(' ')[5], 10) || 1;
      const blackFirst = g.startFen.split(' ')[1] === 'b';
      line.innerHTML = hist.map((mv, i) => {
        const k = i + (blackFirst ? 1 : 0);
        const no = startNo + Math.floor(k / 2);
        const pre = k % 2 === 0 ? `${no}. ` : (i === 0 ? `${no}... ` : '');
        return `<span>${esc(pre + mv.san)}</span>`;
      }).join(' ');
      body.append(h('<div class="section-title">Zetten</div>'), line);
    }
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
    const color = p.fen.split(' ')[1];
    this.pz = { p, color, chess: new Chess(p.fen), stage: 0, tries: 0, msg: null, solved: false, showSolution: false, hintSq: null, busy: false, opponentReply: null };
    this.setOrientation(color);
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
    if (this.isMate()) return this.checkMate(z, uci, mv);
    return this.checkBest(z, fenBefore, uci);
  }

  async checkMate(z, uci, mv) {
    const p = z.p;
    if (z.chess.isCheckmate()) return this.puzzleSolved(z, `Schaakmat met ${mv.san}! ${p.n === 2 && z.stage > 0 ? 'Mat in 2 gevonden.' : ''}`);
    const movesLeft = p.n - z.stage - 1; // zetten die je hierna nog hebt
    if (movesLeft <= 0) return this.puzzleWrong(z, `${mv.san} is geen mat. ${z.chess.inCheck() ? 'Het is wel schaak, maar de koning kan nog ontsnappen.' : 'Kijk eerst naar alle schaakzetten.'}`);
    // mat in 2: is er na deze zet nog steeds een gedwongen mat?
    z.busy = true;
    z.msg = { ok: null, text: 'Even kijken…' };
    this.updatePuzzle();
    let ok = uci === p.solution[0];
    let reply = ok ? p.solution[1] : null;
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
      } catch { ok = false; }
    }
    z.busy = false;
    if (!ok) return this.puzzleWrong(z, `Na ${mv.san} kan de tegenstander ontsnappen. Probeer een zet die de koning echt vastzet (vaak een schaakzet).`);
    await sleep(350);
    if (this.pz !== z) return;
    try {
      const r = z.chess.move(uciMove(reply));
      playMove(r.san);
      z.opponentReply = r.san;
    } catch { /* geen antwoord mogelijk */ }
    z.stage++;
    z.msg = { ok: true, text: `Goed! ${mv.san} werkt. De tegenstander speelt ${z.opponentReply || '…'}. Nu nog de matzet.` };
    this.updatePuzzle();
  }

  async checkBest(z, fen, uci) {
    const p = z.p;
    z.busy = true;
    z.msg = { ok: null, text: 'Even kijken…' };
    this.updatePuzzle();
    const my = this.token;
    let lines = p.lines || [];
    let line = lines.find(l => l.uci === uci);
    if (!line) {
      // zet staat niet in de opgeslagen lijst: reken de stelling erna even door
      const res = await this.live.analyse(z.chess.fen(), { depth: 12, multipv: 1, movetime: 1500 });
      if (my !== this.token || this.pz !== z) return;
      const l0 = res?.lines?.[0];
      line = l0 ? { uci, pv: [uci, ...l0.pv], cp: l0.cp, mate: l0.mate } : { uci, pv: [uci], cp: 0 };
      if (z.chess.isCheckmate()) line = { uci, pv: [uci], mate: z.color === 'w' ? 1 : -1 };
    }
    z.busy = false;
    const best = lines[0] || line;
    const { cls } = candidateClass(best, line, z.color);
    const score = l => { const s = l.mate !== undefined ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp; return z.color === 'w' ? s : -s; };
    const cpLoss = score(best) - score(line);
    const why = explainCandidate(fen, uci, { pv: line.pv, mate: line.mate, cp: line.cp, you: true });
    const reasons = why.reasons.slice(0, 2).join(' ');
    let ok;
    if (this.mod.id === 'free') ok = uci === best.uci || cpLoss <= 120;
    else ok = uci !== p.playedUci && (uci === best.uci || cpLoss <= 150 || ['best', 'excellent', 'good'].includes(cls));
    if (ok) return this.puzzleSolved(z, `Goed gevonden! ${why.san}: ${reasons}`);
    if (this.mod.id === 'safe' && uci === p.playedUci) return this.puzzleWrong(z, `${why.san} speelde je ook in de partij, en daarmee verloor je materiaal. Kijk na je zet: wat kan de tegenstander slaan?`);
    const hint = this.mod.id === 'free' ? 'Er ligt iets beters klaar. Kijk wat je kunt slaan, en of dat stuk gedekt is.' : 'Daarmee verlies je nog steeds iets. Kijk welke van je stukken aangevallen worden en niet gedekt zijn.';
    return this.puzzleWrong(z, `${why.san} is nog niet goed genoeg. ${reasons} ${hint}`);
  }

  puzzleSolved(z, text) {
    z.solved = true;
    z.msg = { ok: true, text };
    if (z.tries === 0) recordSolve(this.mod.id, z.p.id);
    else recordSolve(this.mod.id, z.p.id, { retried: 1 });
    setTimeout(() => playSound('good'), 300);
    this.updatePuzzle();
  }

  puzzleWrong(z, text) {
    z.tries++;
    z.msg = { ok: false, text };
    recordStat(this.mod.id, 'tries');
    playSound('wrong');
    this.updatePuzzle();
    // na een halve seconde terug naar de beginstelling, zodat je opnieuw kunt proberen
    const my = this.token;
    setTimeout(() => {
      if (this.pz !== z || my !== this.token || z.solved) return;
      this.resetPuzzlePosition();
      this.updatePuzzle();
    }, 900);
  }

  showSolution() {
    const z = this.pz;
    this.resetPuzzlePosition();
    z.showSolution = true;
    const p = z.p;
    const uci = this.isMate() ? p.solution[0] : p.lines[0].uci;
    const l = this.isMate() ? { uci, pv: p.solution, mate: z.color === 'w' ? p.n : -p.n } : p.lines[0];
    const why = explainCandidate(p.fen, uci, { pv: l.pv, mate: l.mate, cp: l.cp, you: true });
    z.msg = { ok: null, text: `De oplossing is ${why.san}: ${why.reasons.slice(0, 2).join(' ')} Speel hem op het bord.` };
    z.solutionUci = uci;
    this.updatePuzzle();
  }

  hintPuzzle() {
    const z = this.pz;
    const uci = this.isMate() ? z.p.solution[0] : z.p.lines[0].uci;
    if (z.stage > 0 && this.isMate()) {
      // na een eigen variant: laat de engine-zet zien vanaf de huidige stelling
      const fen = z.chess.fen();
      this.live.analyse(fen, { depth: 12, multipv: 1, movetime: 800 }).then(res => {
        if (this.pz !== z || z.chess.fen() !== fen || !res?.lines?.length) return;
        z.hintSq = res.lines[0].uci.slice(0, 2);
        this.updatePuzzle();
      });
      return;
    }
    z.hintSq = uci.slice(0, 2);
    const pieceName = PIECE_NAME[z.chess.get(z.hintSq)?.type] || 'stuk';
    z.msg = { ok: null, text: `Hint: kijk naar je ${pieceName} (geel omcirkeld).` };
    this.updatePuzzle();
  }

  updatePuzzle() {
    const z = this.pz;
    const p = z.p;
    const m = this.mod;
    const hist = z.chess.history({ verbose: true });
    const last = hist[hist.length - 1];
    const lastMove = last ? [last.from, last.to] : (p.prev ? [p.prev.from, p.prev.to] : undefined);
    const shapes = [];
    if (z.showSolution && z.solutionUci && !hist.length) shapes.push(arrow(z.solutionUci, 'best'));
    if (z.hintSq) shapes.push({ orig: z.hintSq, brush: 'hint' });
    const canMove = !z.solved && !z.busy && z.chess.turn() === z.color;
    this.syncBoard({ fen: z.chess.fen(), lastMove, movableColor: canMove ? (z.color === 'w' ? 'white' : 'black') : undefined, shapes });
    this.bars();

    const body = $('#pbody', this.root);
    body.innerHTML = '';
    const side = COLOR_NL[z.color];
    let task;
    if (p.drill) {
      const tip = p.set === 'r' ? 'Een toren geeft mat langs de rand, als je koning de rij ervoor afsluit.'
        : p.set === 'q' ? 'De dame kan vlak naast de koning staan, als je eigen koning haar dekt. Of langs de rand.'
          : 'Eén stuk geeft schaak, het andere sluit de ontsnappingsvelden af.';
      task = `${side[0].toUpperCase() + side.slice(1)} aan zet: <b>geef mat in 1</b>. ${tip}`;
    } else if (m.id === 'mate') {
      const who = p.mine ? '' : `In deze partij kon ${escRaw(p.opponent || 'je tegenstander')} hier mat geven. `;
      task = `${who}${side[0].toUpperCase() + side.slice(1)} aan zet: <b>geef mat in ${p.n}</b>. Tip: bekijk eerst alle schaakzetten.`;
      if (p.mine && p.playedSan) task += `<div class="words">In de partij speelde je ${esc(p.playedSan)}${p.playedSan.includes('#') ? '.' : ' en miste je het mat.'}</div>`;
    } else if (m.id === 'free') {
      task = `Je tegenstander speelde net <b>${esc(p.prev?.san || '')}</b> en laat daarmee iets hangen. <b>Wat kun je winnen?</b> Begin met: wat kan ik slaan, en is dat stuk gedekt?`;
      if (p.tookIt === false && p.playedSan) task += `<div class="words">In de partij speelde je ${esc(p.playedSan)} en liet je het liggen.</div>`;
    } else {
      task = `In de partij speelde je hier <b>${esc(p.playedSan)}</b> en verloor je materiaal. <b>Vind een zet waarbij alles veilig blijft.</b> Kijk voor je zet: wat valt de tegenstander aan, en wat staat er ongedekt?`;
    }
    body.append(this.coach(`<div class="head">${ICON.target.replace('<svg', '<svg width="20" height="20" style="color:#81b64c"')} ${esc(m.title)}</div><div>${task}</div>`));
    if (z.msg) body.append(h(`<div class="retry-msg ${z.msg.ok === true ? 'ok' : z.msg.ok === false ? 'no' : ''}">${esc(z.msg.text)}</div>`));

    const acts = h('<div class="coach-actions"></div>');
    const btn = (html, fn, cls = '') => { const b = h(`<button class="btn btn-small ${cls}">${html}</button>`); b.addEventListener('click', fn); acts.append(b); return b; };
    if (!z.solved) {
      btn(`${ICON.bulb} Hint`, () => this.hintPuzzle()).disabled = z.busy;
      btn(`${ICON.eye} Toon oplossing`, () => this.showSolution()).disabled = z.busy;
    }
    const nx = btn(`${ICON.next} ${z.solved ? 'Volgende oefening' : 'Overslaan'}`, () => (z.solved ? this.next() : this.skip()), z.solved ? 'btn-green big-next' : '');
    nx.disabled = false;
    body.append(acts);
    if (p.drill) {
      const mp = progress().modules?.[m.id] || {};
      body.append(h(`<p class="muted small">${mp.solves?.length || 0}× opgelost. Elke puzzel is nieuw (door de computer gemaakt), dus je kunt eindeloos oefenen.</p>`));
      if (m.tips) body.append(h(`<div class="tips"><div class="section-title">Zo herken je een mat</div><ol>${m.tips.map(t => `<li>${t}</li>`).join('')}</ol></div>`));
      return;
    }
    body.append(this.sourceLine(p));
    const solved = Object.keys(progress().solved || {}).filter(k => k.endsWith(':' + m.id)).length;
    body.append(h(`<p class="muted small">${solved} van ${this.list.length} opgelost in dit onderdeel. Opgeloste oefeningen komen niet meer terug, overgeslagen wel (later).</p>`));
  }
}
