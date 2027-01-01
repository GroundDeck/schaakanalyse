// Een openingslijn of valletje oefenen op het bord. Nieuw: eerst met pijl en uitleg voordoen, daarna uit het hoofd.
// Aan het eind van een lijn: "Wat nu?", een paar plannen met pijlen. De lijnen staan in lib/repertoire.js.
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { $, h, figHtml as esc } from './util.js';
import { ICON } from './icons.js';
import { START_FEN, fenKey } from '../lib/game.js';
import { fmtEval, lineEval, winPct } from '../lib/review.js';
import { explainCandidate } from '../lib/explain-move.js';
import { levelForRating } from '../lib/bot.js';
import { opponentMove } from './opponent.js';
import { courseById, coursesOf, DEFAULT_COURSES, recordRun, dayNo } from '../lib/opening-trainer.js';
import { BoardSession } from './board-session.js';
import { arrow, uciMove } from './board-ui.js';
import { playSound, playMove } from './sound.js';

const COLOR = { w: 'Wit', b: 'Zwart' };
const REPLY_MS = 480;
export const openingProgress = () => store.setting('openings') || {};
// De openingen die je zelf oefent (ids). Te kiezen op de pagina van elke opening.
export const myOpenings = () => { const ids = coursesOf(store.setting('myOpenings')).map(c => c.id); return ids.length ? ids : DEFAULT_COURSES; };
export const myLines = (color = null) => coursesOf(myOpenings()).filter(c => !color || c.color === color).flatMap(c => c.lines);
const inDays = n => (n <= 0 ? 'straks nog een keer' : n === 1 ? 'morgen weer' : `over ${n} dagen weer`);

export class OpeningSession extends BoardSession {
  // teach = het voorbeeld tonen, ook als je de lijn al kent
  // next(vorige) geeft de volgende lijn (of null); mix = opwarmen of de training van vandaag
  constructor(root, item, { next = null, mix = null, brief = false, teach = undefined } = {}) {
    super(root, { title: '', icon: '', back: item.trap ? '#/openingen/valletjes' : `#/openingen/leer/${item.course}`, mix });
    this.pickNext = next;
    this.use(item, { brief, teach });
  }

  // item = een lijn uit een cursus of een valletje uit allTraps()
  // teach = eerst voordoen; brief = opwarmen: een nieuwe lijn alleen voordoen, dat is genoeg
  use(item, { teach = !item.trap && !openingProgress()[item.id], brief = false } = {}) {
    this.token++;
    this.walk = null;
    this.free = null; // zelf een zet voor de tegenpartij proberen
    this.item = item;
    if (!this.mix) this.back = item.trap ? '#/openingen/valletjes' : `#/openingen/leer/${item.course}`;
    this.teach = teach;
    this.brief = brief;
    this.pos = 0;
    this.miss = 0; // fouten in deze poging
    this.wrong = 0; // fouten bij deze zet
    this.hint = 0; // 0 geen, 1 het stuk, 2 de pijl
    this.helped = false;
    this.said = null; // uitleg bij de zet die je net goed deed
    this.over = null;
    const course = item.trap ? null : courseById(item.course);
    this.setTitle(item.trap ? 'Valletje' : course.title, ICON.book);
    const lead = item.trap ? item.leadMoves.at(-1) : null;
    this.base = lead ? lead.fen : START_FEN;
    this.fen = lead ? lead.before : START_FEN;
    this.last = null;
    this.cg.set({ animation: { enabled: false } });
    this.setOrientation(item.color);
    this.cg.set({ fen: this.fen, lastMove: undefined, check: false, movable: { color: undefined } });
    this.cg.set({ animation: { enabled: true } });
    if (lead) {
      // de laatste zet van de ander zie je gebeuren
      this.render();
      this.later(420, () => { this.fen = lead.fen; this.last = lead; playMove(lead.san); this.render(); });
    } else this.step();
    this.showBoard();
  }
  later(ms, fn) {
    const my = this.token;
    setTimeout(() => { if (this.token === my && this.root.isConnected) fn(); }, ms);
  }

