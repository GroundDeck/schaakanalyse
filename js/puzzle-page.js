// Puzzels op je eigen niveau: per thema of door elkaar, en een snelle ronde op tijd.
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { $, $$, h, esc as escRaw, figHtml as esc, pieceIcons, waitPage, skeleton } from './util.js';
import { ICON } from './icons.js';
import { THEMES, mainTheme, readPuzzles, startRating, nextRating, pickPuzzle, roundRating } from '../lib/puzzles.js';
import { explainCandidate } from '../lib/explain-move.js';
import { PIECE_NAME } from '../lib/game.js';
import { BoardSession } from './board-session.js';
import { uciMove, arrow } from './board-ui.js';
import { playSound, playMove } from './sound.js';

const COLOR_NL = { w: 'Wit', b: 'Zwart' };
const LIVES = 3;
const ROUNDS = [3, 5]; // minuten
const SEEN_MAX = 1500;

let active = null;
let listP = null;
const puzzles = () => {
  listP ||= fetch(new URL('../data/puzzles.json', import.meta.url))
    .then(r => { if (!r.ok) throw new Error('puzzels niet gevonden'); return r.json(); })
    .then(readPuzzles)
    .catch(e => { listP = null; throw e; });
  return listP;
};

// Voortgang: { rating, n, seen: [ids], themes: { thema: [goed, totaal] }, best: { minuten: aantal } }
async function progress() {
  const p = store.setting('puzzles');
  return { n: 0, seen: [], themes: {}, best: {}, ...p, rating: p?.rating || startRating(await store.myRating()) };
}

export function cleanupPuzzles() {
  active?.destroy();
  active = null;
}

export async function renderPuzzles(root, what) {
  const current = waitPage(root, `<div class="home"><h1>Puzzels</h1><div class="muted">Laden…</div>${skeleton(4)}</div>`);
  let list, prog;
  try {
    [list, prog] = await Promise.all([puzzles(), progress()]);
  } catch (e) {
    if (current()) root.innerHTML = `<div class="home"><h1>Puzzels</h1><div class="err">Kon de puzzels niet laden: ${escRaw(e.message)}</div></div>`;
    return;
  }
  if (!current()) return; // intussen al naar een andere pagina
  const round = /^ronde-(\d+)$/.exec(what || '');
  if (round) active = new PuzzleSession(root, list, prog, { minutes: +round[1] });
  else if (what === 'mix' || THEMES[what]) active = new PuzzleSession(root, what === 'mix' ? list : list.filter(p => p.themes.includes(what)), prog, { theme: what });
  else renderChoice(root, list, prog);
}

function renderChoice(root, list, prog) {
  const card = (id, t) => {
    const [ok, all] = prog.themes[id] || [0, 0];
    return `<a class="mod-card pz-card" href="#/training/puzzels/${id}">
      <div class="mod-top"><div class="mod-icon ${t.icon.length > 1 ? 'small' : ''}">${pieceIcons(t.icon)}</div><div><div class="mod-title">${t.title}</div>
      <div class="mod-sub">${all ? `${ok} van ${all} in één keer goed` : 'Nog niet geoefend'}</div></div></div></a>`;
  };
  root.innerHTML = `<div class="home training">
    <h1>Puzzels</h1>
    <div class="muted">${list.length.toLocaleString('nl-NL')} puzzels uit echte partijen. Je krijgt steeds puzzels van jouw niveau: los je ze op, dan worden ze lastiger.</div>
    <div class="card rec-card"><div class="rec-main">
      <div class="mod-icon big pz-rating">${prog.rating}</div>
      <div class="rec-text"><h2>Jouw puzzelrating</h2><p>${prog.n ? `${prog.n} ${prog.n === 1 ? 'puzzel' : 'puzzels'} gedaan.` : 'Geschat uit je partijen.'} Start geeft alle thema's door elkaar, net als in een echte partij.</p></div>
      <a class="btn btn-green" href="#/training/puzzels/mix">Start</a>
    </div></div>
    <h2 class="tr-group">Snelle ronde <span class="muted small">zoveel mogelijk goed, na ${LIVES} fouten is het klaar</span></h2>
    <div class="pz-rounds">${ROUNDS.map(m => `<a class="btn" href="#/training/puzzels/ronde-${m}"><b>${m} minuten</b><span>${prog.best[m] ? `Record: ${prog.best[m]}` : 'Nog geen record'}</span></a>`).join('')}</div>
    <h2 class="tr-group">Per thema</h2>
    <div class="mod-grid pz-grid">${Object.entries(THEMES).map(([id, t]) => card(id, t)).join('')}</div>
    <p class="muted small" style="margin-top:14px">De puzzels komen uit de open database van Lichess (vrij te gebruiken, CC0).</p>
  </div>`;
}

