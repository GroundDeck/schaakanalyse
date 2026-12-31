// Oefeningen door elkaar: de training van vandaag (Daily), opwarmen voor je potje (WarmUp) en de momenten uit één partij (GameSet).
// Wat er komt kiest pickNext(), oefenen doen Session (basis en eigen partijen), PuzzleSession en OpeningSession. Mix wisselt ertussen,
// houdt bij wat goed ging en tekent de teller in de tekstwolk.
import * as store from './store.js';
import { $, h, esc, pieceIcons } from './util.js';
import { ICON, clsIcon } from './icons.js';
import { moduleById, gameMoments } from '../lib/training.js';
import { GOAL, today, addDone, streak, week, nextExercise } from '../lib/daily.js';
import { Session } from './training-session.js';
import { PuzzleSession, puzzleData } from './puzzle-page.js';
import { OpeningSession, openingProgress } from './opening-session.js';
import { allCourses, countReplies, pickLine } from '../lib/opening-trainer.js';

const titleOf = id => ({ puzzels: 'Puzzels', opening: 'Je opening' })[id] || moduleById(id).title;

class Mix {
  constructor(root) {
    this.root = root;
    this.back = '#/training'; // waar Stoppen heen gaat
    this.sessions = {};
    this.cur = null; // { id, tried, counted }
    this.puzzles = null;
    if (store.IS_SERVER) window.__mix = this; // alleen lokaal: handig bij testen
  }
  // Puzzels ophalen mislukt? Dan zonder.
  async loadPuzzles() { this.puzzles = await puzzleData().catch(() => null); }
  destroy() {
    this.dead = true;
    for (const s of Object.values(this.sessions)) s.destroy();
  }

  // Volgende oefening (ook na overslaan)
  next() {
    const c = this.cur;
    if (c && !c.counted && c.tried) this.done(false); // oplossing bekeken telt als gedaan, niet als goed
    const t = this.pickNext(c && !c.counted ? c.id : null);
    if (t) this.play(t); else this.finish();
  }
  // task: { id: onderdeel, list: de oefeningen daarvan } of { id: 'opening', line, brief }
  play({ id, list = [], easy = 0, line = null, brief = false }) {
    this.cur = { id, tried: false, counted: false };
    const kind = { puzzels: 'puzzle', opening: 'opening' }[id] || 'own';
    const s = this.sessions[kind];
    const host = s?.root || h('<div class="mix-host"></div>');
    this.root.replaceChildren(host);
    if (s) s.cg.redrawAll(); // het bord was even weg: maten opnieuw bepalen
    if (kind === 'own') {
      if (s) s.use(moduleById(id), list); else this.sessions.own = new Session(host, moduleById(id), list, this);
    } else if (kind === 'opening') {
      if (s) s.use(line, { brief }); else this.sessions.opening = new OpeningSession(host, line, { mix: this, brief });
    } else if (s) { s.easy = easy; s.next(); } else this.sessions.puzzle = new PuzzleSession(host, this.puzzles.list, this.puzzles.prog, { mix: this, easy });
  }

  // Vanuit de oefening: geprobeerd, en opgelost (ok = in één keer, zonder hulp)
  tried() { if (this.cur) this.cur.tried = true; }
  done(ok) {
    if (!this.cur || this.cur.counted) return;
    this.cur.counted = true;
    this.count(this.cur.id, ok);
  }

  // Teller en balkje in de tekstwolk. round() = { at, size, ok: [1/0 van wat gedaan is] }
  mark(bubble) {
    if (this.resting) return;
    const { at, size, ok } = this.round();
    bubble.prepend(h(`<div class="day-bar">${Array.from({ length: size }, (_, i) => `<i class="${i < ok.length ? (ok[i] ? 'ok' : 'did') : i === at ? 'cur' : ''}"></i>`).join('')}</div>`));
    $('.head', bubble)?.append(h(`<span class="day-n">${at + 1}/${size}</span>`));
  }