  players() {
    const { color } = this.item;
    return { color, you: 'Jij', other: this.item.trap ? 'Tegenstander' : `Tegenstander (${COLOR[color === 'w' ? 'b' : 'w'].toLowerCase()})` };
  }

  get want() { return this.item.moves[this.pos] || null; }
  get myTurn() { return !this.over && this.want?.color === this.item.color; }

  // Is de ander aan zet, dan speelt die zelf
  step() {
    this.wrong = 0;
    this.hint = 0;
    if (!this.want) return this.finish();
    this.render();
    if (this.myTurn) return;
    this.later(REPLY_MS, () => { this.advance(); this.step(); });
  }
  advance() {
    const m = this.want;
    this.pos++;
    this.fen = m.fen;
    this.last = m;
    playMove(m.san);
  }

  onUserMove(from, to) {
    if (this.free) return this.freeMove(from, to);
    const m = this.want;
    if (!this.myTurn) return this.render();
    if (from + to === m.uci.slice(0, 4)) {
      this.said = m;
      this.mix?.tried();
      this.advance();
      return this.step();
    }
    let mv = null;
    try { mv = new Chess(this.fen).move({ from, to, promotion: 'q' }); } catch { return this.render(); }
    this.mix?.tried();
    this.wrong++;
    if (!this.teach) this.miss++;
    this.hint = this.teach ? 2 : Math.min(2, this.wrong);
    playSound('wrong');
    this.render(mv);
  }

  // Het voorbeeld (opnieuw) bekijken, vanaf de eerste zet
  showExample() { this.use(this.item, { teach: true }); }

  giveHint() {
    this.helped = true;
    this.mix?.tried();
    this.hint = Math.min(2, this.hint + 1);
    this.render();
  }

  // Boven de uitleg staat altijd welke opening en welke lijn dit is
  cloud(o) {
    super.cloud(o);
    const { item } = this;
    const total = Math.ceil(item.moves.length / 2);
    const where = item.trap ? `Valletje · ${item.title}` : `${courseById(item.course).title} · ${item.title}`;
    $('#cloud .bubble', this.root).prepend(h(`<div class="s-where"><span>${esc(where)}</span>${this.free || this.mix ? '' : `${Math.min(total, Math.floor(this.pos / 2) + 1)}/${total}`}</div>`));
    this.fit();
  }