class PuzzleSession extends BoardSession {
  constructor(root, list, prog, { theme = 'mix', minutes = 0 }) {
    super(root, {
      title: minutes ? `Snelle ronde: ${minutes} minuten` : theme === 'mix' ? 'Puzzels' : `Puzzels: ${THEMES[theme].title}`,
      icon: ICON.target, back: '#/training/puzzels',
    });
    this.list = list;
    this.prog = prog;
    this.theme = theme;
    if (minutes) {
      this.round = { minutes, end: Date.now() + minutes * 60000, solved: 0, lives: LIVES, missed: [], over: false };
      this.clockT = setInterval(() => this.tick(), 250);
    }
    this.next();
  }

  destroy() {
    clearInterval(this.clockT);
    super.destroy();
  }

  players() { return { color: this.pz.color, you: 'Jij', other: 'Tegenstander' }; }

  save() { store.setSetting('puzzles', this.prog); }

  next(puzzle = null) {
    const my = ++this.token;
    const r = this.round;
    const p = puzzle || pickPuzzle(this.list, r ? roundRating(this.prog.rating, r.solved) : this.prog.rating, this.prog.seen);
    const seen = this.prog.seen.filter(id => id !== p.id);
    this.prog.seen = [...seen, p.id].slice(-SEEN_MAX);
    const chess = new Chess(p.fen);
    const color = chess.turn() === 'w' ? 'b' : 'w';
    this.pz = { p, chess, color, k: 0, again: !!puzzle, counted: false, clean: true, solved: false, msg: null, hint: 0, delta: 0, busy: true };
    this.setOrientation(color);
    this.update();
    this.showBoard();
    // de zet van de tegenstander laten zien, dan ben jij
    setTimeout(() => {
      if (my !== this.token) return;
      this.reply();
      this.pz.start = chess.fen();
      this.pz.busy = false;
      this.update();
    }, r ? 350 : 700);
  }

  // De tegenstander speelt de volgende zet uit de oplossing
  reply() {
    const z = this.pz;
    playMove(z.chess.move(uciMove(z.p.moves[z.k++])).san);
  }

  // Alleen de eerste poging telt voor je rating en je score per thema
  count(ok) {
    const z = this.pz;
    if (z.counted || z.again) return;
    z.counted = true;
    const { prog } = this;
    if (!this.round) {
      const before = prog.rating;
      prog.rating = nextRating(before, z.p.rating, ok, prog.n);
      z.delta = prog.rating - before;
    }
    prog.n++;
    for (const t of z.p.themes) {
      const s = prog.themes[t] ||= [0, 0];
      if (ok) s[0]++;
      s[1]++;
    }
    this.save();
  }

  onUserMove(orig, dest) {
    const z = this.pz;
    if (z.busy || z.solved || this.round?.over) return this.update();
    const want = z.p.moves[z.k];
    const before = z.chess.fen();
    const pawn = z.chess.get(orig)?.type === 'p' && /[18]$/.test(dest);
    let mv;
    try { mv = z.chess.move({ from: orig, to: dest, promotion: pawn ? (want.startsWith(orig + dest) && want[4]) || 'q' : undefined }); } catch { return this.update(); }
    playMove(mv.san);
    z.hint = 0;
    const uci = mv.from + mv.to + (mv.promotion || '');
    if (uci !== want && !z.chess.isCheckmate()) return this.wrong(before, uci, mv.san);
    z.k++;
    if (z.k >= z.p.moves.length || z.chess.isCheckmate()) return this.solved();
    z.msg = { ok: true, text: `Goed, ${mv.san}! Ga door.` };
    z.busy = true;
    this.update();
    const my = this.token;
    setTimeout(() => {
      if (my !== this.token) return;
      this.reply();
      z.busy = false;
      this.update();
    }, this.round ? 250 : 550);
  }

