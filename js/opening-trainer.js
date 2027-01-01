// Openingen: het overzicht van alle openingen (#/openingen), een pagina per opening (#/openingen/leer/<id>), de valletjes
// (#/openingen/valletjes) en het oefenen zelf (#/openingen/trainer/<lijn, opening, valletje of "alles">). Met /voorbeeld erachter begint een lijn met het voorbeeld.
import * as store from './store.js';
import { $, $$, esc as escRaw, figHtml as esc, waitPage, skeleton } from './util.js';
import { ICON } from './icons.js';
import { miniBoardHtml } from './mini-board.js';
import { OpeningSession, openingProgress, myOpenings, myLines } from './opening-session.js';
import { catalog, keyPosition, moveText, allTraps, courseById, lineById, trapById, pickLine, stateOf, isLearned, seenIn, countReplies, playedCounts, whereOff } from '../lib/opening-trainer.js';

let active = null;
let side = null; // 'w' | 'b': welke tab stond open in het overzicht
export function cleanupTrainer() {
  active?.destroy();
  active = null;
}

// Partijen van de laatste maanden: wat er al bewaard is, zonder te wachten op chess.com
async function myGames() {
  const user = store.setting('user');
  const [analyses, recent] = await Promise.all([store.fullAnalyses().catch(() => []), user ? store.cachedRecentGames(user, 3).catch(() => null) : null]);
  const have = new Set(analyses.map(a => a.id));
  return [...analyses, ...(recent || []).filter(g => !have.has(g.id))].filter(g => g.playerColor && g.source !== 'live');
}

// page: 'start' | 'leer' | 'valletjes' | 'trainer'
export async function renderTrainer(root, page, id, example = false) {
  cleanupTrainer();
  const current = waitPage(root, `<div class="home"><h1>Openingen</h1>${skeleton(4)}</div>`);
  const games = await myGames();
  if (!current()) return;
  const counts = countReplies(games);
  if (page === 'valletjes') return trapsPage(root);
  if (page === 'leer') { const c = courseById(id); return c ? coursePage(root, c, games, counts) : overview(root, games, counts); }
  if (page !== 'trainer' || !id) return overview(root, games, counts);
  const course = courseById(id);
  const pool = course ? course.lines : id === 'alles' ? myLines() : null;
  // een opening die nieuw voor je is begint bij de belangrijkste lijn
  const first = course && !begun(openingProgress(), course) ? course.lines[0] : null;
  const item = first || (pool ? pickLine(pool, openingProgress(), { counts }) : lineById(id) || trapById(id));
  if (!item) { location.hash = '#/openingen'; return; }
  const lines = pool || (item.trap ? null : courseById(item.course).lines);
  const next = cur => {
    if (lines) return pickLine(lines, openingProgress(), { counts, avoid: cur.id });
    const traps = allTraps();
    const at = traps.findIndex(t => t.id === cur.id);
    const rest = [...traps.slice(at + 1), ...traps.slice(0, at)];
    return rest.find(t => !openingProgress()[t.id]) || rest[0];
  };
  active = new OpeningSession(root, item, { next, teach: example && !item.trap ? true : undefined });
}

// Waar wijk je het vaakst af van je eigen opening? Per stelling geteld, met hoe die partijen afliepen.
export function deviations(games) {
  const per = new Map();
  const ids = myOpenings();
  for (const g of games) {
    const o = whereOff(g.pgn, g.playerColor, ids);
    if (o?.who !== 'me') continue;
    const k = `${o.course}|${o.line}|${o.ply}|${o.san}|${o.want}`;
    const e = per.get(k) || { ...o, n: 0, win: 0, end: 0 };
    e.n++;
    if (g.outcome === 'win') e.win++;
    e.end = Math.max(e.end, g.endTime || 0);
    per.set(k, e);
  }
  return [...per.values()].sort((a, b) => b.n - a.n || b.end - a.end);
}

const dots = (prog, l) => { const b = prog[l.id]?.box || 0; return `<span class="op-dots" title="${b >= 2 ? 'Geleerd' : b ? 'Eén keer foutloos' : prog[l.id] ? 'Nog niet foutloos' : 'Nog niet geoefend'}">${[1, 2, 3].map(i => `<i class="${b >= i ? 'on' : ''}"></i>`).join('')}</span>`; };

const LEVEL = { 1: 'Makkelijk te leren', 2: 'Iets meer te onthouden', 3: 'Veel te onthouden' };
const boardOf = (c, spot = keyPosition(c)) => miniBoardHtml(spot.fen, { orientation: c.color === 'w' ? 'white' : 'black', lastMove: spot.lastMove });
const learned = (prog, c) => c.lines.filter(l => isLearned(prog, l.id)).length;
const begun = (prog, c) => c.lines.some(l => prog[l.id]);

