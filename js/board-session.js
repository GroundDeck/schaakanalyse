// Een oefening op het bord met een paneel ernaast: gedeeld door de training, de puzzels en spelen met de coach.
// Wie dit uitbreidt maakt onUserMove(van, naar), players() ({ color, you, other }) en render() (tekent de oefening opnieuw).
//
// Het scherm heeft vaste plekken: de tekstwolk (cloud), de zetten (moves), de rest (#pbody) en de knoppenbalk (bar).
// Op een telefoon staat de wolk boven het bord en de balk onderin beeld, zodat je nooit hoeft te scrollen.
// Naspelen (openWalk): stap voor stap door een reeks zetten, met bij elke zet uitleg.
import { Chessground } from '../vendor/chessground.js';
import { Chess } from '../vendor/chess.js';
import { attachArrows } from './arrows.js';
import { attachFx } from './board-fx.js';
import * as store from './store.js';
import { $, h, esc as escRaw, figHtml as esc, extraHtml } from './util.js';
import { ICON, clsIcon } from './icons.js';
import { walkSteps } from '../lib/walk.js';
import { material, extraPieces } from '../lib/game.js';
import { BRUSHES, EVALBAR_HTML, markSquares, fitCloud } from './board-ui.js';
import { Standing } from './standing.js';
import { createEngine, LiveAnalyser } from './engine-web.js';
import { playSound, playMove, soundEnabled, wake as wakeSound } from './sound.js';

export class BoardSession {
  // mix = de training van vandaag (js/mix.js): die kiest dan de volgende oefening en houdt de stand bij
  constructor(root, { title, icon, back = '#/training', mix = null }) {
    this.root = root;
    this.mix = mix;
    this.live = mix ? (mix.live ||= new LiveAnalyser()) : new LiveAnalyser(); // in een mix delen de oefeningen één engine
    this.defEngine = null;
    this.token = 0;
    this.walk = null;
    this.back = mix?.back || back;
    this.layout(title, icon, this.back);
    this.onKey = e => {
      if (!this.root.isConnected || e.target.closest('input, textarea, select')) return;
      if (e.key === 'f' || e.key === 'F') this.flip();
      if (!this.walk || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      this.walkTo(this.walk.pos + (e.key === 'ArrowLeft' ? -1 : 1));
    };
    window.addEventListener('keydown', this.onKey);
    this.onResize = () => this.fit();
    window.addEventListener('resize', this.onResize);
    if (store.IS_SERVER) window.__training = this; // alleen lokaal: handig bij testen
  }

  destroy() {
    this.token++;
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.onResize);
    this.live.cancel();
    this.live.stopQuiet();
    this.live.enginePromise?.then(e => e.terminate());
    this.defEngine?.then(e => e.terminate());
    this.cg?.destroy();
  }