  render(tried = null) {
    if (this.free) return this.renderFree();
    if (this.over) return this.renderEnd();
    const { item, teach, want } = this;
    const mine = this.myTurn;
    const shapes = [];
    if (mine && (teach || this.hint >= 2)) shapes.push(arrow(want.uci, 'best'));
    else if (mine && this.hint === 1) shapes.push({ orig: want.from, brush: 'hint' });
    this.syncBoard({ fen: this.fen, lastMove: this.last ? [this.last.from, this.last.to] : undefined, movableColor: mine && !(item.trap && !this.pos && this.fen !== this.base) ? (item.color === 'w' ? 'white' : 'black') : undefined, shapes });
    this.bars();

    const theirs = this.last && this.last.color !== item.color ? this.last : null;
    const said = theirs ? `<b>${COLOR[theirs.color]} speelt ${esc(theirs.san)}.</b> ${esc(theirs.note)}` : '';
    const ok = this.said && this.pos ? `<b>${esc(this.said.san)}</b>: ${esc(this.said.note)}` : '';
    if (tried) {
      const why = item.no?.[tried.san] || (item.trap ? 'Kijk nog eens goed wat de ander dreigt.' : 'Misschien kan het ook, maar in deze lijn spelen we iets anders.');
      this.cloud({ head: `Niet ${esc(tried.san)}`, mood: 'no', html: `${esc(why)} ${this.hint === 1 ? 'Zet het <b>omcirkelde stuk</b>.' : `Speel <b>${esc(want.san)}</b>. ${esc(want.note)}`}` });
    } else if (item.trap && !this.pos) {
      this.cloud({ head: esc(item.title), html: `${esc(item.ask)}${this.hint === 2 ? ` <b>${esc(want.san)}</b>: ${esc(want.note)}` : ''}` });
    } else if (!mine) {
      this.cloud({ head: this.said ? 'Goed zo' : esc(item.title), mood: this.said ? 'ok' : null, html: ok || `${COLOR[this.want.color]} begint.` });
    } else if (teach) {
      this.cloud({ head: `Speel ${esc(want.san)}`, html: `${esc(want.note)}${said ? `<div class="s-said">${said}</div>` : ''}` });
    } else {
      const what = this.hint === 2 ? `Speel <b>${esc(want.san)}</b>. ${esc(want.note)}` : this.hint ? 'Zet het <b>omcirkelde stuk</b>.' : '';
      const start = this.pos < 2 && !item.trap;
      let extra = null;
      if (start && !this.hint) {
        // weggeweest na het voorbeeld? Dan kun je het hier eerst nog eens zien
        extra = h('<div class="line-tabs"><button type="button">Bekijk eerst het voorbeeld</button></div>');
        $('button', extra).addEventListener('click', () => this.showExample());
      }
      this.cloud({ extra, head: start ? 'Jouw zet, uit je hoofd' : 'Wat speel je nu?', html: `${what ? `${what} ` : ''}${said || (what ? '' : esc(item.trap ? '' : item.title))}${ok && !what ? `<div class="s-said">${ok}</div>` : ''}` });
    }
    const before = item.trap ? item.leadMoves.map(m => m.san).slice(0, this.fen === this.base || this.pos ? undefined : -1) : [];
    const sans = [...before, ...item.moves.slice(0, this.pos).map(m => m.san)];
    this.strip(START_FEN, sans, null, sans.length - 1);
    if (!this.mix) this.side();
    const small = [];
    if (!teach) small.push([ICON.bulb, 'Hint', () => this.giveHint(), { off: !mine || this.hint >= 2 }]);
    if (!item.trap && !teach) small.push([ICON.eye, 'Voorbeeld', () => this.showExample()]);
    if (!this.mix) small.push([ICON.flip, 'Andere zet', () => this.tryOther(), { off: !mine || (!this.pos && !item.trap) }]);
    this.bar({ small, main: teach ? this.brief ? ['Overslaan', () => this.go()] : ['Uit je hoofd', () => this.use(item, { teach: false })] : ['Overslaan', () => this.go()] });
  }

  // Onder de zetten: welke lijn, en waar hij om draait
  side() {
    const { item } = this;
    const course = item.trap ? null : courseById(item.course);
    $('#pbody', this.root).replaceChildren(h(`<div class="op-about"><b>${esc(item.title)}</b><div class="muted">${esc(item.trap ? 'Een bekend valletje dat je vaak tegenkomt.' : course.intro)}</div></div>`));
  }

  finish() {
    const { item } = this;
    if (this.teach) {
      this.over = { teach: true };
      if (this.brief) this.mix.done(true);
      return this.renderEnd();
    }
    const clean = !this.miss && !this.helped;
    const prog = recordRun(openingProgress(), item.id, clean);
    store.setSetting('openings', prog);
    this.over = { clean, days: prog[item.id].due - dayNo(), plan: 0 };
    this.mix?.done(clean);
    playSound('good');
    this.renderEnd();
  }

