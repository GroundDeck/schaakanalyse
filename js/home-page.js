// Startpagina: je partijen als kaarten met de eindstelling, en op een breed scherm een voorbeeld ernaast.
import * as store from './store.js';
import { $, $$, h, esc, fmtDate, figHtml, waitPage, skeleton, rateDiff } from './util.js';
import { CLS, CLS_ORDER, SPECIAL, reviewGame } from '../lib/review.js';
import { reviewOptions } from '../lib/analyse-game.js';
import { ratingChanges } from '../lib/chesscom.js';
import { parseGame } from '../lib/game.js';
import { clsIcon, ICON, resultIcon, resultMark } from './icons.js';
import { graphSvg } from './board-ui.js';
import { miniBoardHtml, endPosition, lazyMiniBoards } from './mini-board.js';
import { paintDashboard } from './dashboard.js';
import * as aa from './auto-analyse.js';
import { onNews, onWork, working } from './cloud.js';
import { isPlayerName } from './find-game.js';
import { favorites, toggleFavorite, onFavorites, starButton, setStar, noteBox } from './favorites.js';

const WIDE = matchMedia('(min-width: 901px)'); // gelijk aan .games-page in css/app.css: vanaf hier staat het voorbeeld ernaast
const KEY_MOMENTS = ['blunder', 'mistake', 'miss', ...SPECIAL];

let monthsShown = 1;
let homeLoadedAt = 0;
let fromGame = 0; // scrollstand van de lijst toen je een partij opende: bij terugkomst sta je weer daar
let askedRefresh = false; // zelf op verversen gedrukt: komt er niets nieuws, dan wijzen we op zoeken via je tegenstander
let selected = null; // id van de partij in het voorbeeld (blijft staan als je terugkomt)
// zoeken en filters (blijven staan als de lijst opnieuw getekend wordt)
const NO_FILTER = { fav: false, q: '', result: '', speed: '', color: '', moves: '' };
let filters = { ...NO_FILTER };
let moreFilters = false;
const RESULTS = [['win', 'Alleen gewonnen partijen'], ['loss', 'Alleen verloren partijen'], ['draw', 'Alleen remises']];
const FILTER_SELECTS = [
  ['speed', 'Tempo', [['', 'Alle tempo\'s'], ['bullet', 'Bullet'], ['blitz', 'Blitz'], ['rapid', 'Rapid'], ['daily', 'Daily']]],
  ['color', 'Kleur', [['', 'Wit en zwart'], ['w', 'Ik had wit'], ['b', 'Ik had zwart']]],
  ['moves', 'Zetten', [['', 'Alle partijen'], ['brilliant', 'Met een briljante zet'], ['great', 'Met een geweldige zet'], ['blunder', 'Met een blunder'], ['noblunder', 'Zonder blunder'], ['missed', 'Met een gemiste kans'], ['analysed', 'Geanalyseerd'], ['todo', 'Nog niet geanalyseerd']]],
];

