// Je verzameling mooiste zetten: briljant, geweldig, speciaal (vork, penning, ...) en lastig.
import { Chessground } from '../vendor/chessground.js';
import * as store from './store.js';
import { $, $$, h, esc as escRaw, fmtDate, figHtml as esc, waitPage, skeleton } from './util.js';
import { CLS } from '../lib/review.js';
import { parseGame } from '../lib/game.js';
import { specialMoves } from '../lib/gems.js';
import { clsIcon, goldIcon } from './icons.js';
import { clsBadge, hexA } from './board-ui.js';

const KINDS = {
  brilliant: ['Briljant', 'briljante', 'Een briljante zet is een goede zet waarbij je een stuk offert.'],
  great: ['Geweldig', 'geweldige', 'Een geweldige zet is de enige goede zet in een stelling.'],
  special: ['Speciaal', 'speciale', 'Een speciale zet heeft een eigen naam, zoals een vork, een penning of een mooie mat.'],
  tricky: ['Lastig', 'lastige', 'Een lastige zet is niet de allerbeste, maar je tegenstander moet precies het goede antwoord vinden.'],
};
const PAGE = 12;

// Speciale zetten opzoeken kost ±20 ms per partij, dus dat wordt onthouden. Verandert een analyse, dan klopt `t` niet meer.
const CACHE = 'sa.specials';
const CACHE_V = 1; // ophogen als de regels in lib/highlights.js veranderen
function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE));
    if (c?.v === CACHE_V) return c.games;
  } catch { /* opnieuw beginnen */ }
  return {};
}
function specialsOf(a, cache) {
  const t = [a.analysedAt, a.perspectiveFixedAt, a.playerColor, a.review.v].join('|');
  if (cache[a.id]?.t === t) return cache[a.id];
  try {
    return { t, s: specialMoves(a).map(x => [x.ply, x.label]) };
  } catch (e) {
    console.warn('speciale zetten', a.id, e);
    return { t, s: [] };
  }
}

export async function renderBrilliant(root) {
  const current = waitPage(root, `<div class="home"><h1>Briljante zetten</h1><div class="muted">Laden…</div>${skeleton(4)}</div>`);
  const all = (await store.fullAnalyses()).filter(a => a.playerColor && a.review?.moves);
  if (!current()) return;
  all.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  root.innerHTML = '<div class="home"></div>';
  const home = $('.home', root);
  const found = cls => all.flatMap(a => a.review.moves.filter(m => m.c === a.playerColor && m.cls === cls).map(m => ({ a, m })));
  const sets = { brilliant: found('brilliant'), great: found('great'), special: [], tricky: found('tricky') };
  let cls = ['brilliant', 'great', 'tricky'].find(k => sets[k].length) || 'brilliant';
  let busy = true; // de speciale zetten worden nog opgezocht
  let boards = [];
  let shown = PAGE;
  const games = new Map();
  const count = k => `${sets[k].length}${k === 'special' && busy ? '…' : ''}`;
  const paint = () => {
    boards.forEach(b => b.destroy());
    boards = [];
    const list = sets[cls];
    const empty = cls === 'special' && busy ? 'Je speciale zetten worden opgezocht…' : `Nog geen ${KINDS[cls][1]} zetten gevonden. Hoe meer partijen je analyseert, hoe meer kans.`;
    home.innerHTML = `<h1>Briljante zetten</h1><div class="muted">Je mooiste zetten uit ${all.length} geanalyseerde partijen. Tik op een bord om de zet terug te kijken met uitleg.</div>
      <div class="adv-speeds gem-kinds">${Object.keys(KINDS).map(k => `<button type="button" class="btn btn-small ${k === cls ? 'btn-on' : ''}" aria-pressed="${k === cls}" data-k="${k}">${k === 'special' ? goldIcon(18) : clsIcon(k, 18)} <span>${KINDS[k][0]} (<span class="cnt">${count(k)}</span>)</span></button>`).join('')}</div>
      <div class="muted small gem-about">${KINDS[cls][2]}</div>
      ${list.length ? '<div class="gems"></div>' : `<div class="card">${empty}</div>`}`;
    $$('[data-k]', home).forEach(b => b.addEventListener('click', () => { cls = b.dataset.k; shown = PAGE; paint(); }));
    for (const { a, m, label } of list.slice(0, shown)) {
      if (!games.has(a.id)) games.set(a.id, parseGame(a.pgn));
      const mv = games.get(a.id).moves[m.ply - 1];
      const color = a.playerColor === 'b' ? 'black' : 'white';
      const card = h(`<a class="gem" href="#/game/${encodeURIComponent(a.id)}?ply=${m.ply}"><div class="gem-board board-holder"><div class="cg-wrap"></div><div class="overlay"></div></div>
        <div class="gem-text">${label ? `<b class="gold-text">${escRaw(label)}</b>` : ''}<b>${m.n}${m.c === 'w' ? '.' : '...'} ${esc(m.san)}</b><span class="muted small">tegen ${escRaw(a.opponent || 'onbekend')} · ${fmtDate(a.date)}</span></div></a>`);
      $('.gems', home).append(card);
      $('.gem-board', card).style.setProperty('--lm', hexA(CLS[m.cls].color, 0.55));
      boards.push(Chessground($('.cg-wrap', card), { addDimensionsCssVarsTo: $('.gem-board', card), fen: mv.fenAfter, orientation: color, viewOnly: true, coordinates: false, lastMove: [mv.from, mv.to], animation: { enabled: false } }));
      $('.overlay', card).append(clsBadge(m.cls, mv.to, color, !!label));
    }
    if (list.length > shown) {
      const more = h(`<button type="button" class="btn">Toon meer (nog ${list.length - shown})</button>`);
      more.addEventListener('click', () => { shown += PAGE; paint(); });
      home.append(more);
    }
  };
  paint();

  // De speciale zetten, nieuwste partij eerst, zonder de pagina vast te zetten
  const cache = loadCache();
  const next = {};
  let pause = performance.now();
  for (const a of all) {
    next[a.id] = specialsOf(a, cache);
    for (const [ply, label] of next[a.id].s) {
      const m = a.review.moves[ply - 1];
      if (m && m.cls !== 'brilliant') sets.special.push({ a, m, label }); // een offer staat al bij Briljant
    }
    if (performance.now() - pause < 40) continue;
    $('[data-k="special"] .cnt', home).textContent = count('special');
    if (cls === 'special' && !boards.length && sets.special.length >= PAGE) paint();
    await new Promise(r => setTimeout(r));
    if (!home.isConnected) return;
    pause = performance.now();
  }
  busy = false;
  try { localStorage.setItem(CACHE, JSON.stringify({ v: CACHE_V, games: next })); } catch { /* vol: volgende keer opnieuw opzoeken */ }
  if (cls !== 'special') $('[data-k="special"] .cnt', home).textContent = count('special');
  else { const top = window.scrollY; paint(); window.scrollTo(0, top); }
}