  renderEnd() {
    const { item, over } = this;
    const last = [this.last.from, this.last.to];
    const sans = [...(item.trap ? item.leadMoves.map(m => m.san) : []), ...item.moves.map(m => m.san)];
    this.strip(START_FEN, sans, i => this.look(sans, i), sans.length - 1);
    this.bars();
    const next = [this.mix ? 'Volgende' : item.trap ? 'Volgend valletje' : 'Volgende lijn', () => this.go(), { green: true }];
    if (over.teach) {
      this.syncBoard({ fen: this.fen, lastMove: last });
      this.cloud({ head: 'Dat is de hele lijn', mood: 'ok', html: `${esc(this.last.note)} ${this.brief ? 'In de openingstrainer oefen je hem uit je hoofd.' : 'Speel hem nu nog een keer, zonder pijlen.'}` });
      if (this.brief) return this.bar({ main: next });
      return this.bar({ small: [[ICON.retry, 'Nog eens', () => this.use(item, { teach: true })]], main: ['Uit je hoofd', () => this.use(item, { teach: false }), { green: true }] });
    }
    const res = over.clean ? 'Foutloos!' : this.miss ? `Klaar, ${this.miss} keer mis.` : 'Klaar, met een hint.';
    const small = [[ICON.retry, 'Nog eens', () => this.use(item, { teach: false })]];
    if (!item.trap) small.push([ICON.eye, 'Voorbeeld', () => this.showExample()]);
    if (!this.mix) small.push([ICON.flip, 'Andere zet', () => this.tryOther()]);
    if (item.trap) {
      this.syncBoard({ fen: this.fen, lastMove: last });
      this.cloud({ head: res, mood: over.clean ? 'ok' : null, html: `${esc(item.win)}` });
    } else {
      const plan = item.plans[over.plan];
      this.syncBoard({ fen: this.fen, lastMove: last, shapes: plan.a.map(a => ({ orig: a.slice(0, 2), dest: a.slice(2, 4), brush: 'plan' })) });
      const tabs = h('<div class="line-tabs"></div>');
      item.plans.forEach((p, i) => {
        const b = h(`<button type="button" aria-pressed="${i === over.plan}">Plan ${i + 1}</button>`);
        b.addEventListener('click', () => { over.plan = i; this.renderEnd(); });
        tabs.append(b);
      });
      this.cloud({ head: `${res} Wat nu? <small>${inDays(over.days)}</small>`, mood: over.clean ? 'ok' : null, html: esc(plan.t), extra: tabs });
      if (!this.mix) this.side();
    }
    this.bar({ small, main: next });
  }

  // Tik op een zet in de lijst als de lijn klaar is: terugkijken met uitleg
  look(sans, i) {
    const all = [...(this.item.trap ? this.item.leadMoves : []), ...this.item.moves];
    const m = all[i];
    if (i === all.length - 1) return this.renderEnd();
    playMove(m.san);
    this.syncBoard({ fen: m.fen, lastMove: [m.from, m.to] });
    this.strip(START_FEN, sans, k => this.look(sans, k), i);
    this.cloud({ head: `${esc(m.san)} <small>${m.color === this.item.color ? 'jij' : 'tegenstander'}</small>`, html: esc(m.note || (i < all.length - this.item.moves.length ? 'Zo komt deze stelling op het bord.' : `${COLOR[m.color]} speelt een gewone zet.`)) });
  }

