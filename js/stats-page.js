// Geavanceerde statistieken (opening, tactiek, strategie, eindspel, partijrating) en de verzameling briljante zetten.
import { Chessground } from '../vendor/chessground.js';
import * as store from './store.js';
import { $, $$, h, esc as escRaw, fmtDate, figHtml as esc, waitPage, skeleton } from './util.js';
import { CLS } from '../lib/review.js';
import { parseGame } from '../lib/game.js';
import { advancedStats, SKILLS, SKILL_NL } from '../lib/skills.js';
import { clsIcon } from './icons.js';
import { info } from './glossary.js';
import { clsBadge, hexA } from './board-ui.js';

const SPEED = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Per dag' };
const GRADE_TEXT = {
  best: 'Veel beter dan je tegenstanders', excellent: 'Beter dan je tegenstanders', good: 'Ongeveer even goed als je tegenstanders',
  inaccuracy: 'Iets zwakker dan je tegenstanders', mistake: 'Zwakker dan je tegenstanders', blunder: 'Hier valt het meest te winnen',
};
const TREND = { up: '<span class="trend up">▲ gaat vooruit</span>', down: '<span class="trend down">▼ gaat achteruit</span>', flat: '<span class="trend">● blijft gelijk</span>' };
const TRAIN = { opening: ['#/openingen', 'Bekijk je openingen'], tactics: ['#/training', 'Oefen tactiek'], strategy: null, endgame: ['#/training', 'Oefen eindspelen'] };
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '');

const num = (v, unit) => (v === null || Number.isNaN(v) ? '–' : unit === '%' ? `${Math.round(v)}%` : v.toFixed(1).replace('.', ','));

// Blok voor de pagina Inzichten. all = alle analyses met een bekende kant.
export function advancedCard(all) {
  const box = h(`<div class="card adv"><div class="adv-head"><div class="section-title">Geavanceerde statistieken ${info('skills')}</div><div class="adv-speeds"></div></div><div class="adv-body"></div></div>`);
  const items = all.filter(a => !a.summaryOnly || a.review).sort(byDate);
  const speeds = Object.keys(SPEED).filter(k => items.filter(a => a.timeClass === k).length >= 3);
  let speed = null;
  const paint = () => {
    $('.adv-speeds', box).innerHTML = speeds.length > 1
      ? [['', 'Alles'], ...speeds.map(k => [k, SPEED[k]])].map(([k, t]) => `<button type="button" class="btn btn-small ${(speed || '') === k ? 'btn-on' : ''}" data-k="${k}">${t}</button>`).join('') : '';
    $$('.adv-speeds [data-k]', box).forEach(b => b.addEventListener('click', () => { speed = b.dataset.k || null; paint(); }));
    const st = advancedStats(speed ? items.filter(a => a.timeClass === speed) : items);
    const body = $('.adv-body', box);
    if (!st || st.n < 3) { body.innerHTML = '<div class="muted">Analyseer minstens 3 partijen, dan zie je hier hoe sterk je opening, tactiek, strategie en eindspel zijn.</div>'; return; }
    body.innerHTML = `${ratingLine(st)}<div class="skill-grid">${SKILLS.map(k => skillCard(k, st.skills[k])).join('')}</div>
      <div class="muted small">Over ${st.n} partijen. Laatste partijen tellen het meest: de beoordeling gaat over je laatste 20, de trend vergelijkt je laatste 10 met de 10 daarvoor.</div>`;
  };
  paint();
  return box;
}

function skillCard(k, s) {
  const link = TRAIN[k];
  return `<div class="skill">
    <div class="skill-top">${s.grade ? clsIcon(s.grade, 30) : '<span class="no-grade">–</span>'}<div><b>${SKILL_NL[k]}</b><div class="muted small">${s.grade ? GRADE_TEXT[s.grade] : 'Nog te weinig partijen'}</div></div>${s.trend ? TREND[s.trend] : ''}</div>
    <table><tr><th></th><th>jij</th><th>zij</th></tr>${s.parts.map(([label, unit, v]) => {
      const cmp = v.me === null || v.opp === null || Math.abs(v.me - v.opp) < (unit === '%' ? 5 : 0.15) ? '' : (v.me > v.opp) === (unit !== 'low') ? 'win' : 'lose';
      return `<tr><td>${label}</td><td class="${cmp}">${num(v.me, unit)}</td><td class="muted">${num(v.opp, unit)}</td></tr>`;
    }).join('')}</table>
    ${link ? `<a href="${link[0]}">${link[1]}</a>` : ''}</div>`;
}