// Naam van de opening: uit de analyse, anders uit de chess.com-link in de PGN (ECOUrl)
function openingOf(g, a) {
  const n = a?.review?.opening?.name || a?.opening;
  if (n) return typeof n === 'string' ? n : n.name || '';
  const url = /\[ECOUrl\s+"[^"]*\/openings\/([^"]+)"\]/.exec(g.pgn || '')?.[1];
  return url ? decodeURIComponent(url).replace(/-/g, ' ') : '';
}
const opponentOf = g => (g.playerColor === 'w' ? g.black : g.white);
const movesOf = g => Math.ceil(g.plies / 2);

function dayOf(iso) {
  const d = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  const time = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  if (days === 0) return `Vandaag ${time}`;
  if (days === 1) return `Gisteren ${time}`;
  return fmtDate(iso);
}

const shell = () => `<div class="games-page">
    <div class="games-main">
      <div class="home-head"><h1>Partijen</h1>
        <div class="home-tools">
          <button class="btn icon-btn" id="refresh" title="Nieuwe partijen ophalen bij chess.com" aria-label="Verversen">${ICON.refresh}</button>
          <a class="btn" href="#/pgn">${ICON.plus}<span>Nieuwe partij</span></a>
          <a class="btn icon-btn only-phone" href="#/instellingen" aria-label="Instellingen">${ICON.gear}</a>
        </div></div>
      <div id="dash"></div>
      <div id="filters"></div>
      <div id="pend"></div>
      <div id="games">${skeleton(7)}</div>
    </div>
    <aside class="games-side" id="side" aria-label="Voorbeeld van de gekozen partij"></aside>
  </div>`;

export async function renderHome(app) {
  const user = store.setting('user');
  homeLoadedAt = Date.now();
  const current = waitPage(app, shell());
  // Eerst de eigen kopie van de vorige keer tonen (meteen), en ondertussen bij chess.com verversen.
  const freshP = store.recentGames(user, monthsShown, 45000, true);
  freshP.catch(() => {});
  let favs = new Map(); // id -> favoriet
  const favP = favorites();
  const doneP = store.allAnalyses().then(list => new Map(list.map(a => [a.id, a])));
  let done = new Map();
  let ready = false; // zijn de analyses gelezen? Bij heel veel partijen verschijnt de lijst er alvast zonder
  const [kept] = await Promise.all([
    store.cachedRecentGames(user, monthsShown).catch(() => null),
    favP.then(m => { favs = m; }),
    Promise.race([doneP.then(m => { done = m; ready = true; }), new Promise(r => setTimeout(r, 400))]),
  ]);
  if (!current()) return; // intussen al naar een andere pagina
  app.innerHTML = shell();
  const asked = askedRefresh;
  askedRefresh = false;
  $('#refresh', app).addEventListener('click', () => { askedRefresh = true; refreshHome(app); });
  const box = $('#games', app);
  const pend = $('#pend', app);
  const spin = $('#refresh', app);
  spin.classList.add('busy');
  freshP.catch(() => {}).then(() => spin.classList.remove('busy'));
  // Het dashboard heeft ook de vorige maand nodig (een week kan over de maandwisseling lopen). Eerst de eigen kopie, dan vers.
  const dash = $('#dash', app);
  const months = Math.max(2, monthsShown);
  const drawDash = list => { if (dash.isConnected && list) paintDashboard(dash, list); };
  const freshDash = freshP.then(() => store.recentGames(user, months)).catch(() => null);
  store.cachedRecentGames(user, months).catch(() => null).then(drawDash)
    .then(() => freshDash).then(list => { drawDash(list); if (!$('.dash', dash)) dash.hidden = true; });
  const side = $('#side', app);
  const cached = kept?.length ? kept : null;
  let games;
  try {
    games = cached || await freshP;
  } catch (e) {
    box.innerHTML = `<div class="err">Kon je partijen niet laden: ${esc(e.message)}</div><div style="margin-top:10px"><button class="btn" id="retry">Opnieuw proberen</button></div>`;
    $('#retry', box).addEventListener('click', () => renderHome(app));
    return;
  }
  if (!box.isConnected) return; // intussen al naar een andere pagina
  if (!games.length) { box.innerHTML = '<div class="muted">Geen partijen gevonden. <a class="linkbtn" href="#/pgn">Zoek via je tegenstander</a></div>'; return; }

  // Een partij die bij je tegenstander is gevonden, kan hier al bewaard of geanalyseerd zijn voordat hij in je eigen lijst bij
  // chess.com staat: die zetten we er zelf bij.
  const withAnalysed = list => {
    const have = new Set(list.map(g => g.id));
    const since = list.at(-1)?.endTime || 0;
    const extra = [...done.values(), ...store.foundGames(user).filter(g => !done.has(g.id))].filter(a => a.source === 'chess.com' && a.pgn && !have.has(a.id) && a.endTime > since
      && (a.playerColor === 'w' ? a.white : a.playerColor === 'b' ? a.black : null)?.name?.toLowerCase() === user.toLowerCase());
    return extra.length ? [...list, ...extra].sort((a, b) => b.endTime - a.endTime) : list;
  };
  let changes = ratingChanges(games); // ratingverschil per partij; de oudste van elk tempo vult loadRatings aan
  games = withAnalysed(games);

  // Met het favorietenfilter aan zie je ze allemaal, ook uit maanden die (nog) niet geladen zijn
  const favSeen = new Map(); // ook wat je net uitzette: die partij staat er nog
  const pool = () => {
    for (const [id, f] of favs) favSeen.set(id, f);
    if (!filters.fav) return games;
    const have = new Set(games.map(g => g.id));
    const older = [...favs.values()].filter(f => !have.has(f.id) && (f.game.source === 'pgn' || f.game.player === user.toLowerCase())).map(f => f.game);
    return older.length ? [...games, ...older].sort((a, b) => b.endTime - a.endTime) : games;
  };
  const byId = id => games.find(g => g.id === id) || favSeen.get(id)?.game;
  const deltaOf = g => changes.get(g.id) ?? favSeen.get(g.id)?.delta ?? null;
  const urlOf = (g, ply = null) => `#/game/${g.id}?u=${encodeURIComponent(user)}${ply ? `&ply=${ply}` : ''}`;
  const accOf = (g, pc) => {
    const a = done.get(g.id);
    if (!a || !pc) return null;
    const v = a.review?.summary?.[pc]?.accuracy ?? a.accuracy?.[pc] ?? (a.playerColor === pc ? a.playerAccuracy : null) ?? null;
    return v === null ? null : Math.round(v);
  };
  const accBar = (g, acc) => {
    const opp = accOf(g, g.playerColor === 'w' ? 'b' : 'w');
    return `<span class="g-acc"><b>${acc}%</b> jij</span><span class="g-bar ${g.outcome}"><span style="width:${acc}%"></span></span>${opp === null ? '' : `<span class="g-opp">${opp}% tegenstander</span>`}`;
  };
  const busy = (icon, where, pct) => `<span class="row-busy" title="${where === 'Cloud' ? 'Wordt in de cloud berekend' : 'Wordt op dit apparaat berekend'}">${icon}${where} ${pct}%</span><span class="g-bar busy"><span style="width:${pct}%"></span></span>`;
  const status = (g, s) => {
    if (!ready) return '<span class="g-wait"></span>';
    const acc = accOf(g, g.playerColor);
    if (done.has(g.id)) return acc === null ? '<span class="muted small">Geanalyseerd</span>' : accBar(g, acc);
    if (s.current?.id === g.id) {
      const pct = Math.round((100 * s.current.k) / Math.max(1, s.current.n));
      return busy(ICON.device, 'Dit apparaat', pct);
    }
    const w = working();
    if (w.now?.id === g.id) return busy(ICON.cloud, 'Cloud', Math.round((100 * w.now.k) / Math.max(1, w.now.n)));
    // loopt er een rij: "Nu" zet deze partij vooraan (de huidige wordt even onderbroken)
    const now = label => `<button type="button" class="btn btn-small" data-now title="Deze partij nu analyseren, daarna verder met de rij">${label}</button>`;
    if (s.ids.has(g.id)) return `<span class="queued"><span class="muted small">in de rij</span>${now('Nu')}</span>`;
    if (w.ids.has(g.id)) return `<span class="g-where muted small">${ICON.cloud}in de rij</span>`;
    if (s.running && aa.isAnalysable(g)) return now('Analyseer');
    return '<span class="muted small">Nog niet geanalyseerd</span>';
  };
  const myRating = g => (g.playerColor === 'w' ? g.white : g.playerColor === 'b' ? g.black : null)?.rating;
  // je nieuwe rating na deze partij, met het verschil
  const rateHtml = g => (g.rated && myRating(g) ? `Rating <b>${esc(myRating(g))}</b> ${rateDiff(deltaOf(g))}` : '');
  const youHad = c => (c ? `<span class="you-had ${c}" title="Jouw kleur">${c === 'w' ? 'wit' : 'zwart'}</span>` : '');
  // je notitie bij een favoriet komt op de plek van de opening
  const topLine = g => (favs.get(g.id)?.note ? `<span class="g-line g-note">${ICON.note}${esc(favs.get(g.id).note)}</span>`
    : `<span class="g-line">${esc(openingOf(g, done.get(g.id)) || g.howNl)}</span>`);
  const cardHtml = (g, s) => {
    const opp = opponentOf(g);
    return `<div class="g-card${g.id === selected ? ' sel' : ''}" data-id="${g.id}">
      <div class="g-board"><div class="mini" data-mini="${g.id}"></div>${resultIcon(g.outcome)}</div>
      <div class="g-info">
        <a class="g-name" href="${urlOf(g)}"><small>tegen</small> ${esc(opp.name)}</a>
        ${topLine(g)}
        <span class="g-line">${youHad(g.playerColor)}${dayOf(g.date)}</span>
        <span class="g-line g-rate">${rateHtml(g)}</span>
      </div>
      <div class="g-st">${status(g, s)}</div>${starButton(favs.has(g.id))}</div>`;
  };

  // ---------- balk: nog te analyseren / bezig ----------
  const paintPend = s => {
    if (!ready) return;
    const todo = games.filter(g => !done.has(g.id) && aa.isAnalysable(g));
    const w = working();
    if (s.running) {
      const cur = s.current;
      const pct = cur ? (100 * (s.done + cur.k / Math.max(1, cur.n))) / Math.max(1, s.total) : (100 * s.done) / Math.max(1, s.total);
      pend.innerHTML = `<div class="new-games"><div><b class="g-where">${ICON.device}Dit apparaat: partij ${Math.min(s.done + 1, s.total)} van ${s.total}</b>${cur?.opponent ? ` <span class="muted">(tegen ${esc(cur.opponent)})</span>` : ''}${w.ids.size ? `<div class="g-where small">${ICON.cloud}Cloud: nog ${w.ids.size} in de rij</div>` : ''}
        <div class="progress"><div style="width:${pct.toFixed(0)}%"></div></div></div>
        <button class="btn btn-small" id="pend-stop">Stoppen</button></div>`;
      $('#pend-stop', pend).addEventListener('click', () => aa.stop());
    } else if (w.now) {
      const left = w.ids.size - 1;
      pend.innerHTML = `<div class="new-games"><div><b class="g-where">${ICON.cloud}De cloud berekent ${left ? `${w.ids.size} potjes` : 'je potje'}</b> <span class="muted">Nu tegen ${esc(w.now.opponent || '?')}. Je hoeft de app niet open te houden.</span>
        <div class="progress"><div style="width:${((100 * w.now.k) / Math.max(1, w.now.n)).toFixed(0)}%"></div></div></div>
        ${todo.length ? '<button class="btn btn-small" id="pend-here" title="Ook dit apparaat laten rekenen, dan is het sneller klaar">Help mee</button>' : ''}</div>`;
      $('#pend-here', pend)?.addEventListener('click', () => aa.enqueue(todo, { fast: true }));
    } else if (todo.length) {
      pend.innerHTML = `<div class="new-games"><div><b>${todo.length} ${todo.length === 1 ? 'partij is' : 'partijen zijn'} nog niet geanalyseerd.</b> <span class="muted">Daarna ${todo.length === 1 ? 'telt hij' : 'tellen ze'} mee in je training en inzichten.</span></div>
        <button class="btn btn-small btn-green" id="pend-all">${todo.length === 1 ? 'Analyseer' : `Alle ${todo.length} analyseren`}</button></div>`;
      $('#pend-all', pend).addEventListener('click', () => aa.enqueue(todo, { fast: true }));
    } else {
      pend.innerHTML = '';
    }
  };

  // ---------- voorbeeld naast de kaarten ----------
  const TITLE = { win: 'Gewonnen van', loss: 'Verloren van', draw: 'Remise tegen' };
  const paintSide = () => {
    if (!WIDE.matches) { side.innerHTML = ''; return; }
    const g = byId(selected);
    if (!g) { side.innerHTML = '<div class="muted">Kies een partij om hem hier te bekijken.</div>'; return; }
    const a = done.get(g.id);
    const pc = g.playerColor || 'w';
    const end = endPosition(g);
    const opening = openingOf(g, a);
    const acc = c => { const v = accOf(g, c); return v === null ? '–' : `${v}%`; };
    const other = pc === 'w' ? 'b' : 'w';
    side.innerHTML = `
      <div class="s-head">
        <div class="mini">${miniBoardHtml(end.fen, { orientation: pc === 'b' ? 'black' : 'white', lastMove: end.lastMove })}</div>
        <div class="s-text">
          <div class="s-title">${resultIcon(g.outcome)}<h2>${TITLE[g.outcome] || 'Partij tegen'} ${esc(opponentOf(g).name)}</h2>${starButton(favs.has(g.id))}</div>
          <div class="muted">${esc(g.howNl ? g.howNl[0].toUpperCase() + g.howNl.slice(1) : 'Afgelopen')} na ${movesOf(g)} zetten${opening ? `, ${esc(opening)}` : ''}</div>
          <div>${youHad(g.playerColor)}</div>
          <div class="g-rate" id="s-rate">${rateHtml(g)}</div>
          ${a ? `<div class="s-acc"><div><b>${acc(pc)}</b><span>jij</span></div><div class="muted"><b>${acc(other)}</b><span>${esc(opponentOf(g).name)}</span></div></div>` : `<div class="muted small">Tegenstander: rating ${esc(opponentOf(g).rating ?? '?')}</div>`}
        </div></div>
      <div id="s-note"></div><div id="s-more"></div>
      <a class="btn btn-green big" href="${urlOf(g)}">${a ? 'Start de analyse' : 'Analyseer deze partij'} ${ICON.next}</a>`;
    $('#s-note', side).replaceWith(noteBox(g.id));
    if (!a?.positions || !a.review?.moves) return;
    const more = $('#s-more', side);
    try {
      const game = parseGame(a.pgn);
      const review = reviewGame(game, a.positions, reviewOptions(a, game, {}));
      const go = ply => { location.hash = urlOf(g, ply); };
      more.append(graphSvg(review, { width: more.clientWidth, height: 84, me: pc, game, onPick: i => go(Math.max(1, i)) }));
    } catch (e) { console.warn('voorbeeldgrafiek', e); }
    const counts = a.review.summary?.[pc]?.counts || {};
    more.append(h(`<div class="s-counts">${CLS_ORDER.filter(k => counts[k]).map(k => `<span title="${CLS[k].label}">${clsIcon(k, 22)}${counts[k]}</span>`).join('')}</div>`));
    const key = a.review.moves.filter(m => m.c === pc && KEY_MOMENTS.includes(m.cls));
    if (key.length) {
      more.append(h('<h3>Belangrijke momenten</h3>'));
      more.append(h(`<div class="s-moments">${key.slice(0, 8).map(m => `<a href="${urlOf(g, m.ply)}">${clsIcon(m.cls, 24)}<b>${figHtml(`${m.n}${m.c === 'w' ? '.' : '...'} ${m.san}`)}</b><span>${figHtml(m.text)}</span>${ICON.next}</a>`).join('')}</div>`));
    }
  };
  const select = id => {
    selected = id;
    for (const c of $$('.g-card', box)) c.classList.toggle('sel', c.dataset.id === id);
    paintSide();
    side.scrollTop = 0;
  };

  // ---------- zoeken en filters ----------
  const countsOf = g => {
    const a = done.get(g.id);
    return a ? (a.review?.summary?.[g.playerColor]?.counts || (a.playerColor === g.playerColor ? a.counts : null) || {}) : null;
  };
  const matches = g => {
    const f = filters;
    if (f.fav && !favs.has(g.id)) return false;
    if (f.result && g.outcome !== f.result) return false;
    if (f.speed && g.timeClass !== f.speed) return false;
    if (f.color && g.playerColor !== f.color) return false;
    if (f.moves) {
      const c = countsOf(g);
      if (f.moves === 'todo') return !c;
      if (!c) return false;
      if (f.moves === 'noblunder' && c.blunder) return false;
      if (!['noblunder', 'analysed'].includes(f.moves) && !c[f.moves === 'missed' ? 'miss' : f.moves]) return false;
    }
    if (f.q) {
      const hay = `${opponentOf(g)?.name || ''} ${openingOf(g, done.get(g.id))} ${g.howNl || ''} ${favs.get(g.id)?.note || ''}`.toLowerCase();
      if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
    }
    return true;
  };
  const filterBar = $('#filters', app);
  const extraOn = () => FILTER_SELECTS.some(([k]) => filters[k]);
  const paintFilters = () => {
    const opps = [...new Set(games.map(g => opponentOf(g)?.name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    filterBar.innerHTML = `<div class="filters">
      <label class="f-search">${ICON.search}<input type="search" id="f-q" list="f-opps" placeholder="Zoek tegenstander, opening of notitie" aria-label="Zoek tegenstander, opening of notitie" value="${esc(filters.q)}" autocomplete="off" enterkeyhint="search"></label>
      <datalist id="f-opps">${opps.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      ${RESULTS.map(([v, t]) => `<button type="button" class="btn f-btn ${v}" data-r="${v}" aria-pressed="${filters.result === v}" aria-label="${t}" title="${t}">${resultMark(v)}</button>`).join('')}
      <button type="button" class="btn f-btn f-fav" id="f-fav" aria-pressed="${filters.fav}" aria-label="Alleen favorieten" title="Alleen favorieten">${ICON.fav}</button>
      <button type="button" class="btn f-btn${extraOn() ? ' on' : ''}" id="f-more" aria-expanded="${moreFilters}" aria-label="Meer filters" title="Meer filters">${ICON.gear}</button>
    </div>
    <div class="filters f-extra${moreFilters ? '' : ' hidden'}">
      ${FILTER_SELECTS.map(([k, label, opts]) => `<select data-f="${k}" aria-label="${label}" class="${filters[k] ? 'on' : ''}">${opts.map(([v, t]) => `<option value="${v}" ${filters[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`).join('')}
    </div><div class="filter-info muted small" id="f-info"></div>`;
    $('#f-q', filterBar).addEventListener('input', e => { filters.q = e.target.value.trim(); paint(); });
    $$('[data-r]', filterBar).forEach(b => b.addEventListener('click', () => {
      filters.result = filters.result === b.dataset.r ? '' : b.dataset.r;
      $$('[data-r]', filterBar).forEach(x => x.setAttribute('aria-pressed', filters.result === x.dataset.r));
      paint();
    }));
    $('#f-fav', filterBar).addEventListener('click', e => {
      filters.fav = !filters.fav;
      e.currentTarget.setAttribute('aria-pressed', filters.fav);
      paint();
    });
    $('#f-more', filterBar).addEventListener('click', e => {
      moreFilters = !moreFilters;
      $('.f-extra', filterBar).classList.toggle('hidden', !moreFilters);
      e.currentTarget.setAttribute('aria-expanded', moreFilters);
    });
    $$('select[data-f]', filterBar).forEach(sel => sel.addEventListener('change', e => {
      filters[sel.dataset.f] = e.target.value;
      sel.classList.toggle('on', !!e.target.value);
      $('#f-more', filterBar).classList.toggle('on', extraOn());
      paint();
    }));
  };

  // ---------- kaarten ----------
  let io = null;
  let nothingNew = false;
  // Staat je potje er (nog) niet bij? Dan is het vaak al te vinden bij je tegenstander.
  const missHint = n => {
    const q = filters.q;
    if (q) {
      const known = games.some(g => opponentOf(g)?.name?.toLowerCase() === q.toLowerCase());
      return isPlayerName(q) && (!n || known) ? `<span>Potje niet erbij? <a class="linkbtn" href="#/pgn?tegen=${encodeURIComponent(q)}">Zoek bij ${esc(q)} op chess.com</a></span>` : '';
    }
    return nothingNew && !filters.fav ? '<span>Niets nieuws. Mis je een potje? <a class="linkbtn" href="#/pgn">Zoek via je tegenstander</a></span>' : '';
  };
  const paintInfo = (n, total) => {
    const fi = $('#f-info', filterBar);
    const others = Object.entries(filters).some(([k, v]) => k !== 'fav' && v);
    const count = !filters.fav ? `${n} van ${total} partijen` : others ? `${n} van ${favs.size} favorieten` : `${n} ${n === 1 ? 'favoriet' : 'favorieten'}`;
    fi.innerHTML = filters.fav || others ? `${count} <button type="button" class="linkbtn" id="f-reset">Filters wissen</button> ` : '';
    fi.insertAdjacentHTML('beforeend', missHint(n));
    $('#f-reset', fi)?.addEventListener('click', () => { filters = { ...NO_FILTER }; paintFilters(); paint(); });
  };
  const paint = (s = aa.state()) => {
    const all = pool();
    const shown = all.filter(matches);
    paintInfo(shown.length, all.length);
    if (!shown.some(g => g.id === selected)) selected = shown[0]?.id || null;
    const none = !filters.fav ? 'Geen partijen gevonden met deze filters. Zoek je verder terug? Laad dan oudere partijen.'
      : favs.size ? 'Geen favorieten gevonden met deze filters.' : 'Je hebt nog geen favorieten. Tik op de ster bij een partij, dan vind je hem hier altijd terug.';
    box.innerHTML = `${shown.length ? '' : `<div class="muted" style="padding:6px 0 14px">${none}</div>`}
      <div class="g-grid">${shown.map(g => cardHtml(g, s)).join('')}${filters.fav ? '' : '<button type="button" class="g-more" id="more">Oudere partijen laden</button>'}</div>`;
    io?.disconnect();
    io = lazyMiniBoards(byId);
    $$('[data-mini]', box).forEach(el => io.observe(el));
    $('#more', box)?.addEventListener('click', e => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = 'Laden…';
      monthsShown++;
      renderHome(app);
    });
    paintPend(s);
    paintSide();
  };
  // Favoriet aan of uit. Met het filter aan blijft een uitgezette partij nog even staan: zo is een misklik te herstellen.
  const toggleFav = g => toggleFavorite(g, deltaOf(g)).catch(err => console.warn('Favoriet bewaren', err));
  const paintStars = () => {
    for (const card of $$('.g-card', box)) {
      setStar($('[data-fav]', card), favs.has(card.dataset.id));
      $('.g-line', card).replaceWith(h(topLine(byId(card.dataset.id))));
    }
    const b = $('[data-fav]', side);
    if (b) setStar(b, favs.has(selected));
    if (filters.fav) paintInfo(pool().filter(matches).length);
  };
  const offFavs = onFavorites(async () => {
    if (!box.isConnected) { offFavs(); return; }
    favs = await favorites();
    if (box.isConnected) paintStars();
  });
  side.addEventListener('click', e => {
    const g = e.target.closest('[data-fav]') && byId(selected);
    if (g) toggleFav(g);
  });
  box.addEventListener('click', e => {
    const card = e.target.closest('.g-card');
    const g = card && byId(card.dataset.id);
    if (!g) return;
    // knop "Nu"/"Analyseer" terwijl er een rij loopt: niet naar de partij gaan, maar hem vooraan zetten
    if (e.target.closest('[data-fav]')) { toggleFav(g); return; }
    if (e.target.closest('[data-now]')) { e.preventDefault(); aa.prioritize(g); return; }
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // nieuw tabblad
    e.preventDefault();
    // met een voorbeeld ernaast: eerst kiezen, nog een keer klikken = openen
    if (WIDE.matches && g.id !== selected) select(g.id);
    else { fromGame = window.scrollY; location.hash = urlOf(g); }
  });
  // de stand per kaart bijwerken zonder de hele lijst opnieuw te tekenen (dat zou je scrollpositie of klik verstoren)
  const paintStatus = s => {
    for (const card of $$('.g-card', box)) {
      const g = byId(card.dataset.id);
      if (!g) continue;
      const html = status(g, s);
      const st = $('.g-st', card);
      if (st.dataset.html !== html) { st.dataset.html = html; st.innerHTML = html; }
    }
  };
  // Ratingverschillen aanvullen met de partijen vóór deze lijst
  const loadRatings = () => store.ratingChangesFor(user, games).then(m => {
    if (!box.isConnected) return;
    changes = m;
    for (const card of $$('.g-card', box)) {
      const g = byId(card.dataset.id);
      if (g) $('.g-rate', card).innerHTML = rateHtml(g);
    }
    const g = byId(selected);
    if (g && $('#s-rate', side)) $('#s-rate', side).innerHTML = rateHtml(g);
  }).catch(() => { /* chess.com even niet bereikbaar: dan zonder de ontbrekende verschillen */ });

  // Pijltje omhoog/omlaag: de vorige of volgende partij in het voorbeeld; Enter opent hem, S geeft hem een ster.
  let sideT = null;
  let sideAt = 0;
  const onKey = e => {
    if (!box.isConnected) { window.removeEventListener('keydown', onKey); return; }
    if (!WIDE.matches || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.target.closest?.('input, select, textarea, dialog') || $('dialog[open]')) return;
    if (e.key === 'Enter') {
      const g = byId(selected);
      if (!g || e.target.closest?.('a, button')) return; // een knop of link met de focus doet zijn eigen ding
      e.preventDefault();
      fromGame = window.scrollY;
      location.hash = urlOf(g);
      return;
    }
    if (e.key === 's' || e.key === 'S') { const g = byId(selected); if (g) toggleFav(g); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const cards = $$('.g-card', box);
    if (!step || !cards.length) return;
    e.preventDefault();
    const more = $('#more', box);
    const onMore = document.activeElement === more;
    document.activeElement?.blur(); // anders zou Enter de knop of link met de focus indrukken
    const i = cards.findIndex(c => c.dataset.id === selected);
    const card = cards[onMore && step < 0 ? i : i + step];
    if (!card) {
      // onderaan: door naar "Oudere partijen laden" (Enter laadt ze); bovenaan: helemaal terug naar boven
      if (step > 0) more?.focus(); else window.scrollTo(0, 0);
      return;
    }
    cards[i]?.classList.remove('sel');
    card.classList.add('sel');
    card.scrollIntoView({ block: 'nearest' });
    selected = card.dataset.id;
    // Houd je de toets ingedrukt, dan het (zwaardere) voorbeeld niet bij elke partij tekenen
    clearTimeout(sideT);
    const show = () => { sideAt = Date.now(); if (box.isConnected) { paintSide(); side.scrollTop = 0; } };
    if (Date.now() - sideAt > 200) show(); else sideT = setTimeout(show, 120);
  };
  window.addEventListener('keydown', onKey);

  paintFilters();
  paint();
  if (!cached) loadRatings();
  if (fromGame) { window.scrollTo(0, fromGame); fromGame = 0; }
  if (!ready) doneP.then(m => { if (!box.isConnected) return; done = m; ready = true; games = withAnalysed(games); paint(); });
  const offWork = onWork(() => {
    if (!box.isConnected) { offWork(); return; }
    paintStatus(aa.state());
    paintPend(aa.state());
  });
  const offNews = onNews(async () => { // potjes die een ander apparaat berekende
    if (!box.isConnected) { offNews(); return; }
    const m = new Map((await store.allAnalyses()).map(a => [a.id, a]));
    if (box.isConnected && ready) { done = m; games = withAnalysed(games); paint(); }
  });
  const offUpgrade = store.onUpgraded(async () => {
    offUpgrade();
    const m = new Map((await store.allAnalyses()).map(a => [a.id, a]));
    if (box.isConnected) { done = m; paintStatus(aa.state()); paintSide(); }
  });
  const onWide = () => { if (box.isConnected) paintSide(); else WIDE.removeEventListener('change', onWide); };
  WIDE.addEventListener('change', onWide);
  // live bijwerken terwijl er op de achtergrond geanalyseerd wordt
  const unsub = aa.onChange(s => {
    if (!box.isConnected) { unsub(); return; }
    if (s.saved) done.set(s.saved.id, s.saved);
    paintStatus(s);
    if (s.saved?.id === selected) paintSide();
    paintPend(s);
  });
  // De lijst kwam uit de eigen kopie: zodra chess.com antwoordt, bijwerken als er iets veranderd is.
  if (cached) {
    freshP.then(fresh => {
      if (!box.isConnected || !fresh.length) return;
      const newChanges = ratingChanges(fresh);
      fresh = withAnalysed(fresh);
      const key = list => list.map(g => `${g.id}:${g.outcome}`).join();
      if (key(fresh) === key(games)) {
        if (asked) { nothingNew = true; const all = pool(); paintInfo(all.filter(matches).length, all.length); }
        loadRatings();
        return;
      }
      if (selected === games[0]?.id) selected = null; // stond je op de nieuwste, dan nu weer op de nieuwste
      games = fresh;
      changes = newChanges;
      paintFilters();
      paint();
      loadRatings();
    }).catch(() => { /* chess.com even niet bereikbaar: de bewaarde lijst blijft staan */ });
  }
}

// Partijenlijst opnieuw bij chess.com ophalen (knop, of als je na een tijdje terugkomt in de app)
function refreshHome(app) {
  store.clearChessComCache();
  renderHome(app);
  aa.autoCheck();
}
document.addEventListener('visibilitychange', () => {
  const page = $('.games-page');
  if (document.visibilityState === 'visible' && page && Date.now() - homeLoadedAt > 60000) refreshHome(page.parentElement);
});