  // Slot van een reeks, op het bord van de laatste oefening
  rest({ head, html, rows, main }) {
    const s = Object.values(this.sessions).find(x => x.root.isConnected);
    s.token++;
    s.live.cancel();
    s.walk = null;
    s.cg.set({ movable: { color: undefined } });
    s.cg.setAutoShapes([]);
    this.resting = true;
    s.cloud({ head, html, mood: 'ok' });
    this.resting = false;
    s.strip('8/8/8/8/8/8/8/8 w - - 0 1', []);
    $('#pbody', s.root).replaceChildren(h(`<div class="day-sum">${rows.map(([title, ok, n]) => `<div>${clsIcon(ok === n ? 'good' : ok ? 'excellent' : 'miss', 20)}<span>${esc(title)}</span><b>${ok} van ${n}</b></div>`).join('')}</div>`));
    s.bar({ main });
    s.showBoard();
  }
  // Per onderdeel: [titel, goed, totaal]
  tally(ids, oks) {
    const per = new Map();
    ids.forEach((id, i) => { const x = per.get(id) || [titleOf(id), 0, 0]; per.set(id, [x[0], x[1] + oks[i], x[2] + 1]); });
    return [...per.values()];
  }
}

// Welke openingslijn? color = met wit of met zwart, known = alleen lijnen die je al eens oefende (als die er zijn)
function pickOpening(analyses, { color = null, known = false } = {}) {
  const prog = openingProgress();
  const lines = allCourses().filter(c => !color || c.color === color).flatMap(c => c.lines);
  const seen = known ? lines.filter(l => prog[l.id]) : [];
  return pickLine(seen.length ? seen : lines, prog, { counts: countReplies(analyses) });
}

// ---------- training van vandaag ----------
export const dailyState = () => today(store.setting('daily'));

export class Daily extends Mix {
  // data = { puzzles } uit je eigen partijen, recs = aanbevelingen uit recommend()
  constructor(root, data, recs) {
    super(root);
    this.data = data;
    this.recs = [...recs, { id: 'puzzels', score: 0.9 }].sort((a, b) => b.score - a.score);
    this.state = dailyState();
    this.loadPuzzles().then(() => { if (!this.dead) this.next(); });
  }
  // Hoeveel zijn er nog? De basisoefeningen raken nooit op.
  left(id) {
    if (id === 'puzzels') return this.puzzles ? Infinity : 0;
    if (id === 'opening') return 1;
    return ['endgame', 'drill'].includes(moduleById(id).kind) ? Infinity : this.data.puzzles[id]?.length || 0;
  }
  pickNext(avoid) {
    const { ids } = this.state;
    if (ids.length && ids.length % GOAL === 0 && this.cur?.counted) return null;
    const id = nextExercise({ recs: this.recs, left: x => this.left(x), ids, avoid });
    return id === 'opening' ? { id, line: pickOpening(this.data.analyses) } : { id, list: this.data.puzzles[id] };
  }
  count(id, ok) {
    this.state = addDone(dailyState(), id, ok);
    store.setSetting('daily', this.state);
  }
  round() {
    const done = this.state.ids.length - (this.cur?.counted ? 1 : 0);
    const base = Math.floor(done / GOAL) * GOAL;
    return { at: done - base, size: GOAL, ok: this.state.ok.slice(base) };
  }
  finish() {
    const oks = this.state.ok.slice(-GOAL);
    const rows = this.tally(this.state.ids.slice(-GOAL), oks);
    const hard = rows.filter(([, ok, n]) => ok < n).sort((a, b) => a[1] / a[2] - b[1] / b[2])[0];
    const row = streak(this.state);
    this.rest({
      head: this.state.ids.length === GOAL ? 'Klaar voor vandaag!' : 'Weer tien gedaan!',
      html: `<b>${oks.reduce((a, b) => a + b, 0)} van de ${GOAL}</b> in één keer goed.${hard ? ` Het lastigst was <b>${esc(hard[0])}</b>.` : ''}${row > 1 ? ` Je traint nu <b>${row} dagen op rij</b>.` : ''} Morgen staan er weer tien nieuwe klaar.`,
      rows, main: [`Nog ${GOAL}`, () => { this.cur = null; this.next(); }, { green: true }],
    });
  }
}

// ---------- opwarmen voor je gaat spelen: een minuut of drie ----------
const WARM = ['puzzels', 'puzzels', 'puzzels', 'w', 'puzzels', 'puzzels', 'b'];
const WARM_EASY = [350, 300, 250, 0, 200, 150]; // zoveel makkelijker dan je puzzelrating: succes telt nu meer dan leren
// Eén ding om dit potje op te letten, uit wat er bij jou het vaakst misgaat
const WATCH = {
  safe: 'Kijk voor elke zet of een stuk van je ongedekt staat.', free: 'Kijk na elke zet van de ander of er iets gratis te pakken is.',
  mate: 'Kijk bij elk schaak of het mat kan zijn.', kq: 'Sta je gewonnen? Kijk dan voor elke zet of de koning nog weg kan, anders is het pat.',
};