  // ---------- wat als de ander iets anders doet? ----------
  // Je doet zelf een zet voor de tegenpartij, en ziet dan wat jouw beste antwoord is. Daarna kun je zo doorspelen.
  tryOther() {
    this.token++;
    const all = [...(this.item.trap ? this.item.leadMoves : []), ...this.item.moves];
    const at = all.findIndex(m => m.fen === this.fen);
    const theirs = at >= 0 && all[at].color !== this.item.color; // de ander zette net: die zet gaat terug
    const base = theirs ? at : at + 1;
    this.free = { line: all.slice(0, base), was: theirs ? all[at] : null, chess: new Chess(theirs ? all[at].before : this.fen), best: new Map() };
    this.render();
    this.showBoard();
  }
  stopFree() {
    this.token++;
    this.free = null;
    this.render();
    if (!this.over && !this.myTurn) this.step();
  }
  freeMove(from, to) {
    const { chess } = this.free;
    let mv;
    try { mv = chess.move({ from, to, promotion: 'q' }); } catch { return this.render(); }
    this.afterFree(mv);
  }
  afterFree(mv) {
    playMove(mv.san);
    this.token++;
    this.render();
    if (mv.color !== this.item.color) this.findBest();
  }
  // De beste zet voor jou in de stelling op het bord: uit je opening als die hem kent, anders van Stockfish
  async findBest() {
    const { chess, best } = this.free;
    const fen = chess.fen();
    const my = this.token;
    if (best.has(fen) || chess.isGameOver()) return;
    const res = await this.live.analyse(fen, { depth: 16, multipv: 2, movetime: 1500 }).catch(() => null);
    if (!res?.lines?.length) return;
    const book = this.item.trap ? null : courseById(this.item.course).book.get(fenKey(fen));
    const san = u => new Chess(fen).move(uciMove(u)).san;
    const top = res.lines[0];
    const wp = l => (this.item.color === 'w' ? winPct(lineEval(l)) : 100 - winPct(lineEval(l)));
    const why = book?.note || explainCandidate(fen, top.uci, { pv: top.pv, mate: top.mate, cp: top.cp, opening: true }).main || '';
    best.set(fen, {
      uci: book?.uci || top.uci, san: book?.san || san(top.uci), why, book: !!book, ev: fmtEval(lineEval(top)),
      also: !book && res.lines[1] && wp(top) - wp(res.lines[1]) < 3 ? san(res.lines[1].uci) : null,
    });
    if (this.free && my === this.token) this.render();
  }
  async computerMove() {
    const { chess, line } = this.free;
    const my = ++this.token;
    this.free.busy = true;
    this.render();
    const fens = [START_FEN, ...line.map(m => m.fen)];
    const mine = chess.history({ verbose: true });
    const r = await opponentMove(() => this.def(), [...fens, ...mine.map(m => m.after)], levelForRating(1100)).catch(() => null);
    if (!this.free || my !== this.token) return;
    this.free.busy = false;
    if (r) this.afterFree(chess.move(uciMove(r.uci))); else this.render();
  }
  undoFree() {
    const { chess } = this.free;
    this.token++;
    chess.undo();
    playSound('move');
    this.render();
    if (chess.turn() === this.item.color) this.findBest();
  }
  renderFree() {
    const { item, free } = this;
    const { chess, line } = free;
    const mine = chess.turn() === item.color;
    const other = COLOR[item.color === 'w' ? 'b' : 'w'].toLowerCase();
    const hist = chess.history({ verbose: true });
    const last = hist.at(-1) || (line.at(-1) && { from: line.at(-1).from, to: line.at(-1).to });
    const best = mine ? free.best.get(chess.fen()) : null;
    const over = chess.isGameOver();
    this.syncBoard({ fen: chess.fen(), lastMove: last && [last.from, last.to], movableColor: over || free.busy ? undefined : chess.turn() === 'w' ? 'white' : 'black', shapes: best ? [arrow(best.uci, 'best')] : [] });
    this.bars();
    if (over) this.cloud({ head: chess.isCheckmate() ? 'Schaakmat' : 'Remise', html: 'Zet terug of ga terug naar de lijn.' });
    else if (free.busy) this.cloud({ head: 'De tegenpartij denkt na', html: '<span class="spin"></span>' });
    else if (!mine) this.cloud({ head: `Zet nu zelf een stuk van ${other}`, html: hist.length ? 'Wat zou je tegenstander nu doen? Je kunt de computer ook laten zetten.' : `${free.was ? `In deze lijn speelt ${other} hier <b>${esc(free.was.san)}</b>. ` : ''}Doe een andere zet, dan laat ik zien wat jouw beste antwoord is.` });
    else if (!best) this.cloud({ head: `En na ${esc(last.san)}?`, html: '<span class="spin"></span> Ik zoek je beste zet…' });
    else this.cloud({ head: `Na ${esc(last.san)} speel je ${esc(best.san)}`, mood: 'ok', html: `${best.book ? 'Dit zit ook in je opening. ' : ''}${esc(best.why)}${best.also ? ` <b>${esc(best.also)}</b> is ongeveer even goed.` : ''} <small>Stand: ${best.ev}</small>` });
    const sans = [...line.map(m => m.san), ...hist.map(m => m.san)];
    this.strip(START_FEN, sans, null, sans.length - 1);
    this.bar({
      small: [[ICON.undo, 'Zet terug', () => this.undoFree(), { off: !hist.length || free.busy }], [ICON.bot, 'Computer', () => this.computerMove(), { off: mine || over || free.busy }]],
      main: ['Terug naar de lijn', () => this.stopFree(), { green: !!best }],
    });
  }

  go() {
    this.token++;
    if (this.mix) return this.mix.next();
    const n = this.pickNext?.(this.item);
    if (n) this.use(n); else location.hash = this.back;
  }
}