const lineRow = (l, prog, counts) => {
  const seen = seenIn(l, counts, true);
  return `<div class="op-row"><a class="op-line" href="#/openingen/trainer/${l.id}"><span class="nm">${esc(l.title)}</span>${seen ? `<span class="muted small">${seen}× gehad</span>` : ''}${stateOf(prog, l.id) === 'due' ? '<span class="tag">herhalen</span>' : ''}${dots(prog, l)}</a><a class="op-eye" href="#/openingen/trainer/${l.id}/voorbeeld" aria-label="Voorbeeld bekijken: ${escRaw(l.title)}" title="Voorbeeld bekijken">${ICON.eye}</a></div>`;
};
const trapRow = (t, prog) => `<a class="op-line" href="#/openingen/trainer/${t.id}"><span class="colordot ${t.color}"></span><span class="nm">${esc(t.title)}</span>${dots(prog, t)}</a>`;

// Kaart van één opening: bordje, naam, de zetten en hoe ver je bent
function courseCard(c, prog, played) {
  const done = learned(prog, c);
  const n = played[c.id];
  return `<a class="card op-card" href="#/openingen/leer/${c.id}">
    <span class="mini" aria-hidden="true">${boardOf(c)}</span>
    <span class="t"><b>${esc(c.title)}</b><small class="en">${escRaw(c.en)}</small>
      <span class="mvs">${esc(moveText(c.key.split(' ')))}</span>
      <small>${begun(prog, c) ? `${done} van ${c.lines.length} lijnen geleerd` : `${LEVEL[c.level]} · ${c.style.toLowerCase()}`}${n ? ` · ${n}× gespeeld` : ''}</small>
      ${begun(prog, c) ? `<span class="mod-prog"><i style="width:${((100 * done) / c.lines.length).toFixed(0)}%"></i></span>` : ''}</span>
    ${ICON.next}</a>`;
}

function overview(root, games, counts) {
  const prog = openingProgress();
  const played = playedCounts(games);
  const mine = myOpenings();
  const lines = myLines();
  const best = pickLine(lines, prog, { counts });
  const due = lines.filter(l => stateOf(prog, l.id) === 'due').length;
  const n = seenIn(best, counts, true);
  const course = courseById(best.course);
  const why = stateOf(prog, best.id) === 'due' ? `Tijd om deze te herhalen.${due > 1 ? ` Er staan er nog ${due - 1} klaar.` : ''}`
    : n ? `Nieuw voor jou, en je kreeg dit al ${n}× op het bord.` : 'Nieuw voor jou. Eerst doe ik het voor, daarna speel jij het uit je hoofd.';
  const mark = best.moves[best.mark];
  const off = deviations(games).slice(0, 4);
  const traps = allTraps();
  root.innerHTML = `<div class="home op-trainer">
    <h1>Openingen</h1>
    <div class="card op-next">
      <a class="mini" href="#/openingen/trainer/${best.id}" aria-hidden="true" tabindex="-1">${boardOf(best, { fen: mark.fen, lastMove: [mark.from, mark.to] })}</a>
      <div class="txt"><div class="muted small">Nu aan de beurt · ${esc(course.title)}</div><h2>${esc(best.title)}</h2><p>${why}</p>
      <a class="btn btn-green" href="#/openingen/trainer/alles">Begin</a></div>
    </div>
    <div class="op-tiles">
      <a class="card" href="#/openingen/bord">${ICON.board || ICON.chart}<span><b>Vrij oefenen</b><small>Speel zelf, de tegenpartij antwoordt. Met je eigen resultaten.</small></span></a>
      <a class="card" href="#/openingen/valletjes">${ICON.bulb}<span><b>Valletjes</b><small>${traps.length} bekende trucs, om te gebruiken en om niet in te trappen.</small></span></a>
    </div>
    <div class="op-tabs" role="tablist"><button type="button" role="tab" data-side="w"><span class="colordot w"></span>Met wit</button><button type="button" role="tab" data-side="b"><span class="colordot b"></span>Met zwart</button></div>
    <div id="op-list"></div>
    ${off.length ? `<h2 class="tr-group">Hier wijk je af <span class="muted small">jouw zet in je partijen, en wat je hier oefent</span></h2>
    <div class="card op-off">${off.map(o => {
      const l = lineById(o.line);
      const m = l.moves.find(x => x.san === o.want && x.color === l.color && l.moves.indexOf(x) >= o.ply - 1) || l.moves[o.ply - 1];
      const prev = l.moves[l.moves.indexOf(m) - 1];
      return `<a href="#/openingen/trainer/${o.line}"><div>${prev ? `Na <b>${esc(prev.san)}</b> speelde` : 'Je speelde'}${prev ? ' je' : ''} <b>${esc(o.san)}</b>, hier oefen je <b>${esc(o.want)}</b>.<div class="muted small">${esc(o.note)}</div></div><span class="cnt"><b>${o.n}×</b><small>${o.win} gewonnen</small></span></a>`;
    }).join('')}</div>` : ''}
    <p class="muted small op-foot">Alle zetten zijn nagerekend met Stockfish. ${games.length ? `De aantallen komen uit ${games.length} van je partijen.` : ''}</p>
  </div>`;
  const group = (title, note, list) => (list.length ? `<h2 class="tr-group">${title}${note ? ` <span class="muted small">${note}</span>` : ''}</h2><div class="op-courses">${list.map(c => courseCard(c, prog, played)).join('')}</div>` : '');
  const draw = () => {
    $$('[data-side]', root).forEach(b => b.setAttribute('aria-selected', b.dataset.side === side));
    const all = catalog().filter(c => c.color === side);
    const rest = all.filter(c => !mine.includes(c.id)).sort((a, b) => a.level - b.level);
    $('#op-list', root).innerHTML = group('Jouw openingen', '', all.filter(c => mine.includes(c.id)))
      + (side === 'w' ? group('Nieuwe openingen leren', '', rest)
        : group('Nieuw: als wit begint met e4', '', rest.filter(c => c.vs === 'e4')) + group('Nieuw: als wit begint met d4', '', rest.filter(c => c.vs === 'd4')));
  };
  side ||= best.color;
  $$('[data-side]', root).forEach(b => b.addEventListener('click', () => { side = b.dataset.side; draw(); }));
  draw();
}

