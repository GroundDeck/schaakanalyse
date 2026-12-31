// Openingen-pagina: een openingsboom met jouw eigen resultaten (zoals een "opening explorer"),
// je openingen per familie en zetten in de opening die je vaker fout speelt.
import { Chessground } from '../vendor/chessground.js';
import { attachArrows } from './arrows.js';
import { attachFx } from './board-fx.js';
import { Chess } from '../vendor/chess.js';
import * as store from './store.js';
import { $, $$, h, esc as escRaw, figHtml as esc, waitPage, skeleton } from './util.js';
import { ICON, clsIcon } from './icons.js';
import { CLS, BAD } from '../lib/review.js';
import { fenKey } from '../lib/game.js';
import { buildOpeningStats, score, topCls } from '../lib/opening-stats.js';
import { LiveAnalyser } from './engine-web.js';
import { playMove } from './sound.js';
import { renderTrainer, cleanupTrainer } from './opening-trainer.js';

const COLOR_NL = { w: 'wit', b: 'zwart' };
const WAS = { inaccuracy: 'onnauwkeurig', mistake: 'een fout', miss: 'een gemiste kans', blunder: 'een blunder' };
let active = null;
let extraGames = null; // recente, niet-geanalyseerde partijen van chess.com (één keer per sessie opgehaald)

export function cleanupOpenings() {
  cleanupTrainer();
  active?.destroy();
  active = null;
}

function buildData(analyses, openings, extra = []) {
  const have = new Set(analyses.map(a => a.id));
  const games = [...analyses, ...extra.filter(g => !have.has(g.id))];
  return { stats: buildOpeningStats(games, openings), openings, analysed: analyses.length, total: games.length, extraLoaded: extraGames !== null };
}

export async function renderOpenings(root, params, parts = []) {
  cleanupOpenings();
  if (parts[1] === 'trainer') return renderTrainer(root, parts[2]);
  const current = waitPage(root, `<div class="home"><h1>Openingen</h1><div class="muted">Je partijen laden…</div>${skeleton(4)}</div>`);
  const user = store.setting('user');
  let analyses;
  let openings;
  let kept; // de bewaarde lijst van de vorige keer: dan kloppen de getallen meteen (bijna)
  try {
    [analyses, openings, kept] = await Promise.all([store.fullAnalyses(), store.openings(),
      extraGames || !user ? null : store.cachedRecentGames(user, 3).catch(() => null)]);
  } catch (e) {
    if (current()) root.innerHTML = `<div class="home"><h1>Openingen</h1><div class="err">Kon je partijen niet laden: ${esc(e.message)}</div></div>`;
    return;
  }
  if (!current()) return;
  const data = buildData(analyses, openings, extraGames || kept || []);
  const color = params.get('c') === 'b' ? 'b' : params.get('c') === 'w' ? 'w' : (data.stats.w.games >= data.stats.b.games ? 'w' : 'b');
  const path = (params.get('p') || '').split(',').filter(Boolean);
  const view = active = new OpeningsView(root, data, color, path);
  // Ook partijen die (nog) niet geanalyseerd zijn tellen mee voor de resultaten: op de achtergrond ophalen.
  if (extraGames === null && user) {
    store.recentGames(user, 3, 0, 40000)
      .then(list => { extraGames = list; })
      .catch(() => { extraGames = kept || []; })
      .then(() => { if (active === view) view.setData(buildData(analyses, openings, extraGames)); });
  }
}