// Partijrating per partij (stippen) met je echte rating als lijn
function ratingLine({ ratings }) {
  if (ratings.length < 3) return '';
  const xs = ratings.slice(-40);
  const all = xs.flatMap(r => [r.game, r.rating]).filter(Boolean);
  const lo = Math.floor(Math.min(...all) / 100) * 100;
  const hi = Math.ceil(Math.max(...all) / 100) * 100;
  const W = 900;
  const H = 150;
  const x = i => 14 + (i / Math.max(1, xs.length - 1)) * (W - 28); // marge = straal van een stip plus wat lucht
  const y = v => H - 14 - ((v - lo) / Math.max(1, hi - lo)) * (H - 28);
  const mean = Math.round(xs.slice(-10).reduce((a, r) => a + r.game, 0) / Math.min(10, xs.length) / 10) * 10;
  return `<div class="gr-line"><div class="gr-text"><b>${mean}</b><span class="muted small">gemiddelde partijrating, laatste ${Math.min(10, xs.length)} partijen ${info('gamerating')}</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Partijrating per partij">
      <polyline points="${xs.map((r, i) => (r.rating ? `${x(i).toFixed(1)},${y(r.rating).toFixed(1)}` : '')).filter(Boolean).join(' ')}" fill="none" stroke="#c9c7c3" stroke-width="2.5"/>
      ${xs.map((r, i) => `<a href="#/game/${encodeURIComponent(r.id)}"><circle cx="${x(i).toFixed(1)}" cy="${y(r.game).toFixed(1)}" r="9" fill="#81b64c"><title>${r.game} (${fmtDate(r.date)})</title></circle></a>`).join('')}
    </svg><div class="muted small">Groene stip = partijrating, lijn = je echte rating (${lo} tot ${hi}). Tik op een stip voor de partij.</div></div>`;
}

// ---------- briljante zetten ----------
export async function renderBrilliant(root) {
  const current = waitPage(root, `<div class="home"><h1>Briljante zetten</h1><div class="muted">Laden…</div>${skeleton(4)}</div>`);
  const all = (await store.fullAnalyses()).filter(a => a.playerColor && a.review?.moves);
  if (!current()) return;
  root.innerHTML = '<div class="home"></div>';
  const home = $('.home', root);
  const found = cls => all.sort((a, b) => byDate(b, a)).flatMap(a => a.review.moves.filter(m => m.c === a.playerColor && m.cls === cls).map(m => ({ a, m })));
  const sets = { brilliant: found('brilliant'), great: found('great') };
  let cls = sets.brilliant.length || !sets.great.length ? 'brilliant' : 'great';
  let boards = [];
  let shown = 12;
  const games = new Map();
  const paint = () => {
    boards.forEach(b => b.destroy());
    boards = [];
    const list = sets[cls];
    home.innerHTML = `<h1>Briljante zetten</h1><div class="muted">Je mooiste zetten uit ${all.length} geanalyseerde partijen. Tik op een bord om de zet terug te kijken met uitleg.</div>
      <div class="adv-speeds" style="margin-top:12px">${['brilliant', 'great'].map(k => `<button type="button" class="btn btn-small ${k === cls ? 'btn-on' : ''}" data-k="${k}">${clsIcon(k, 18)} ${CLS[k].label} (${sets[k].length})</button>`).join('')}</div>
      ${list.length ? '<div class="gems"></div>' : `<div class="card">Nog geen ${cls === 'brilliant' ? 'briljante' : 'geweldige'} zetten gevonden. ${cls === 'brilliant' ? 'Een briljante zet is een goede zet waarbij je een stuk offert.' : 'Een geweldige zet is de enige goede zet in een stelling.'} Hoe meer partijen je analyseert, hoe meer kans.</div>`}`;
    $$('[data-k]', home).forEach(b => b.addEventListener('click', () => { cls = b.dataset.k; shown = 12; paint(); }));
    if (!list.length) return;
    for (const { a, m } of list.slice(0, shown)) {
      if (!games.has(a.id)) games.set(a.id, parseGame(a.pgn));
      const mv = games.get(a.id).moves[m.ply - 1];
      const color = a.playerColor === 'b' ? 'black' : 'white';
      const card = h(`<a class="gem" href="#/game/${encodeURIComponent(a.id)}?ply=${m.ply}"><div class="gem-board board-holder"><div class="cg-wrap"></div><div class="overlay"></div></div>
        <div class="gem-text"><b>${m.n}${m.c === 'w' ? '.' : '...'} ${esc(m.san)}</b><span class="muted small">tegen ${escRaw(a.opponent || 'onbekend')} · ${fmtDate(a.date)}</span></div></a>`);
      $('.gems', home).append(card);
      $('.gem-board', card).style.setProperty('--lm', hexA(CLS[cls].color, 0.55));
      boards.push(Chessground($('.cg-wrap', card), { addDimensionsCssVarsTo: $('.gem-board', card), fen: mv.fenAfter, orientation: color, viewOnly: true, coordinates: false, lastMove: [mv.from, mv.to], animation: { enabled: false } }));
      $('.overlay', card).append(clsBadge(cls, mv.to, color));
    }
    if (list.length > shown) {
      const more = h(`<button type="button" class="btn">Toon meer (nog ${list.length - shown})</button>`);
      more.addEventListener('click', () => { shown += 12; paint(); });
      home.append(more);
    }
  };
  paint();
}