  layout(title, icon, back) {
    this.root.innerHTML = `
      <div class="review training-session">
        <div class="board-col">
          <div class="player-bar" id="pb-top"></div>
          <div class="board-wrap">${EVALBAR_HTML}<div class="board-holder" id="bholder"><div class="cg-wrap" id="board"></div><div class="overlay" id="ov"></div></div></div>
          <div class="player-bar" id="pb-bottom"></div>
        </div>
        <aside class="panel">
          <div class="panel-head"><a class="head-btn left" href="${back}" title="Terug naar training">${ICON.back}</a><span id="s-title">${icon} ${escRaw(title)}</span><button class="head-btn" id="snd" title="Geluid aan/uit">${soundEnabled() ? ICON.sound : ICON.mute}</button></div>
          <div class="s-cloud" id="cloud"></div>
          <div class="s-moves" id="moves" aria-label="Zetten"></div>
          <div class="panel-body" id="pbody"></div>
          <div class="s-bar" id="sbar"></div>
        </aside>
      </div>`;
    $('#snd', this.root).addEventListener('click', e => {
      const on = !soundEnabled();
      store.setSetting('sound', on);
      e.currentTarget.innerHTML = on ? ICON.sound : ICON.mute;
      if (on) { wakeSound(); playSound('move'); }
    });
    this.orientation = 'white';
    this.cg = Chessground($('#board', this.root), {
      addDimensionsCssVarsTo: $('.board-wrap', this.root), // zodat .overlay en de balk precies even groot zijn als het bord (css/app.css)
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
          ...BRUSHES,
          warn: { key: 'wrn', color: '#fa412d', opacity: 0.85, lineWidth: 10 },
        },
      },
    });
    attachArrows(this.cg);
    attachFx(this.cg);
    this.standing = new Standing($('#evalbar', this.root), this.live);
  }

  setTitle(title, icon) { $('#s-title', this.root).innerHTML = `${icon} ${escRaw(title)}`; }

  flip() {
    this.orientation = this.orientation === 'white' ? 'black' : 'white';
    this.cg.set({ orientation: this.orientation });
    if (this.walk) this.renderWalk(); else this.bars();
  }
  // Begin van een oefening: het bord naar jouw kant
  setOrientation(c) {
    this.orientation = c === 'w' ? 'white' : 'black';
    this.cg.set({ orientation: this.orientation });
    this.standing.reset();
  }

  get phone() { return matchMedia('(max-width: 600px)').matches; }

  // Staat het paneel onder het bord: breng het bord weer in beeld als er iets op gebeurt
  showBoard() {
    const page = this.root.firstElementChild.getBoundingClientRect();
    if (page.top < 0 && $('.board-col', this.root).getBoundingClientRect().top < (this.phone ? 100 : 0)) window.scrollTo(0, window.scrollY + page.top);
  }

  coach(inner) {
    return h(`<div class="coach"><div class="face">${ICON.coach}</div><div class="bubble">${inner}</div></div>`);
  }

  // De tekstwolk. mood: 'ok' (goed) of 'no' (mis) kleurt de kop; html = de uitleg; extra = regel die altijd zichtbaar onderin blijft.
  cloud({ head, html = '', mood = null, extra = null, icon = '' }) {
    const mark = mood === 'ok' ? clsIcon('good', 24) : mood === 'no' ? clsIcon('miss', 24) : icon;
    const el = this.coach(`<div class="head ${mood || ''}">${mark}<span class="ttl">${head}</span></div><div class="txt">${html}</div>`);
    if (extra) $('.bubble', el).append(extra);
    if (this.mix) this.mix.mark($('.bubble', el));
    $('#cloud', this.root).replaceChildren(el);
    this.fit();
  }
  // Op een grotere schermmaat groeit de wolk gewoon mee; op een telefoon heeft hij een vaste hoogte
  fit() { fitCloud($('#cloud', this.root), this); }

  // Knoppen onderin, altijd op dezelfde plek. small: [icoon, tekst, functie, { off, on }]; main: [tekst, functie, { green, off }];
  // steps: { prev, next, atStart, atEnd } = terug en verder bij het naspelen
  bar({ small = [], steps = null, main = null }) {
    const el = $('#sbar', this.root);
    el.innerHTML = '';
    const add = (cls, html, fn, off, label) => {
      const b = h(`<button type="button" class="${cls}"${label ? ` aria-label="${label}" title="${label}"` : ''}>${html}</button>`);
      b.disabled = !!off;
      b.addEventListener('click', fn);
      el.append(b);
    };
    add('s-small s-stop', `${ICON.back}<span>Stoppen</span>`, () => { location.hash = this.back; });
    for (const [icon, label, fn, { off, on } = {}] of small) add(`s-small${on ? ' on' : ''}`, `${icon}<span>${label}</span>`, fn, off);
    if (steps) {
      add('s-step', ICON.prev, steps.prev, steps.atStart, 'Vorige zet');
      add(`s-step${main?.[2]?.green || steps.atEnd ? '' : ' go'}`, ICON.next, steps.next, steps.atEnd, 'Volgende zet');
    }
    if (main) add(`s-main${main[2]?.green ? ' green' : ''}`, main[0], main[1], main[2]?.off);
  }

  // De zetten onder het bord (of in het paneel), aan te tikken. cur = index van de zet die nu op het bord staat
  strip(startFen, sans, onPick = null, cur = -1) {
    const el = $('#moves', this.root);
    el.innerHTML = '';
    let no = parseInt(startFen.split(' ')[5], 10) || 1;
    let white = startFen.split(' ')[1] === 'w';
    sans.forEach((san, i) => {
      if (white || !i) el.append(h(`<span class="no">${no}.${white ? '' : '..'}</span>`));
      const b = h(`<button type="button" class="mv${i === cur ? ' cur' : ''}">${esc(san)}</button>`);
      b.addEventListener('click', () => onPick?.(i));
      el.append(b);
      if (!white) no++;
      white = !white;
    });
    const on = $('.cur', el);
    // alleen de strook zelf schuiven, nooit de pagina
    if (on) { el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; el.scrollTop = on.offsetTop - (el.clientHeight - on.offsetHeight) / 2; }
  }

  // ---------- naspelen ----------
  // tabs: [{ label, fen, ucis, color, intro, why, end, box, load }]: intro = tekst bij de beginstelling, why = extra uitleg bij de
  //   eerste zet, end = slotzin na de laatste zet, start = waar de tab begint, load(tab) = haal de zetten pas op als je de tab opent (vult tab.ucis, mag meermaals this.walkGrow(tab) aanroepen).
  // pos: waar je begint. Standaard staat de eerste zet er meteen: wie iets openklikt wil het bord zien veranderen. note: { head, html, mood } = eerst deze uitleg, tot je gaat bladeren.
  // small/main: de knoppen naast terug en verder; main groen als green, of vanzelf aan het eind van de reeks.
  openWalk({ tabs, tab = 0, pos = null, note = null, small = [], main }) {
    this.walk = { tabs: tabs.filter(t => t && (t.load || t.ucis?.length)), tab: 0, pos: 0, note, small, main };
    this.pickTab(Math.max(0, this.walk.tabs.indexOf(tabs[tab])), pos, note);
    this.showBoard();
  }
  closeWalk() {
    if (!this.walk) return;
    this.walk = null;
    this.render();
    this.showBoard();
  }
  pickTab(i, pos = null, note = null) {
    const w = this.walk;
    const t = w.tabs[i];
    pos ??= t.start ?? null;
    w.tab = i;
    w.note = note;
    t.ucis ||= [];
    t.steps ||= walkSteps(t.fen, t.ucis, t.color, { box: t.box });
    w.pos = Math.min(pos ?? 0, t.steps.length);
    w.auto = pos === null; // de eerste zet speelt vanzelf, zodra hij er is
    if (t.load && !t.loading) {
      t.loading = true;
      t.busy = true;
      t.load(t).catch(e => console.warn('Voorbeeld mislukt', e)).then(() => { t.busy = false; this.walkGrow(t); });
    }
    if (!this.walkFirst()) this.renderWalk();
  }
  // Net geopend: speel de eerste zet vanaf de beginstelling van de reeks
  walkFirst() {
    const w = this.walk;
    const t = w.tabs[w.tab];
    if (!w.auto || !t.steps.length) return false;
    w.auto = false;
    // eerst zonder animatie naar de beginstelling, zodat alleen de zet zelf beweegt
    this.cg.set({ animation: { enabled: false } });
    this.cg.set({ fen: t.fen });
    this.cg.set({ animation: { enabled: true } });
    this.walkTo(1);
    return true;
  }
  // Er zijn zetten bijgekomen in een tab
  walkGrow(t) {
    t.steps = walkSteps(t.fen, t.ucis, t.color, { box: t.box });
    if (this.walk?.tabs[this.walk.tab] === t && !this.walkFirst()) this.renderWalk();
  }
  walkTo(n) {
    const w = this.walk;
    const { steps } = w.tabs[w.tab];
    if (n < 0 || n > steps.length || n === w.pos) return;
    const fwd = n > w.pos;
    w.pos = n;
    w.auto = false;
    w.note = null;
    this.renderWalk();
    if (fwd) playMove(steps[n - 1].san); else playSound('move');
  }

  renderWalk() {
    const w = this.walk;
    const t = w.tabs[w.tab];
    const { steps } = t;
    const s = steps[w.pos - 1];
    const atEnd = w.pos >= steps.length && !t.busy;
    $('#ov', this.root).replaceChildren();
    $('#bholder', this.root).style.removeProperty('--lm');
    this.syncBoard({ fen: s?.fen || t.fen, lastMove: s?.last || t.last, shapes: (s?.arrows || []).map(a => ({ ...a, brush: 'tactic' })), squares: s?.squares || [] });
    let tabs = null;
    if (w.tabs.length > 1) {
      tabs = h('<div class="line-tabs"></div>');
      w.tabs.forEach((x, i) => {
        const b = h(`<button type="button" aria-pressed="${i === w.tab}">${x.label}</button>`);
        b.addEventListener('click', () => this.pickTab(i));
        tabs.append(b);
      });
    }
    if (w.note) this.cloud({ ...w.note, extra: tabs });
    else if (!s) {
      const wait = t.busy && !steps.length ? '<span class="spin"></span> De computer zoekt de beste zetten…' : 'Stap met de pijl naar rechts door de zetten.';
      this.cloud({ head: escRaw(t.label), html: `${t.intro ? `${t.intro} ` : ''}${wait}`, extra: tabs });
    } else {
      const extraText = [t.notes?.[w.pos - 1], atEnd ? t.end : ''].filter(Boolean).map(x => ` <b>${esc(x)}</b>`).join('');
      this.cloud({ head: `${esc(s.san)} <small>${s.mine ? 'jij' : 'tegenstander'} · zet ${w.pos} van ${steps.length}${t.busy ? '…' : ''}</small>`, html: `${esc(s.text)}${w.pos === 1 && t.why ? ` ${esc(t.why)}` : ''}${extraText}`, extra: tabs });
    }
    this.strip(t.fen, steps.map(x => x.san), i => this.walkTo(i + 1), w.pos - 1);
    const [label, fn, { green = false } = {}] = w.main;
    this.bar({
      small: w.small,
      steps: { prev: () => this.walkTo(w.pos - 1), next: () => this.walkTo(w.pos + 1), atStart: w.pos <= 0, atEnd: w.pos >= steps.length },
      main: [label, fn, { green: green || atEnd }],
    });
  }

  // Rij knoppen onder de coach; items: [html, functie, { cls, off }]
  actions(items) {
    const row = h('<div class="coach-actions"></div>');
    for (const [html, fn, { cls = '', off = false } = {}] of items) {
      const b = h(`<button class="btn btn-small ${cls}">${html}</button>`);
      b.disabled = off;
      b.addEventListener('click', fn);
      row.append(b);
    }
    return row;
  }

  // De stand bij de stelling op het bord: namen met wat ieder aan stukken meer heeft, en de balk
  bars() {
    const fen = this.boardFen;
    const mat = material(fen);
    const extra = extraPieces(fen);
    const { color, you, other } = this.players();
    const opp = color === 'w' ? 'b' : 'w';
    const bar = (c, name) => `<div class="avatar ${c}">${c === 'w' ? 'W' : 'Z'}</div><span class="name">${escRaw(name)}</span>${extraHtml(extra[c], c === 'w' ? mat.w - mat.b : mat.b - mat.w)}`;
    const youBottom = this.orientation === (color === 'w' ? 'white' : 'black');
    $('#pb-top', this.root).innerHTML = youBottom ? bar(opp, other) : bar(color, you);
    $('#pb-bottom', this.root).innerHTML = youBottom ? bar(color, you) : bar(opp, other);
    this.standing.show(fen, this.orientation);
  }

  syncBoard({ fen, lastMove, movableColor, shapes = [], squares = [] }) {
    const chess = new Chess(fen);
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    const dests = new Map();
    if (movableColor) {
      for (const mv of chess.moves({ verbose: true })) {
        if (!dests.has(mv.from)) dests.set(mv.from, []);
        dests.get(mv.from).push(mv.to);
      }
    }
    this.cg.set({ fen, turnColor: turn, lastMove, check: chess.inCheck() ? turn : false, movable: { color: movableColor, dests }, highlight: { custom: markSquares(squares) } });
    this.cg.setAutoShapes(shapes);
    this.boardFen = fen;
    this.bars();
  }

  // Tweede engine: speelt de zetten van de computer
  async def() {
    this.defEngine ||= createEngine({ Hash: 32 });
    return this.defEngine;
  }
}