export class WarmUp extends Mix {
  constructor(root, data, recs) {
    super(root);
    this.data = data;
    this.watch = recs.map(r => WATCH[r.id]).find(Boolean) || WATCH.safe;
    this.at = 0;
    this.ids = [];
    this.oks = [];
    this.loadPuzzles().then(() => {
      this.tasks = WARM.map((t, i) => (t === 'puzzels' ? { id: t, easy: WARM_EASY[i] } : { id: 'opening', line: pickOpening(data.analyses, { color: t, known: true }), brief: true }))
        .filter(t => t.id !== 'puzzels' || this.puzzles);
      if (!this.dead) this.next();
    });
  }
  pickNext() {
    if (this.cur) this.at++;
    return this.tasks[this.at];
  }
  count(id, ok) { this.ids.push(id); this.oks.push(ok ? 1 : 0); }
  round() { return { at: this.at, size: this.tasks.length, ok: this.oks }; }
  finish() {
    this.rest({
      head: 'Je bent warm!', html: `Let in dit potje op één ding. <b>${this.watch}</b> Veel plezier!`,
      rows: this.tally(this.ids, this.oks), main: ['Klaar', () => { location.hash = '#/'; }, { green: true }],
    });
  }
}

// ---------- oefen één partij: de momenten waar het misging ----------
export const practised = id => (store.setting('gamesDone') || []).includes(id);

export class GameSet extends Mix {
  constructor(root, analysis, fromGame) {
    super(root);
    if (fromGame) this.back = `#/game/${encodeURIComponent(analysis.id)}`;
    this.a = analysis;
    this.tasks = gameMoments(analysis);
    this.at = 0;
    this.ids = [];
    this.oks = [];
    if (this.tasks.length) this.next();
  }
  pickNext() {
    if (this.cur) this.at++;
    const p = this.tasks[this.at];
    return p && { id: p.module, list: [p] };
  }
  count(id, ok) { this.ids.push(id); this.oks.push(ok ? 1 : 0); }
  round() { return { at: this.at, size: this.tasks.length, ok: this.oks }; }
  finish() {
    const n = this.oks.length;
    const good = this.oks.reduce((a, b) => a + b, 0);
    store.setSetting('gamesDone', [...(store.setting('gamesDone') || []).filter(x => x !== this.a.id), this.a.id].slice(-60));
    this.rest({
      head: 'Potje geoefend!',
      html: `${n ? `<b>${good} van de ${n}</b> in één keer goed.` : 'Je hebt alles overgeslagen.'} ${good === n && n ? 'De volgende keer zie je ze ook aan het bord.' : 'Bekijk ze nog eens rustig in de partij.'}`,
      rows: this.tally(this.ids, this.oks), main: ['Naar de partij', () => { location.hash = `#/game/${encodeURIComponent(this.a.id)}`; }, { green: true }],
    });
  }
}

// ---------- kaart bovenaan de trainingspagina ----------
export function dailyCard(top) {
  const st = dailyState();
  const n = st.ids.length;
  const busy = n % GOAL;
  const row = streak(st);
  const mod = moduleById(top.id);
  const what = busy ? `Nog ${GOAL - busy} te gaan.` : n ? 'Je bent klaar voor vandaag. Zin in meer? Dat kan altijd.'
    : 'Tien korte oefeningen door elkaar, uit je eigen partijen en de puzzels. Je hoeft zelf niets te kiezen.';
  return `<div class="card rec-card day-card">
    <div class="rec-main">
      <div class="mod-icon big ${mod.icon.length > 1 ? 'small' : ''}">${pieceIcons(mod.icon)}</div>
      <div class="rec-text"><h2>Training van vandaag</h2><p>${what}</p></div>
      <a class="btn btn-green" href="#/training/vandaag">${busy ? `Verder (${busy}/${GOAL})` : n ? `Nog ${GOAL}` : 'Begin training'}</a>
    </div>
    <div class="day-foot">
      <div class="day-week">${week(st).map(d => `<span class="${d.n >= GOAL ? 'full' : d.n ? 'some' : ''}${d.today ? ' now' : ''}" title="${d.n ? `${d.n} oefeningen` : 'Niet geoefend'}"><i>${d.n >= GOAL ? '✓' : d.n || ''}</i>${d.label}</span>`).join('')}</div>
      <div class="day-why">${row > 1 ? `<b>${row} dagen op rij.</b> ` : ''}Meeste aandacht voor <a href="#/training/${mod.id}">${esc(mod.title)}</a>: ${esc(top.reason)}</div>
    </div>
  </div>`;
}
