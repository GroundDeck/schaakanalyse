// Spelen met de coach: een hele partij tegen de computer, met bij elke zet uitleg en een waarschuwing als het misgaat.
// Na jouw zet kijkt de coach eerst (zelfde beoordeling als in de analyse), daarna speelt de computer.
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { $, h, esc as escRaw, figHtml as esc, sanWords, waitPage } from './util.js';
import { ICON, clsIcon } from './icons.js';
import { buildGame, PIECE_NAME, START_FEN } from '../lib/game.js';
import { lineResult, moveSentence, quietLine } from '../lib/walk.js';
import { reviewGame, fenAt, CLS } from '../lib/review.js';
import { hanging, flipTurn } from '../lib/exchange.js';
import { joinNl, mateInOne } from '../lib/move-ideas.js';
import { levelById, levelForRating, levelOptions } from '../lib/bot.js';
import { opponentMove, fensOf, warmOpponent } from './opponent.js';
import { BoardSession } from './board-session.js';
import { uciMove, arrow, clsBadge, hexA } from './board-ui.js';
import { openPractice, playOverText } from './practice.js';
import { playSound, playMove } from './sound.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const SERIOUS = ['mistake', 'miss', 'blunder']; // hier stopt de coach de partij even
const WEAK = ['inaccuracy', ...SERIOUS];

// De uitleg zonder de betere zet te verklappen: eerst zelf zoeken
const bare = m => m.text
  .replace(/ (?:Beter(?: voor .+?)? was|Nog sterker was) .*$/, '')
  .replace(/Met [^()]*? kon je materiaal winnen(?: \([^)]*\))?\./, 'Je kon hier materiaal winnen.')
  .replace(/ stond onbeschermd: met .+? gratis\./, ' stond onbeschermd.')
  .replace(/(direct mat geven) met [^ ,!]+/, '$1')
  .replace(/(een gedwongen mat in \d+): .*$/, '$1.');

let active = null;
export function cleanupCoach() {
  active?.destroy();
  active = null;
}

export async function renderCoach(root) {
  const current = waitPage(root, '<div class="home"><h1>Speel met de coach</h1><div class="muted">Laden…</div></div>');
  const [rating, openings] = await Promise.all([store.myRating(), store.openings().catch(() => null)]);
  if (!current()) return; // intussen al naar een andere pagina
  const saved = store.setting('coachGame');
  if (saved?.ucis?.length) active = new CoachGame(root, { rating, openings, ...saved });
  else renderSetup(root, rating, openings);
}

function renderSetup(root, rating, openings) {
  const near = levelForRating(rating);
  root.innerHTML = `<div class="home">
    <h1>Speel met de coach</h1>
    <div class="muted">Een partij tegen de computer. De coach vertelt bij elke zet wat hij doet, en houdt je tegen als je iets weggeeft.</div>
    <div class="card co-setup">
      <div><div class="section-title">Jouw kleur</div><div class="co-colors">
        ${[['w', 'Wit'], ['b', 'Zwart'], ['', 'Verrassing']].map(([v, t], i) => `<label><input type="radio" name="co-color" value="${v}" ${i ? '' : 'checked'}><span>${v ? `<i class="colordot ${v}"></i>` : ''}${t}</span></label>`).join('')}</div></div>
      <label class="co-level"><span class="section-title">Niveau van de computer</span><select id="co-level">${levelOptions(near.id, { [rating ? near.id : '']: ' (jouw niveau)' })}</select><small class="muted">Tot en met ~1500 maakt hij de zetten en de fouten die mensen op dat niveau ook echt maken.</small></label>
      <label class="check"><input type="checkbox" id="co-warn" ${store.setting('coachWarn') ? 'checked' : ''}> Waarschuw me als er iets misgaat of een stuk in gevaar is</label>
      <button class="btn btn-green big-next" id="co-start">Start partij</button>
    </div></div>`;
  $('#co-start', root).addEventListener('click', () => {
    store.setSetting('coachWarn', $('#co-warn', root).checked);
    const color = $('input[name=co-color]:checked', root).value || (Math.random() < 0.5 ? 'w' : 'b');
    active = new CoachGame(root, { rating, openings, color, level: $('#co-level', root).value });
  });
}

class CoachGame extends BoardSession {
  constructor(root, { rating, openings, color, level, ucis = [], positions = {} }) {
    super(root, { title: 'Speel met de coach', icon: ICON.bot });
    this.rating = rating;
    this.openings = openings;
    this.color = color;
    this.level = levelById(level);
    warmOpponent(this.level);
    this.positions = positions; // per stelling de beste zetten volgens de engine
    this.chess = new Chess();
    for (const u of ucis) this.chess.move(uciMove(u));
    this.setOrientation(color);
    for (const [fen, res] of Object.entries(positions)) this.standing.learn(fen, res);
    this.resume();
  }

