// Puzzels op je eigen niveau: per thema of door elkaar, en een snelle ronde op tijd.
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { onDoc } from './cloud.js';
import { $, h, esc as escRaw, figHtml as esc, pieceIcons, waitPage, skeleton } from './util.js';
import { ICON } from './icons.js';
import { THEMES, mainTheme, readPuzzles, startRating, nextRating, pickPuzzle, roundRating } from '../lib/puzzles.js';
import { walkSteps, lineResult, moveSentence, whyNotMate, escapeMove, whyWrong, goalText, solvedText } from '../lib/walk.js';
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
let open = null; // de stand waar de puzzelpagina nu mee werkt
async function progress() {
  const p = store.setting('puzzles');
  const rating = p?.rating || startRating(await store.myRating());
  return (open = { n: 0, seen: [], themes: {}, best: {}, ...store.setting('puzzles'), rating });
}
onDoc(key => { if (key === 'puzzles' && open) Object.assign(open, store.setting('puzzles')); }); // ook op een ander apparaat geoefend

export async function puzzleData() {
  const [list, prog] = await Promise.all([puzzles(), progress()]);
  return { list, prog };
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

export class PuzzleSession extends BoardSession {
  constructor(root, list, prog, { theme = 'mix', minutes = 0, mix = null, easy = 0 }) {
    super(root, {
      title: minutes ? `Snelle ronde: ${minutes} minuten` : theme === 'mix' ? 'Puzzels' : `Puzzels: ${THEMES[theme].title}`,
      icon: ICON.target, back: '#/training/puzzels', mix,
    });
    this.list = list;
    this.prog = prog;
    this.theme = theme;
    this.easy = easy; // zoveel makkelijker dan je rating (opwarmen)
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
    this.walk = null;
    this.readAll = false;
    const r = this.round;
    const p = puzzle || pickPuzzle(this.list, r ? roundRating(this.prog.rating, r.solved) : this.prog.rating - this.easy, this.prog.seen);
    const seen = this.prog.seen.filter(id => id !== p.id);
    this.prog.seen = [...seen, p.id].slice(-SEEN_MAX);
    const chess = new Chess(p.fen);
    const color = chess.turn() === 'w' ? 'b' : 'w';
    const first = new Chess(p.fen);
    const intro = first.move(uciMove(p.moves[0])); // de zet van de tegenstander waar de puzzel mee begint
    this.pz = { start: first.fen(), intro, result: lineResult(first.fen(), p.moves.slice(1), color), p, chess, color, k: 0, again: !!puzzle, counted: false, clean: true, solved: false, msg: null, hint: 0, delta: 0, busy: true };
    this.setOrientation(color);
    this.update();
    this.showBoard();
    // de zet van de tegenstander laten zien, dan ben jij
    setTimeout(() => {
      if (my !== this.token) return;
      this.reply();
      this.pz.busy = false;
      this.update();
    }, r ? 350 : 700);
  }

  go() {
    if (!this.mix) return this.next(this.missed?.shift());
    this.token++;
    this.live.cancel();
    this.mix.next();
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
    if (z.busy || z.solved || this.walk || this.round?.over) return this.update();
    const want = z.p.moves[z.k];
    const before = z.chess.fen();
    const pawn = z.chess.get(orig)?.type === 'p' && /[18]$/.test(dest);
    let mv;
    try { mv = z.chess.move({ from: orig, to: dest, promotion: pawn ? (want.startsWith(orig + dest) && want[4]) || 'q' : undefined }); } catch { return this.update(); }
    playMove(mv.san);
    z.hint = 0;
    z.wrong = null;
    const uci = mv.from + mv.to + (mv.promotion || '');
    if (uci !== want && !z.chess.isCheckmate()) return this.wrong(before, uci, mv.san);
    z.k++;
    if (z.k >= z.p.moves.length || z.chess.isCheckmate()) return this.solved();
    z.msg = { ok: true, text: `Goed, ${mv.san} klopt!` };
    z.busy = true;
    this.update();
    const my = this.token;
    setTimeout(() => {
      if (my !== this.token) return;
      this.reply();
      const left = Math.ceil((z.p.moves.length - z.k) / 2);
      z.msg = { ok: true, text: `${z.msg.text} ${moveSentence(z.chess.history({ verbose: true }).at(-1), false)} Nog ${left} ${left === 1 ? 'zet' : 'zetten'}.` };
      z.busy = false;
      this.update();
    }, this.round ? 250 : 550);
  }

  wrong(fen, uci, san) {
    const z = this.pz;
    const r = this.round;
    z.clean = false;
    this.mix?.tried();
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
    const done = z.chess.history({ verbose: true }).slice(1).map(m => m.from + m.to + (m.promotion || ''));
    const after = z.chess.fen();
    const mv = z.chess.history({ verbose: true }).at(-1);
    // Bij mat in 1 is de reden meteen duidelijk, anders zoekt de engine het antwoord van de tegenstander
    const left = z.result.mate - (z.k - 1) / 2;
    const out = left === 1 && escapeMove(z.chess, mv);
    const wrong = { pos: done.length, ucis: out ? [...done, out] : null };
    z.wrong = wrong;
    z.msg = { ok: false, text: left === 1 ? whyNotMate(z.chess, mv) : `${san} is niet de goede zet. Even kijken waarom…` };
    z.busy = true;
    this.update();
    const my = this.token;
    if (left !== 1) this.refute(z, wrong, fen, uci, after, done);
    setTimeout(() => {
      if (my !== this.token) return;
      z.chess.undo();
      z.busy = false;
      this.update();
    }, 1000);
  }

  // Wat doet de tegenstander na een foute zet? Vult de uitleg aan zodra de engine het weet.
  async refute(z, wrong, fen, uci, after, done) {
    const res = await this.live.analyse(after, { depth: 14, multipv: 1, movetime: 900 }).catch(() => null);
    if (this.pz !== z || z.wrong !== wrong) return;
    const l = res?.lines?.[0];
    const pv = l?.pv?.slice(0, 5) || [];
    const mate = l?.mate !== undefined ? (z.color === 'w' ? l.mate : -l.mate) : 0;
    const goal = lineResult(fen, z.p.moves.slice(z.k), z.color);
    z.msg = { ok: false, text: pv.length ? whyWrong(fen, [uci, ...pv], z.color, { mate, goal }) : 'Kijk eerst naar alle schaakzetten, dan naar wat je kunt slaan, en dan naar wat je kunt aanvallen.' };
    if (pv.length) wrong.ucis = [...done, ...pv];
    this.update();
  }

  solved() {
    const z = this.pz;
    const r = this.round;
    this.count(z.clean);
    z.solved = true;
    this.mix?.done(z.clean);
    setTimeout(() => playSound('good'), 250);
    if (r) {
      r.solved++;
      this.update();
      const my = this.token;
      setTimeout(() => { if (my === this.token && !r.over) this.next(); }, 450);
      return;
    }
    this.update();
    const ucis = z.chess.history({ verbose: true }).slice(1).map(m => m.from + m.to + (m.promotion || ''));
    this.openWalk({
      ...this.solutionWalk(ucis), pos: ucis.length,
      note: { head: `${z.clean ? 'Goed, in één keer!' : 'Goed!'}${this.deltaHtml()}`, mood: 'ok', html: esc(`${solvedText(walkSteps(z.start, ucis, z.color), z.result)}\n${this.themeTip()}`.trim()).replaceAll('\n', '<br>') },
    });
  }

  themeTip() { return THEMES[mainTheme(this.pz.p.themes)]?.tip || ''; }
  deltaHtml() { const { delta } = this.pz; return delta ? ` <b class="pz-delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '+' : '−'}${Math.abs(delta)}</b>` : ''; }

  // De oplossing om na te spelen, met Volgende altijd onderin
  solutionWalk(ucis) {
    const z = this.pz;
    return {
      tabs: [{ label: 'Oplossing', fen: z.start, ucis, color: z.color, last: [z.intro.from, z.intro.to], intro: `${esc(moveSentence(z.intro, false))} Jij speelt ${COLOR_NL[z.color].toLowerCase()}: ${goalText(z.result, this.moveCount())}.`, end: z.result.mate ? '' : z.result.text }],
      small: [[ICON.retry, z.solved ? 'Opnieuw' : 'Zelf doen', () => (z.solved ? this.next(z.p) : this.closeWalk())]],
      main: ['Volgende', () => this.go(), { green: z.solved }],
    };
  }
  // Hoeveel zetten moet je vinden?
  moveCount() { return Math.ceil((this.pz.p.moves.length - 1) / 2); }

  hint() {
    const z = this.pz;
    const want = z.p.moves[z.k];
    z.hint++;
    z.clean = false;
    z.wrong = null;
    if (z.hint === 1) {
      const t = this.theme === 'mix' ? THEMES[mainTheme(z.p.themes)] : null;
      z.msg = { ok: null, text: `Hint: de goede zet doe je met je ${PIECE_NAME[z.chess.get(want.slice(0, 2)).type]} op ${want.slice(0, 2)} (blauw).${t ? ` ${t.tip}` : ''}` };
    } else z.msg = { ok: null, text: `Speel de zet van de groene pijl. ${walkSteps(z.chess.fen(), z.p.moves.slice(z.k), z.color)[0].text}` };
    this.update();
    this.showBoard();
  }

  // De oplossing: de goede zet komt meteen op het bord, daarna stap je zelf verder
  solution() {
    const z = this.pz;
    z.clean = false;
    z.hint = 0;
    z.wrong = null;
    this.mix?.tried();
    this.count(false);
    this.openWalk({ ...this.solutionWalk(z.p.moves.slice(1)), pos: z.k - 1 });
    this.walkTo(z.k); // meteen de goede zet spelen
  }

  showWrong() {
    const z = this.pz;
    this.openWalk({
      tabs: [{ label: 'Jouw zet', fen: z.start, ucis: z.wrong.ucis, color: z.color, end: z.result.mate ? 'Zo is het nog geen mat.' : lineResult(z.start, z.wrong.ucis, z.color, { engine: true }).text }],
      pos: z.wrong.pos, main: ['Probeer opnieuw', () => { z.wrong = null; z.msg = null; this.closeWalk(); }, { green: true }],
    });
  }

  render() { this.update(); }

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
    if (this.walk) { this.renderWalk(); const body = $('#pbody', this.root); body.innerHTML = ''; return this.stats(body); }
    this.syncBoard({
      fen: z.chess.fen(), lastMove: last && [last.from, last.to], shapes,
      movableColor: z.busy || z.solved ? undefined : z.color === 'w' ? 'white' : 'black',
    });
    this.bars();
    const body = $('#pbody', this.root);
    body.innerHTML = '';
    const hist = z.chess.history();
    this.strip(z.start, hist.slice(1), null, hist.length - 2);
    if (r) return this.paintRound(body);

    const n = this.moveCount();
    const goal = goalText(z.result, n);
    const goalHead = goal[0].toUpperCase() + goal.slice(1);
    if (z.msg) {
      let extra = null;
      if (z.wrong?.ucis) {
        extra = h('<div class="bestline"><span class="bl-moves">Zie je niet waarom?</span><button type="button" class="play-line">Bekijk op het bord</button></div>');
        $('button', extra).addEventListener('click', () => this.showWrong());
      }
      this.cloud({ head: z.msg.ok === false ? 'Nog niet goed' : goalHead, mood: z.msg.ok === false ? 'no' : z.msg.ok ? 'ok' : null, html: esc(z.msg.text), extra });
    } else {
      const tip = this.theme === 'mix' ? 'Kijk eerst wat die zet doet. Zoek dan naar een schaak, iets om te slaan of iets om aan te vallen.' : THEMES[this.theme].tip;
      this.cloud({ head: goalHead, html: `Jij speelt ${COLOR_NL[z.color].toLowerCase()}. ${esc(moveSentence(z.intro, false))} ${escRaw(tip)}` });
    }
    this.bar({
      small: [
        [ICON.bulb, z.hint ? 'Nog een hint' : 'Hint', () => this.hint(), { off: z.busy || z.hint > 1, on: z.hint > 0 }],
        [ICON.eye, 'Oplossing', () => this.solution(), { off: z.busy }],
      ],
      main: ['Overslaan', () => this.go()],
    });
    this.stats(body);
  }

  stats(body) {
    const z = this.pz;
    const n = this.moveCount();
    body.append(h(`<div class="pz-stats"><div><span>Jouw puzzelrating</span><b>${this.prog.rating}</b></div><div><span>Deze puzzel</span><b>${z.p.rating}</b> ${n === 1 ? '1 zet' : `${n} zetten`}</div></div>`));
    if (z.solved) body.append(h(`<p class="muted small"><a href="#/live?fen=${encodeURIComponent(z.start)}">Bekijk deze stelling op het live bord</a> met alle goede zetten.</p>`));
  }

  paintRound(body) {
    const r = this.round;
    const lives = `<span class="pz-lives" aria-label="Nog ${r.lives} fouten over">${'♥'.repeat(r.lives)}<i>${'♥'.repeat(LIVES - r.lives)}</i></span>`;
    if (!r.over) {
      const goal = goalText(this.pz.result, this.moveCount());
      this.cloud({ head: `<span class="pz-round"><span class="pz-clock" id="pz-clock"></span><span><b>${r.solved}</b> goed</span>${lives}</span>`,
        html: `<b>Jij speelt ${COLOR_NL[this.pz.color].toLowerCase()}: ${goal}.</b> ${this.pz.msg ? esc(this.pz.msg.text) : ''}` });
      this.paintClock();
      this.bar({ main: ['Ronde stoppen', () => this.endRound()] });
      return;
    }
    const best = this.prog.best[r.minutes] || 0;
    this.cloud({ head: `${r.record ? 'Nieuw record!' : 'Klaar!'} ${r.solved} goed`, mood: r.record ? 'ok' : null,
      html: `${r.lives ? 'De ronde is afgelopen.' : `Je maakte ${LIVES} fouten, dus de ronde is klaar.`}${r.record || !best ? '' : ` Je record bij ${r.minutes} minuten is ${best}.`}${r.missed.length ? ` ${r.missed.length === 1 ? 'Eén puzzel ging' : `${r.missed.length} puzzels gingen`} mis: met Fouten oefen je die rustig, met uitleg.` : ''}` });
    this.bar({
      small: r.missed.length ? [[ICON.target, 'Fouten', () => { this.missed = [...r.missed]; this.round = null; this.next(this.missed.shift()); }]] : [],
      main: ['Nog een ronde', () => { const { minutes } = r; const { root, list, prog } = this; this.destroy(); active = new PuzzleSession(root, list, prog, { minutes }); }, { green: true }],
    });
  }
}
