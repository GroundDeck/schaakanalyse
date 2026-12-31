// Openingstrainer (#/openingen/trainer): je opening met wit en met zwart, bekende valletjes, en waar je er in je partijen van afwijkt.
import * as store from './store.js';
import { $, h, esc as escRaw, figHtml as esc, pieceIcons, waitPage, skeleton } from './util.js';
import { ICON } from './icons.js';
import { miniBoardHtml } from './mini-board.js';
import { OpeningSession, openingProgress } from './opening-session.js';
import { allCourses, allTraps, courseById, lineById, trapById, pickLine, stateOf, isLearned, seenIn, countReplies, whereOff } from '../lib/opening-trainer.js';

let active = null;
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

export async function renderTrainer(root, id) {
  cleanupTrainer();
  const current = waitPage(root, `<div class="home"><h1>Openingstrainer</h1>${skeleton(4)}</div>`);
  const games = await myGames();
  if (!current()) return;
  const counts = countReplies(games);
  if (!id) return overview(root, games, counts);
  const course = courseById(id);
  const item = course ? pickLine(course.lines, openingProgress(), { counts }) : id === 'alles' ? pickLine(allCourses().flatMap(c => c.lines), openingProgress(), { counts }) : lineById(id) || trapById(id);
  if (!item) { location.hash = '#/openingen/trainer'; return; }
  const pool = item.trap ? null : id === 'alles' ? allCourses().flatMap(c => c.lines) : courseById(item.course).lines;
  const next = cur => {
    if (pool) return pickLine(pool, openingProgress(), { counts, avoid: cur.id });
    const traps = allTraps();
    const at = traps.findIndex(t => t.id === cur.id);
    const rest = [...traps.slice(at + 1), ...traps.slice(0, at)];
    return rest.find(t => !openingProgress()[t.id]) || rest[0];
  };
  active = new OpeningSession(root, item, { next });
}

// Waar wijk je het vaakst af van je eigen opening? Per stelling geteld, met hoe die partijen afliepen.
export function deviations(games) {
  const per = new Map();
  for (const g of games) {
    const o = whereOff(g.pgn, g.playerColor);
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

function overview(root, games, counts) {
  const prog = openingProgress();
  const courses = allCourses();
  const lines = courses.flatMap(c => c.lines);
  const best = pickLine(lines, prog, { counts });
  const due = lines.filter(l => stateOf(prog, l.id) === 'due').length;
  const n = seenIn(best, counts, true);
  const course = courseById(best.course);
  const why = stateOf(prog, best.id) === 'due' ? `Tijd om deze te herhalen.${due > 1 ? ` Er staan er nog ${due - 1} klaar.` : ''}`
    : n ? `Nieuw voor jou, en je kreeg dit al ${n}× op het bord.` : 'Nieuw voor jou. Eerst doe ik het voor, daarna speel jij het uit je hoofd.';
  const mark = best.moves[best.mark];
  const off = deviations(games).slice(0, 4);
  const traps = allTraps();
  const row = l => {
    const seen = seenIn(l, counts, true);
    const st = stateOf(prog, l.id);
    return `<a class="op-line" href="#/openingen/trainer/${l.id}"><span class="nm">${esc(l.title)}</span>${seen ? `<span class="muted small">${seen}× gehad</span>` : ''}${st === 'due' ? '<span class="tag">herhalen</span>' : ''}${dots(prog, l)}</a>`;
  };
  root.innerHTML = `<div class="home op-trainer">
    <div class="op-head"><h1>Openingstrainer</h1><a class="btn btn-small" href="#/openingen">${ICON.chart} Mijn resultaten</a></div>
    <div class="muted">Oefen je eigen opening tot je hem uit je hoofd kent. Bij elke zet staat waarom, en aan het eind zie je wat je plan is.</div>
    <div class="card op-next">
      <a class="mini" href="#/openingen/trainer/${best.id}" aria-hidden="true" tabindex="-1">${miniBoardHtml(mark.fen, { orientation: best.color === 'w' ? 'white' : 'black', lastMove: [mark.from, mark.to] })}</a>
      <div class="txt"><div class="muted small">${esc(course.title)}</div><h2>${esc(best.title)}</h2><p>${why}</p>
      <a class="btn btn-green" href="#/openingen/trainer/alles">Begin</a></div>
    </div>
    ${off.length ? `<h2 class="tr-group">Hier wijk je af <span class="muted small">jouw zet in je partijen, en wat je in de trainer speelt</span></h2>
    <div class="card op-off">${off.map(o => {
      const l = lineById(o.line);
      const m = l.moves.find(x => x.san === o.want && x.color === l.color && l.moves.indexOf(x) >= o.ply - 1) || l.moves[o.ply - 1];
      const prev = l.moves[l.moves.indexOf(m) - 1];
      return `<a href="#/openingen/trainer/${o.line}"><div>${prev ? `Na <b>${esc(prev.san)}</b> speelde` : 'Je speelde'}${prev ? ' je' : ''} <b>${esc(o.san)}</b>, in de trainer is het <b>${esc(o.want)}</b>.<div class="muted small">${esc(o.note)}</div></div><span class="cnt"><b>${o.n}×</b><small>${o.win} gewonnen</small></span></a>`;
    }).join('')}</div>` : ''}
    <h2 class="tr-group">Je openingen</h2>
    <div class="op-courses">${courses.map(c => {
      const done = c.lines.filter(l => isLearned(prog, l.id)).length;
      return `<details class="card op-course"><summary><span class="mod-icon">${pieceIcons(c.icon)}</span><span class="t"><b>${esc(c.title)}</b><small>${esc(c.sub)} · ${done} van ${c.lines.length} geleerd</small></span>${ICON.next}</summary>
        <div class="mod-prog"><div style="width:${((100 * done) / c.lines.length).toFixed(0)}%"></div></div>
        <div class="op-intro"><span>${esc(c.intro)}</span><a class="btn btn-small" href="#/openingen/trainer/${c.id}">Oefen deze opening</a></div>
        <div class="op-lines">${[...c.lines].sort((a, b) => (b.n + seenIn(b, counts) / 2) - (a.n + seenIn(a, counts) / 2)).map(row).join('')}</div></details>`;
    }).join('')}</div>
    <h2 class="tr-group">Valletjes <span class="muted small">zie je ze aankomen, en kun je ze zelf gebruiken?</span></h2>
    <div class="card op-traps">${traps.map(t => `<a class="op-line" href="#/openingen/trainer/${t.id}"><span class="colordot ${t.color}"></span><span class="nm">${esc(t.title)}</span>${dots(prog, t)}</a>`).join('')}</div>
    <p class="muted small op-foot">Alle zetten zijn nagerekend met Stockfish. ${games.length ? `De aantallen komen uit ${games.length} van je partijen.` : ''}</p>
  </div>`;
}

// Eén regel voor het overzicht van een analyse: waar week je in deze partij af? null = niets te melden
export function offLine(analysis) {
  const o = analysis.playerColor ? whereOff(analysis.pgn, analysis.playerColor) : null;
  return o?.who === 'me' && o.ply <= 20 ? o : null;
}