  wrong(fen, uci, san) {
    const z = this.pz;
    const r = this.round;
    z.clean = false;
    playSound('wrong');
    this.count(false);
    if (r) {
      r.lives--;
      r.missed.push(z.p);
      if (!r.lives) return this.endRound();
      z.msg = { ok: false, text: `${san} is niet de zet.` };
      z.busy = true;
      this.update();
      const my = this.token;
      setTimeout(() => { if (my === this.token) this.next(); }, 700);
      return;
    }
    const warning = explainCandidate(fen, uci, { opening: false }).reasons.find(t => /^(Let op|Pas op)/.test(t));
    z.msg = { ok: false, text: `${san} is niet de sterkste zet. ${warning || 'Kijk naar alle schaakzetten, dan naar wat je kunt slaan, en dan naar dreigingen.'}` };
    z.busy = true;
    this.update();
    const my = this.token;
    setTimeout(() => {
      if (my !== this.token) return;
      z.chess.undo();
      z.busy = false;
      this.update();
    }, 900);
  }

  solved() {
    const z = this.pz;
    const r = this.round;
    this.count(z.clean);
    z.solved = true;
    setTimeout(() => playSound('good'), 250);
    if (r) {
      r.solved++;
      this.update();
      const my = this.token;
      setTimeout(() => { if (my === this.token && !r.over) this.next(); }, 450);
      return;
    }
    z.msg = { ok: z.shown ? null : true, text: `${z.shown ? 'Dit is de oplossing.' : z.clean ? 'Opgelost!' : 'Nu is het goed.'} ${this.why()}` };
    this.update();
  }

  // Waarom werkte het? Uitleg bij je eerste zet, met de hele variant.
  why() {
    const { p, start, color } = this.pz;
    const pv = p.moves.slice(1);
    const mate = this.pz.chess.isCheckmate() ? Math.ceil(pv.length / 2) * (color === 'w' ? 1 : -1) : undefined;
    const e = explainCandidate(start, pv[0], { pv, mate, opening: false });
    return `${e.san}. ${e.reasons.slice(0, 2).join(' ')}`;
  }

  hint() {
    const z = this.pz;
    const from = z.p.moves[z.k].slice(0, 2);
    z.hint++;
    z.clean = false;
    if (z.hint === 1) {
      const t = this.theme === 'mix' ? THEMES[mainTheme(z.p.themes)] : null;
      z.msg = { ok: null, text: `${t ? `${t.tip} ` : ''}Kijk naar je ${PIECE_NAME[z.chess.get(from).type]} (geel).` };
    } else z.msg = { ok: null, text: 'Speel de zet van de groene pijl.' };
    this.update();
    this.showBoard();
  }

  // Speelt de rest van de oplossing af
  solution() {
    const z = this.pz;
    z.clean = false;
    z.shown = true;
    z.busy = true;
    z.hint = 0;
    this.count(false);
    this.showBoard();
    const my = ++this.token;
    const step = () => {
      if (my !== this.token) return;
      this.reply();
      if (z.k >= z.p.moves.length) { z.busy = false; return this.solved(); }
      z.msg = { ok: null, text: 'Kijk mee op het bord…' };
      this.update();
      setTimeout(step, 1000);
    };
    step();
  }

  // ---------- snelle ronde ----------
  tick() {
    const r = this.round;
    if (r.over) return;
    if (Date.now() >= r.end) return this.endRound();
    this.paintClock();
  }
  paintClock() {
    const el = $('#pz-clock', this.root);
    if (!el) return;
    const s = Math.max(0, Math.ceil((this.round.end - Date.now()) / 1000));
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.classList.toggle('low', s <= 20);
  }
  endRound() {
    const r = this.round;
    r.over = true;
    this.token++;
    clearInterval(this.clockT);
    r.record = r.solved > (this.prog.best[r.minutes] || 0);
    if (r.record) this.prog.best[r.minutes] = r.solved;
    this.save();
    playSound(r.record ? 'good' : 'end');
    this.pz.busy = true;
    this.update();
  }