  players() { return { color: this.color, you: store.setting('user') || 'Jij', other: `Computer (${this.level.label})` }; }
  get warn() { return store.setting('coachWarn'); }
  moves() { return this.chess.history({ verbose: true }); }
  myTurn() { return this.chess.turn() === this.color; }

  // Verder vanaf de stelling op het bord (nieuwe partij, herladen of een zet teruggenomen)
  async resume() {
    const my = ++this.token;
    this.live.cancel();
    this.state = 'play'; // play = jij bent, check = coach kijkt, warn = coach houdt je tegen, bot = computer denkt, over
    this.walk = null;
    this.hint = null;
    this.judge();
    this.update();
    if (this.chess.isGameOver()) return this.finish();
    if (!this.myTurn()) return this.botMove();
    await this.look(this.chess.fen()).catch(() => {});
    if (my !== this.token) return;
    this.judge();
    this.update();
  }

  save() {
    const fens = new Set(this.moves().flatMap(m => [m.before, m.after]));
    const positions = Object.fromEntries(Object.entries(this.positions).filter(([f]) => fens.has(f)));
    store.setSetting('coachGame', this.chess.history().length && !this.chess.isGameOver()
      ? { color: this.color, level: this.level.id, ucis: this.moves().map(m => m.from + m.to + (m.promotion || '')), positions } : null);
  }

  // De beste zetten in een stelling. Eén zoektocht tegelijk: een nieuwe wacht op de vorige.
  look(fen) {
    const run = async () => {
      if (this.positions[fen] || new Chess(fen).isGameOver()) return;
      const res = await this.live.analyse(fen, { depth: 14, multipv: 2, movetime: 1300 });
      if (res?.lines?.length) this.positions[fen] = { depth: res.depth, lines: res.lines.map(l => ({ ...l, pv: l.pv.slice(0, 10) })) };
    };
    this.looking = (this.looking || Promise.resolve()).then(run, run);
    return this.looking;
  }

  // Beoordeel de partij tot nu toe
  judge() {
    const game = buildGame(START_FEN, this.moves());
    this.review = null;
    const need = game.moves.length;
    const positions = game.states.map((_, i) => this.positions[fenAt(game, i)]);
    if (need && positions.slice(0, need).every(Boolean) && (positions[need] || this.chess.isGameOver())) {
      this.review = reviewGame(game, positions, { openings: this.openings, playerColor: this.color, ratings: { [this.color]: this.rating } });
    }
  }
  // De laatste beoordeelde zet van een kleur
  lastOf(color) { return this.review?.moves.findLast(m => m.color === color) || null; }

  async onUserMove(from, to) {
    if (this.state !== 'play' || !this.myTurn()) return this.update();
    const promotion = this.chess.get(from)?.type === 'p' && /[18]$/.test(to) ? 'q' : undefined;
    const before = this.chess.fen();
    let mv;
    try { mv = this.chess.move({ from, to, promotion }); } catch { return this.update(); }
    playMove(mv.san);
    this.hint = null;
    this.state = 'check';
    const my = ++this.token;
    this.update();
    try {
      await this.look(before);
      await this.look(mv.after);
    } catch (e) { console.warn('Zet niet beoordeeld', e); }
    if (my !== this.token) return;
    this.judge();
    this.save();
    if (this.chess.isGameOver()) return this.finish();
    if (this.warn && SERIOUS.includes(this.lastOf(this.color)?.cls)) {
      this.state = 'warn';
      playSound('wrong');
      return this.update();
    }
    this.botMove();
  }

  async botMove() {
    this.showBoard();
    const my = ++this.token;
    this.state = 'bot';
    this.walk = null;
    this.update();
    const t0 = performance.now();
    const fen = this.chess.fen();
    let uci = null;
    try { uci = (await opponentMove(() => this.def(), fensOf(this.chess), this.level))?.uci; } catch (e) { console.warn('Computerzet mislukt', e); }
    await this.look(fen).catch(() => {}); // meestal al bekend
    await sleep(Math.max(0, 700 - (performance.now() - t0)));
    if (my !== this.token) return;
    if (uci) playMove(this.chess.move(uciMove(uci)).san);
    this.save();
    if (this.chess.isGameOver()) { this.judge(); return this.finish(); }
    this.state = 'play';
    this.update();
    await this.look(this.chess.fen()).catch(() => {});
    if (my !== this.token) return;
    this.judge();
    this.update();
  }