function coursePage(root, c, games, counts) {
  const prog = openingProgress();
  const n = playedCounts(games)[c.id];
  const traps = allTraps().filter(t => c.traps?.includes(t.id));
  const lines = [...c.lines].sort((a, b) => (b === c.lines[0]) - (a === c.lines[0]) || (b.n + seenIn(b, counts) / 2) - (a.n + seenIn(a, counts) / 2));
  root.innerHTML = `<div class="home op-trainer op-page">
    <a class="op-back" href="#/openingen">${ICON.back} Openingen</a>
    <div class="card op-hero">
      <div class="mini" aria-hidden="true">${boardOf(c)}</div>
      <div class="txt"><h1>${esc(c.title)}</h1><div class="muted">${escRaw(c.en)}</div>
        <div class="mvs">${esc(moveText(c.key.split(' ')))}</div>
        <div class="op-chips"><span><i class="colordot ${c.color}"></i>${c.color === 'w' ? 'Met wit' : `Met zwart, tegen ${c.vs}`}</span><span>${LEVEL[c.level]}</span><span>${c.style}</span>${n ? `<span>${n}× gespeeld</span>` : ''}</div>
      </div>
      <p>${esc(c.intro)}</p>
      <ul>${c.good.map(g => `<li class="yes">${esc(g)}</li>`).join('')}<li class="mind">${esc(c.mind)}</li></ul>
      <div class="op-acts"><a class="btn btn-green" href="#/openingen/trainer/${c.id}">${begun(prog, c) ? 'Oefen verder' : 'Leer deze opening'}</a>
        <a class="btn" href="#/openingen/bord?c=${c.color}&p=${c.key.split(' ').map(encodeURIComponent).join(',')}">Vrij oefenen</a></div>
      <label class="set-row"><span>Bij mijn openingen<small class="muted">Komt terug bij opwarmen en in je training, en ik kijk waar je er in je partijen van afwijkt.</small></span><input type="checkbox" class="switch" id="op-mine" ${myOpenings().includes(c.id) ? 'checked' : ''}></label>
    </div>
    <h2 class="tr-group">Wat kan je tegenstander doen? <span class="muted small">${learned(prog, c)} van ${c.lines.length} geleerd</span></h2>
    <div class="card op-lines">${lines.map(l => lineRow(l, prog, counts)).join('')}</div>
    ${traps.length ? `<h2 class="tr-group">Valletjes in deze opening</h2><div class="card op-traps">${traps.map(t => trapRow(t, prog)).join('')}</div>` : ''}
  </div>`;
  side = c.color;
  $('#op-mine', root).addEventListener('change', e => {
    const ids = myOpenings().filter(x => x !== c.id);
    if (e.target.checked) ids.push(c.id);
    if (!ids.length) { e.target.checked = true; return; } // er blijft er altijd één over
    store.setSetting('myOpenings', ids);
  });
}

function trapsPage(root) {
  const prog = openingProgress();
  const list = color => allTraps().filter(t => t.color === color).map(t => trapRow(t, prog)).join('');
  root.innerHTML = `<div class="home op-trainer">
    <a class="op-back" href="#/openingen">${ICON.back} Openingen</a>
    <h1>Valletjes</h1>
    <div class="muted">Bekende trucs uit de opening. Zie je ze aankomen, en kun je ze zelf gebruiken?</div>
    <h2 class="tr-group">Jij hebt wit</h2><div class="card op-traps">${list('w')}</div>
    <h2 class="tr-group">Jij hebt zwart</h2><div class="card op-traps">${list('b')}</div>
  </div>`;
}

// Eén regel voor het overzicht van een analyse: waar week je in deze partij af? null = niets te melden
export function offLine(analysis) {
  const o = analysis.playerColor ? whereOff(analysis.pgn, analysis.playerColor, myOpenings()) : null;
  return o?.who === 'me' && o.ply <= 20 ? o : null;
}