class OpeningsView {
  constructor(root, data, color, path) {
    this.root = root;
    this.data = data;
    this.color = color;
    this.path = [];
    this.live = new LiveAnalyser();
    this.best = null;
    this.hover = null;
    this.layout();
    this.setPath(path, false);
    this.onKey = e => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.back(); }
      if (e.key === 'Home') { e.preventDefault(); this.setPath([]); }
      if (e.key === 'f' || e.key === 'F') this.cg.toggleOrientation();
    };
    window.addEventListener('keydown', this.onKey);
  }

  destroy() {
    window.removeEventListener('keydown', this.onKey);
    this.live.cancel();
    this.live.enginePromise?.then(e => e.terminate());
    this.cg?.destroy();
  }

  get side() { return this.data.stats[this.color]; }

  setData(data) {
    this.data = data;
    $$('.op-colors [data-c]', this.root).forEach(b => {
      b.innerHTML = `<span class="colordot ${b.dataset.c}"></span>Met ${COLOR_NL[b.dataset.c]} (${data.stats[b.dataset.c].games})`;
    });
    this.render();
  }

  layout() {
    this.root.innerHTML = `
      <div class="review openings">
        <div class="board-col">
          <div class="player-bar" id="op-top"></div>
          <div class="board-wrap"><div class="board-holder" id="bholder"><div class="cg-wrap" id="board"></div></div></div>
          <div class="player-bar" id="op-bottom"></div>
        </div>
        <aside class="panel">
          <div class="panel-head">${ICON.star} Openingen</div>
          <div class="op-colors">
            <button class="btn btn-small" data-c="w"><span class="colordot w"></span>Met wit (${this.data.stats.w.games})</button>
            <button class="btn btn-small" data-c="b"><span class="colordot b"></span>Met zwart (${this.data.stats.b.games})</button>
          </div>
          <a class="go-row" href="#/openingen/trainer">${ICON.target}<span><b>Openingstrainer</b><small>Oefen je opening uit je hoofd, met valletjes en plannen</small></span>${ICON.next}</a>
          <div class="panel-body" id="pbody"></div>
        </aside>
      </div>`;
    $$('.op-colors [data-c]', this.root).forEach(b => b.addEventListener('click', () => {
      this.color = b.dataset.c;
      this.cg.set({ orientation: this.color === 'b' ? 'black' : 'white' });
      this.setPath([], false);
    }));
    this.cg = Chessground($('#board', this.root), {
      orientation: this.color === 'b' ? 'black' : 'white',
      coordinates: true,
      ranksPosition: 'left',
      animation: { enabled: true, duration: 220 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, color: 'both', showDests: true, events: { after: (o, d) => this.onBoardMove(o, d) } },
      draggable: { showGhost: true },
      premovable: { enabled: false },
      drawable: {
        enabled: true, visible: true,
        brushes: {
          best: { key: 'bst', color: '#96bc4b', opacity: 0.9, lineWidth: 12 },
          hov: { key: 'hov', color: '#5c8bb0', opacity: 0.9, lineWidth: 12 },
          bad: { key: 'bad', color: '#fa412d', opacity: 0.8, lineWidth: 10 },
        },
      },
    });
    attachArrows(this.cg);
    attachFx(this.cg);
  }

  // De stelling na de zetten in `path` (SAN). Ongeldige zetten worden afgekapt.
  chessAt(path) {
    const c = new Chess();
    for (const san of path) { try { c.move(san); } catch { break; } }
    return c;
  }

  setPath(path, sound = true) {
    const old = this.path.length;
    const c = this.chessAt(path);
    this.path = c.history();
    this.chess = c;
    this.best = null;
    this.hover = null;
    if (sound && this.path.length > old) playMove(this.path[this.path.length - 1]);
    else if (sound) playMove('');
    this.render();
    this.analyse();
  }

  go(san) { this.setPath([...this.path, san]); }
  back() { if (this.path.length) this.setPath(this.path.slice(0, -1)); }

  onBoardMove(orig, dest) {
    const piece = this.chess.get(orig);
    const promo = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : undefined;
    let mv;
    try { mv = new Chess(this.chess.fen()).move({ from: orig, to: dest, promotion: promo }); } catch { return this.render(); }
    this.go(mv.san);
  }

  analyse() {
    const fen = this.chess.fen();
    if (this.chess.isGameOver()) return;
    this.live.analyse(fen, {
      depth: 16, multipv: 1, movetime: 1200,
      onUpdate: res => {
        if (this.chess.fen() !== fen || !res.lines.length) return;
        const l = res.lines[0];
        try { this.best = { uci: l.uci, san: new Chess(fen).move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] }).san, cp: l.cp, mate: l.mate }; } catch { return; }
        this.drawShapes();
        const el = $('#op-best', this.root);
        if (el) el.innerHTML = this.bestHtml();
      },
    }).catch(() => {});
  }

  bestHtml() {
    if (!this.best) return '<span class="muted">Engine rekent…</span>';
    const b = this.best;
    let ev = '';
    if (b.mate !== undefined) ev = `M${Math.abs(b.mate)}`;
    else ev = `${b.cp > 0 ? '+' : ''}${(b.cp / 100).toFixed(1)}`;
    return `Beste zet volgens de engine: <b>${esc(b.san)}</b> <span class="muted">(${ev})</span>`;
  }

  drawShapes() {
    const shapes = [];
    if (this.best) shapes.push({ orig: this.best.uci.slice(0, 2), dest: this.best.uci.slice(2, 4), brush: 'best' });
    if (this.hover) shapes.push({ orig: this.hover.slice(0, 2), dest: this.hover.slice(2, 4), brush: 'hov' });
    this.cg.setAutoShapes(shapes);
  }

  openingName() {
    const c = new Chess();
    let name = null;
    for (const san of this.path) {
      c.move(san);
      const o = this.data.openings[fenKey(c.fen())];
      if (o) name = `${o[1]}`;
    }
    return name;
  }

  render() {
    const c = this.chess;
    const hist = c.history({ verbose: true });
    const last = hist[hist.length - 1];
    const turn = c.turn() === 'w' ? 'white' : 'black';
    const dests = new Map();
    for (const mv of c.moves({ verbose: true })) {
      if (!dests.has(mv.from)) dests.set(mv.from, []);
      dests.get(mv.from).push(mv.to);
    }
    this.cg.set({ fen: c.fen(), turnColor: turn, lastMove: last ? [last.from, last.to] : undefined, check: c.inCheck() ? turn : false, movable: { color: 'both', dests } });
    this.drawShapes();
    $$('.op-colors [data-c]', this.root).forEach(b => b.classList.toggle('active', b.dataset.c === this.color));
    const userBottom = (this.color === 'w') === (this.cg.state.orientation === 'white');
    const bar = (col, txt) => `<div class="avatar ${col}">${col === 'w' ? 'W' : 'Z'}</div><span class="name">${escRaw(txt)}</span>`;
    const other = this.color === 'w' ? 'b' : 'w';
    $('#op-top', this.root).innerHTML = userBottom ? bar(other, 'Tegenstanders') : bar(this.color, 'Jij');
    $('#op-bottom', this.root).innerHTML = userBottom ? bar(this.color, 'Jij') : bar(other, 'Tegenstanders');

    const body = $('#pbody', this.root);
    body.innerHTML = '';
    const side = this.side;
    if (!side.games) {
      body.append(h(`<div class="big-msg"><h2>Nog geen partijen met ${COLOR_NL[this.color]}</h2><p>Speel of analyseer eerst een paar partijen.</p></div>`));
      return;
    }
    const node = side.nodes.get(fenKey(c.fen()));
    const myTurn = c.turn() === this.color;

    // kop: opening + zetten (klikbaar)
    const name = this.openingName();
    const crumbs = h('<div class="op-path"></div>');
    const start = h(`<span class="chip ${this.path.length ? '' : 'cur'}">Begin</span>`);
    start.addEventListener('click', () => this.setPath([]));
    crumbs.append(start);
    this.path.forEach((san, i) => {
      const label = (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + san;
      const chip = h(`<span class="chip ${i === this.path.length - 1 ? 'cur' : ''}">${esc(label)}</span>`);
      chip.addEventListener('click', () => this.setPath(this.path.slice(0, i + 1)));
      crumbs.append(chip);
    });
    body.append(h(`<div class="op-name">${name ? esc(name) : (this.path.length ? 'Eigen variant (geen bekende naam)' : 'Beginstelling')}</div>`), crumbs);

    const acts = h('<div class="coach-actions"></div>');
    const backBtn = h(`<button class="btn btn-small">${ICON.prev} Zet terug</button>`);
    backBtn.disabled = !this.path.length;
    backBtn.addEventListener('click', () => this.back());
    const flip = h(`<button class="btn btn-small">${ICON.flip} Draai bord</button>`);
    flip.addEventListener('click', () => { this.cg.toggleOrientation(); this.render(); });
    acts.append(backBtn, flip);
    body.append(acts);

    // terugkerende fout op precies deze stelling?
    const here = side.mistakeList.filter(m => m.key === fenKey(c.fen()));
    for (const m of here.slice(0, 2)) {
      body.append(h(`<div class="op-warn">${clsIcon(topCls(m.cls) || 'mistake', 20)}<div>Hier speelde je ${m.n > 1 ? `<b>${m.n}×</b> ` : ''}<b>${esc(m.san)}</b> en dat was ${WAS[topCls(m.cls)] || 'een fout'}. Beter is <b>${esc(m.best)}</b>.</div></div>`));
    }

    // zettentabel
    body.append(h(`<div class="section-title">${myTurn ? 'Wat jij hier speelde' : 'Wat je tegenstanders hier speelden'} <span class="hint">${node ? `${node.n} ${node.n === 1 ? 'partij' : 'partijen'}` : ''}</span></div>`));
    const moves = node ? [...node.moves.values()].sort((a, b) => b.n - a.n) : [];
    if (!moves.length) {
      body.append(h(`<div class="muted">${node ? 'Hier hield de opening op (na 10 zetten tellen we niet verder).' : 'Deze stelling kwam nog niet voor in je partijen.'} Je kunt wel zetten doen op het bord om te kijken.</div>`));
    } else {
      const table = h('<table class="op-moves"><tr><th>Zet</th><th>Partijen</th><th>Resultaat voor jou</th><th>Score</th><th></th></tr></table>');
      for (const m of moves) {
        const sc = score(m);
        const cls = m.mine ? topCls(m.cls) : null;
        const after = new Chess(c.fen());
        after.move(m.san);
        const book = !!this.data.openings[fenKey(after.fen())];
        const tr = h(`<tr class="${cls && BAD.includes(cls) ? 'bad' : ''}">
          <td class="san">${esc(m.san)}${book ? ' <span class="tag">theorie</span>' : ''}</td>
          <td>${m.n}</td>
          <td><div class="wdl" title="${m.w} gewonnen, ${m.d} remise, ${m.l} verloren"><span class="w" style="flex:${m.w}"></span><span class="d" style="flex:${m.d}"></span><span class="l" style="flex:${m.l}"></span></div></td>
          <td class="${sc >= 60 ? 'good' : sc <= 40 ? 'poor' : ''}">${sc}%</td>
          <td>${cls ? `<span title="${escRaw(CLS[cls].label)}">${clsIcon(cls, 18)}</span>` : ''}</td></tr>`);
        tr.addEventListener('click', () => this.go(m.san));
        tr.addEventListener('mouseenter', () => { this.hover = m.uci; this.drawShapes(); });
        tr.addEventListener('mouseleave', () => { this.hover = null; this.drawShapes(); });
        table.append(tr);
      }
      body.append(table);
      body.append(h(`<div class="muted small">Groen = gewonnen, grijs = remise, rood = verloren. Het icoon is de beoordeling die jouw zet meestal kreeg. ${matchMedia('(hover: hover)').matches ? 'Wijs een zet aan om hem op het bord te zien, klik ' : 'Tik op een zet '}om verder te gaan.</div>`));
    }
    body.append(h(`<div class="op-best" id="op-best">${this.bestHtml()}</div>`));

    // je openingen (families)
    const fams = side.familyList.filter(f => f.n >= 1).slice(0, 12);
    if (fams.length) {
      body.append(h(`<div class="section-title">Jouw openingen met ${COLOR_NL[this.color]} <span class="hint">klik om erheen te gaan</span></div>`));
      const list = h('<div class="op-fams"></div>');
      for (const f of fams) {
        const sc = score(f);
        const theory = f.bookN ? (f.book / f.bookN / 2) : null;
        const row = h(`<div class="op-fam">
          <div class="nm">${esc(f.name)}<div class="muted small">${f.n} ${f.n === 1 ? 'partij' : 'partijen'}${theory !== null ? ` · theorie tot ±zet ${Math.max(1, Math.round(theory))}` : ''}${f.accN ? ` · nauwkeurigheid opening ${Math.round(f.acc / f.accN)}%` : ''}</div></div>
          <div class="wdl"><span class="w" style="flex:${f.w}"></span><span class="d" style="flex:${f.d}"></span><span class="l" style="flex:${f.l}"></span></div>
          <div class="sc ${sc >= 60 ? 'good' : sc <= 40 ? 'poor' : ''}">${sc}%</div></div>`);
        row.addEventListener('click', () => this.setPath(f.path));
        list.append(row);
      }
      body.append(list);
    }

    // terugkerende fouten in de opening
    const repeated = side.mistakeList.filter(m => m.n >= 2);
    const mistakes = (repeated.length ? repeated : side.mistakeList.filter(m => m.moveNo <= 8)).slice(0, 6);
    if (mistakes.length) {
      body.append(h(`<div class="section-title">${repeated.length ? 'Fouten die je vaker maakt in de opening' : 'Fouten in de opening (eerste 8 zetten)'}</div>`));
      const list = h('<div class="op-fams"></div>');
      for (const m of mistakes) {
        const label = `${m.moveNo}${m.color === 'w' ? '.' : '...'} ${m.san}`;
        const row = h(`<div class="op-fam mk">${clsIcon(topCls(m.cls) || 'mistake', 20)}<div class="nm">Na ${esc(m.path.slice(-2).join(' ') || 'de beginstelling')}: <b>${esc(label)}</b>${m.n > 1 ? ` (${m.n}×)` : ''}, beter is <b>${esc(m.best)}</b><div class="muted small">${esc(m.name || '')}</div></div></div>`);
        row.addEventListener('click', () => this.setPath(m.path));
        list.append(row);
      }
      body.append(list);
    }
    const d = this.data;
    body.append(h(`<p class="muted small">Gebaseerd op ${d.total} partijen (${d.analysed} geanalyseerd${d.total > d.analysed ? ', de rest van de laatste 3 maanden telt alleen mee voor de resultaten' : ''}). We kijken naar de eerste 10 zetten.${d.extraLoaded ? '' : ' Recente partijen worden nog opgehaald bij chess.com…'}</p>`));
  }
}