  update() {
    const z = this.pz;
    const r = this.round;
    const last = z.chess.history({ verbose: true }).at(-1);
    const shapes = [];
    const want = z.p.moves[z.k];
    if (z.hint === 1) shapes.push({ orig: want.slice(0, 2), brush: 'hint' });
    if (z.hint > 1) shapes.push(arrow(want, 'best'));
    this.syncBoard({
      fen: z.chess.fen(), lastMove: last && [last.from, last.to], shapes,
      movableColor: z.busy || z.solved ? undefined : z.color === 'w' ? 'white' : 'black',
    });
    this.bars();
    const body = $('#pbody', this.root);
    body.innerHTML = '';
    if (r) return this.paintRound(body);

    const n = Math.ceil((z.p.moves.length - 1) / 2);
    const goal = z.p.themes.includes('mateIn1') && this.theme === 'mateIn1' ? 'geef mat in 1' : this.theme === 'mateIn2' ? 'geef mat in 2' : 'zoek de beste zet';
    body.append(this.coach(`<div class="head">${COLOR_NL[z.color]} aan zet: ${goal}</div>
      <div>${z.solved ? escRaw(THEMES[mainTheme(z.p.themes)]?.tip || '') : this.theme === 'mix' ? 'Kijk eerst wat de ander net deed. Zoek dan schaakzetten, slagen en dreigingen.' : escRaw(THEMES[this.theme].tip)}</div>`));
    if (z.msg) body.append(h(`<div class="retry-msg ${z.msg.ok === true ? 'ok' : z.msg.ok === false ? 'no' : ''}">${esc(z.msg.text)}</div>`));
    body.append(z.solved
      ? this.actions([
        [`${ICON.next} Volgende puzzel`, () => this.next(), { cls: 'btn-green big-next' }],
        [`${ICON.retry} Nog een keer`, () => this.next(z.p)],
      ])
      : this.actions([
        [`${ICON.bulb} Hint`, () => this.hint(), { off: z.busy || z.hint > 1 }],
        [`${ICON.eye} Toon oplossing`, () => this.solution(), { off: z.busy }],
      ]));
    const delta = z.delta ? ` <b class="${z.delta > 0 ? 'up' : 'down'}">${z.delta > 0 ? '+' : ''}${z.delta}</b>` : '';
    body.append(h(`<div class="pz-stats"><div><span>Jouw puzzelrating</span><b>${this.prog.rating}</b>${delta}</div><div><span>Deze puzzel</span><b>${z.p.rating}</b> ${n === 1 ? '1 zet' : `${n} zetten`}</div></div>`));
    if (z.solved) body.append(h(`<p class="muted small"><a href="#/live?fen=${encodeURIComponent(z.start)}">Bekijk deze stelling op het live bord</a> met alle goede zetten.</p>`));
  }

  paintRound(body) {
    const r = this.round;
    if (!r.over) {
      body.append(h(`<div class="pz-round"><div class="pz-clock" id="pz-clock"></div><div class="pz-score"><b>${r.solved}</b> goed</div><div class="pz-lives" title="Nog ${r.lives} fouten over">${'♥'.repeat(r.lives)}<i>${'♥'.repeat(LIVES - r.lives)}</i></div></div>`));
      this.paintClock();
      body.append(this.coach(`<div class="head">${COLOR_NL[this.pz.color]} aan zet</div><div>${this.pz.msg ? esc(this.pz.msg.text) : 'Zoek de beste zet.'}</div>`));
      return;
    }
    const best = this.prog.best[r.minutes] || 0;
    body.append(this.coach(`<div class="head">${r.record ? 'Nieuw record!' : 'Klaar!'} ${r.solved} goed</div><div>${r.lives ? 'De tijd is om.' : `${LIVES} fouten gemaakt.`} ${r.record ? '' : `Je record bij ${r.minutes} minuten is ${best}.`}</div>`));
    body.append(this.actions([[`${ICON.retry} Nog een ronde`, () => { const { minutes } = r; const { root, list, prog } = this; this.destroy(); active = new PuzzleSession(root, list, prog, { minutes }); }, { cls: 'btn-green big-next' }]]));
    if (r.missed.length) {
      body.append(h('<div class="section-title">Hier ging het mis: oefen ze rustig</div>'));
      body.append(this.actions(r.missed.map((p, i) => [`${ICON.target} Puzzel ${i + 1} (${p.rating})`, () => { this.round = null; this.next(p); }])));
    }
  }
}
