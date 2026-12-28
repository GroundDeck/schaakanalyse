// Een oefening op het bord met een paneel ernaast: gedeeld door de training, de puzzels en spelen met de coach.
// Wie dit uitbreidt maakt onUserMove(van, naar) en players() ({ color, you, other }).
import { Chessground } from '../vendor/chessground.js';
import { Chess } from '../vendor/chess.js';
import { attachArrows } from './arrows.js';
import * as store from './store.js';
import { $, h, esc as escRaw } from './util.js';
import { ICON } from './icons.js';
import { BRUSHES, markSquares } from './board-ui.js';
import { createEngine, LiveAnalyser } from './engine-web.js';
import { playSound, soundEnabled } from './sound.js';

export class BoardSession {
  constructor(root, { title, icon, back = '#/training' }) {
    this.root = root;
    this.live = new LiveAnalyser();
    this.defEngine = null;
    this.token = 0;
    this.layout(title, icon, back);
    this.onKey = e => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'f' || e.key === 'F') this.flip();
    };
    window.addEventListener('keydown', this.onKey);
    if (store.IS_SERVER) window.__training = this; // alleen lokaal: handig bij testen
  }

  destroy() {
    this.token++;
    window.removeEventListener('keydown', this.onKey);
    this.live.cancel();
    this.live.enginePromise?.then(e => e.terminate());
    this.defEngine?.then(e => e.terminate());
    this.cg?.destroy();
  }

  layout(title, icon, back) {
    this.root.innerHTML = `
      <div class="review training-session">
        <div class="board-col">
          <div class="player-bar" id="pb-top"></div>
          <div class="board-wrap"><div class="board-holder" id="bholder"><div class="cg-wrap" id="board"></div><div class="overlay" id="ov"></div></div></div>
          <div class="player-bar" id="pb-bottom"></div>
        </div>
        <aside class="panel">
          <div class="panel-head"><a class="head-btn left" href="${back}" title="Terug naar training">${ICON.back}</a>${icon} ${escRaw(title)}<button class="head-btn" id="snd" title="Geluid aan/uit">${soundEnabled() ? ICON.sound : ICON.mute}</button></div>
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
      addDimensionsCssVarsTo: $('#bholder', this.root), // zodat .overlay precies even groot is als het bord (css/app.css)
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

  // Op een telefoon staat het paneel onder het bord: breng het bord weer in beeld als er iets op gebeurt
  showBoard() {
    const el = $('.board-col', this.root);
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  coach(inner) {
    return h(`<div class="coach"><div class="face">${ICON.coach}</div><div class="bubble">${inner}</div></div>`);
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

  bars() {
    const { color, you, other } = this.players();
    const opp = color === 'w' ? 'b' : 'w';
    const bar = (c, name) => `<div class="avatar ${c}">${c === 'w' ? 'W' : 'Z'}</div><span class="name">${escRaw(name)}</span>`;
    const youBottom = this.orientation === (color === 'w' ? 'white' : 'black');
    $('#pb-top', this.root).innerHTML = youBottom ? bar(opp, other) : bar(color, you);
    $('#pb-bottom', this.root).innerHTML = youBottom ? bar(color, you) : bar(opp, other);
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
  }

  // Tweede engine: speelt de zetten van de computer
  async def() {
    this.defEngine ||= createEngine({ Hash: 32 });
    return this.defEngine;
  }
}