  finish() {
    this.state = 'over';
    this.save();
    if (!this.chess.isCheckmate()) playSound('end');
    this.update();
  }

  // Terug naar de laatste keer dat jij aan zet was
  undo() {
    this.chess.undo();
    while (this.moves().length && !this.myTurn()) this.chess.undo();
    playSound('move');
    this.save();
    this.showBoard();
    this.resume();
  }

  async showHint() {
    const my = this.token;
    await this.look(this.chess.fen()).catch(() => {});
    if (my !== this.token) return;
    const uci = this.positions[this.chess.fen()]?.lines[0]?.uci;
    if (uci) this.hint = { uci, step: (this.hint?.step || 0) + 1 };
    this.update();
    this.showBoard();
  }

  render() { this.update(); }

  // Waarom ging het mis, en wat was beter? Zelf doorheen stappen.
  showWhy(mine) {
    const { before } = this.moves().at(-1);
    const best = this.positions[before]?.lines[0]?.pv || [];
    const tab = (label, ucis, end, why = '') => ({ label, fen: before, ucis, color: this.color, end, why });
    const bad = mine.show.line.length > 1 ? mine.show.line : [mine.uci];
    this.openWalk({
      tabs: [tab('Jouw zet', bad, lineResult(before, bad, this.color, { engine: true }).text), tab('Beter was', quietLine(before, best), '', mine.bestWhy || '')],
      pos: 1, small: [[ICON.next, 'Doorspelen', () => this.botMove()]],
      main: [`${ICON.prev} Zet terug`, () => this.undo(), { green: true }],
    });
  }
  // De partij tot nu toe naspelen
  showGame(pos) {
    this.openWalk({
      tabs: [{ label: 'Jullie partij', fen: START_FEN, ucis: this.moves().map(m => m.from + m.to + (m.promotion || '')), color: this.color }],
      pos, main: ['Verder spelen', () => this.closeWalk(), { green: true }],
    });
  }

  newGame() {
    store.setSetting('coachGame', null);
    const { root, rating, openings } = this;
    cleanupCoach();
    renderSetup(root, rating, openings);
  }

  // Wat staat er nu in gevaar? { text, squares, arrows } of null
  danger() {
    const fen = this.chess.fen();
    if (this.state !== 'play' || !this.warn || this.chess.inCheck()) return null;
    const mate = mateInOne(flipTurn(fen));
    if (mate) return { text: `Pas op: de computer dreigt mat met ${mate.san}. Zoek een zet die dat stopt.`, squares: [[mate.to, 'target']], arrows: [{ orig: mate.from, dest: mate.to, brush: 'bad' }] };
    const loose = hanging(fen, this.color).filter(p => p.type !== 'p').slice(0, 2);
    if (!loose.length) return null;
    return {
      text: `Let op: ${joinNl(loose.map(p => `je ${PIECE_NAME[p.type]} op ${p.square}`))} ${loose.length > 1 ? 'kunnen' : 'kan'} geslagen worden. Zet ${loose.length > 1 ? 'ze' : loose[0].type === 'n' ? 'het' : loose[0].type === 'q' ? 'haar' : 'hem'} weg, dek, of doe iets sterkers.`,
      squares: loose.map(p => [p.square, 'target']), arrows: [],
    };
  }

  update() {
    if (this.walk) return this.renderWalk();
    const { state } = this;
    const last = this.moves().at(-1);
    const mine = this.lastOf(this.color);
    const theirs = this.lastOf(this.color === 'w' ? 'b' : 'w');
    const danger = this.danger();
    const shapes = [];
    let squares = [];
    let badge = null; // icoontje op het veld van de zet die nu besproken wordt
    if (state === 'warn') {
      squares = mine.show.squares;
      shapes.push(...mine.show.arrows);
      badge = mine;
    } else if (state === 'play' || state === 'over') {
      if (danger) { squares = danger.squares; shapes.push(...danger.arrows); }
      else if (theirs && !WEAK.includes(theirs.cls) && theirs.uci === last?.from + last?.to + (last?.promotion || '')) { squares = theirs.show.squares; shapes.push(...theirs.show.arrows); }
      if (this.hint) shapes.push(this.hint.step > 1 ? arrow(this.hint.uci, 'best') : { orig: this.hint.uci.slice(0, 2), brush: 'hint' });
    }
    const holder = $('#bholder', this.root);
    $('#ov', holder).replaceChildren(...(badge ? [clsBadge(badge.cls, badge.to, this.orientation)] : []));
    holder.style.setProperty('--lm', badge ? hexA(CLS[badge.cls].color, 0.55) : 'rgba(255, 255, 51, 0.45)');
    this.syncBoard({
      fen: this.chess.fen(), lastMove: last && [last.from, last.to], shapes, squares,
      movableColor: state === 'play' ? (this.color === 'w' ? 'white' : 'black') : undefined,
    });
    this.panel({ mine, theirs, danger, last });
  }

  flip() { super.flip(); if (!this.walk) this.update(); }

  // Eén besproken zet: { head, icon, html }
  about(m, text) {
    return { icon: clsIcon(m.cls, 24), head: `<span title="${escRaw(sanWords(m.san))}">${m.color === this.color ? 'Jij' : 'Computer'}: ${esc(m.san)} · ${CLS[m.cls].label}</span>`, html: esc(text) };
  }

  panel({ mine, theirs, danger, last }) {
    const body = $('#pbody', this.root);
    body.innerHTML = '';
    const { state } = this;
    const n = this.moves().length;
    const undo = [`${ICON.prev} Zet terug`, () => this.undo(), { off: !this.moves().some(m => m.color === this.color) }];
    this.strip(START_FEN, this.chess.history(), i => { if (state === 'play' || state === 'over') this.showGame(i + 1); }, n - 1);
    const warn = h(`<label class="check co-warn"><input type="checkbox" ${this.warn ? 'checked' : ''}> Waarschuwingen</label>`);
    $('input', warn).addEventListener('change', e => { store.setSetting('coachWarn', e.target.checked); this.update(); });
    body.append(this.actions([[`${ICON.retry} Nieuwe partij`, () => this.newGame()]]), warn);

    if (state === 'over') {
      const acc = this.review?.summary?.[this.color]?.accuracy;
      this.cloud({ head: escRaw(playOverText(this.chess, this.color)), html: `${acc != null ? `Je nauwkeurigheid was ${acc.toFixed(1).replace('.', ',')}%. ` : ''}Bekijk de partij in de analyse om te zien waar je punten liet liggen.` });
      this.bar({
        small: [[ICON.retry, 'Nieuwe', () => this.newGame()], [ICON.undo, 'Zet terug', () => this.undo()]],
        main: ['Analyseer', () => openPractice({ startFen: START_FEN, moves: this.moves(), userColor: this.color, level: this.level }), { green: true }],
      });
      return;
    }
    if (state === 'warn') {
      this.cloud({ ...this.about(mine, bare(mine)) });
      this.bar({
        small: [[ICON.eye, 'Laat zien', () => this.showWhy(mine)], [ICON.next, 'Doorspelen', () => this.botMove()]],
        main: [undo[0], undo[1], { green: true }],
      });
      return;
    }

    // Eerst waar je nu iets mee moet: gevaar of een hint, dan de zet van de computer, dan jouw vorige zet
    const wait = { check: 'De coach bekijkt je zet…', bot: 'De computer denkt na…' }[state];
    const items = [];
    if (this.hint) {
      const from = this.hint.uci.slice(0, 2);
      items.push(this.hint.step > 1 ? { head: 'Hint', html: 'De groene pijl is de beste zet.' } : { head: 'Hint', html: `Kijk eens wat je kunt met je ${PIECE_NAME[this.chess.get(from)?.type]} op ${from} (blauw).` });
    }
    if (danger) items.push({ head: 'Let op!', mood: 'no', html: esc(danger.text) });
    if (wait) items.push({ head: `<span class="spin"></span> ${wait}`, html: '' });
    if (state === 'play' && last && last.color !== this.color) {
      const judged = theirs?.ply === n;
      if (!judged) items.push({ head: `Computer: ${esc(last.san)}`, html: `${esc(moveSentence(last, false).replace(/^Je tegenstander/, 'De computer'))} Jij bent aan zet.` });
      else items.push(this.about(theirs, WEAK.includes(theirs.cls) ? 'Dat was niet de beste zet van de computer. Zie jij hoe je daarvan profiteert?' : bare(theirs)));
    }
    if (mine && state !== 'check') items.push(this.about(mine, bare(mine)));
    if (!n) items.push({ head: `Jij speelt ${this.color === 'w' ? 'wit' : 'zwart'}`, html: wait || 'Begin met een pion in het midden, zoals e4 of d4. Zo krijgen je lopers en dame ruimte.' });
    const [first, ...rest] = items;
    this.cloud({ ...(first || { head: 'Jij bent aan zet' }), html: [first?.html, ...rest.map(x => `<div class="s-also"><b>${x.icon || ''}${x.head}</b><br>${x.html}</div>`)].filter(Boolean).join('') });
    this.bar({
      small: [[ICON.bulb, 'Hint', () => this.showHint(), { off: state !== 'play' || this.hint?.step > 1, on: !!this.hint }]],
      main: undo,
    });
  }
}
