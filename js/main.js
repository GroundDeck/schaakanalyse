// Router + startpagina + inzichten + PGN plakken.
import * as store from './store.js';
import { renderReview, cleanupReview } from './review-page.js';
import { renderTraining, cleanupTraining } from './training-page.js';
import { renderLive, cleanupLive } from './live-page.js';
import { renderOpenings, cleanupOpenings } from './openings-page.js';
import { $, $$, h, esc, fmtDate } from './util.js';
import { CLS, TAG_LABEL } from '../lib/review.js';
import { clsIcon, ICON } from './icons.js';
import * as aa from './auto-analyse.js';
import { info, initInfo, GLOSSARY, glossaryHtml } from './glossary.js';
import { advancedCard, renderBrilliant } from './stats-page.js';
import { applyTheme, boardOptions, pieceOptions } from './theme.js';

applyTheme();

const app = $('#app');
$('#mode-label').textContent = store.IS_EXTENSION ? 'extensie' : store.IS_SERVER ? 'lokaal' : store.IS_WEB ? 'online' : '';
const REPO = 'https://github.com/GroundDeck/schaakanalyse';

// Voortgang van de achtergrond-analyse in de bovenbalk (op elke pagina zichtbaar)
function paintChip(s = aa.state()) {
  const chip = $('#aa-chip');
  chip.classList.toggle('hidden', !s.running);
  if (!s.running) { chip.innerHTML = ''; return; }
  const cur = s.current;
  const pct = cur ? Math.round((100 * cur.k) / Math.max(1, cur.n)) : 0;
  chip.innerHTML = `<span class="spin"></span><span><span class="aa-word">Analyseren </span>${Math.min(s.done + 1, s.total)}/${s.total}${cur ? ` · ${pct}%` : ''}</span><button type="button" class="aa-stop" title="Stoppen">×</button>`;
  chip.title = cur?.opponent ? `Partij tegen ${cur.opponent}` : '';
  $('.aa-stop', chip).addEventListener('click', () => aa.stop());
}
aa.onChange(paintChip);

// Menu: past het niet (telefoon), dan schuift de strook opzij. Vervaging aan de kant waar nog meer staat.
const nav = $('#nav');
function paintNavFade() {
  const more = nav.scrollWidth - nav.clientWidth;
  nav.classList.toggle('fade-l', more > 2 && nav.scrollLeft > 2);
  nav.classList.toggle('fade-r', more > 2 && nav.scrollLeft < more - 2);
}
function showActiveNav() {
  const act = $('.navlink.active', nav);
  if (act && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = act.offsetLeft - (nav.clientWidth - act.offsetWidth) / 2;
  paintNavFade();
}
nav.addEventListener('scroll', paintNavFade, { passive: true });
let navW = window.innerWidth;
window.addEventListener('resize', () => {
  // alleen bij een andere breedte (draaien); op een telefoon geeft scrollen ook resizes door de adresbalk
  if (window.innerWidth === navW) return;
  navW = window.innerWidth;
  showActiveNav();
});

async function route() {
  const hash = location.hash.slice(1) || '/';
  const [path, query] = hash.split('?');
  const params = new URLSearchParams(query || '');
  const parts = path.split('/').filter(Boolean);
  $$('.topbar .navlink').forEach(a => a.classList.toggle('active', a.dataset.nav === ({ briljant: 'inzichten' }[parts[0]] || parts[0] || 'home')));
  showActiveNav();
  window.scrollTo(0, 0);
  cleanupLive();
  if (parts[0] === 'game' && parts[1]) { cleanupTraining(); cleanupOpenings(); return renderReview(app, decodeURIComponent(parts[1]), params); }
  cleanupReview();
  if (parts[0] === 'training') { cleanupOpenings(); return renderTraining(app, parts); }
  cleanupTraining();
  if (parts[0] === 'openingen') return renderOpenings(app, params);
  cleanupOpenings();
  if (parts[0] === 'live') return renderLive(app, params);
  if (parts[0] === 'inzichten') return renderInsights();
  if (parts[0] === 'briljant') return renderBrilliant(app);
  if (parts[0] === 'pgn') return renderPgn();
  if (parts[0] === 'uitleg') return renderUitleg();
  return renderHome();
}

// ---------- uitleg (woordenlijst voor beginners) ----------
function renderUitleg() {
  const order = ['eval', 'points', 'accuracy', 'notation', 'classes', 'chesscom', 'bar', 'depth', 'auto'];
  app.innerHTML = `<div class="home uitleg"><h1>Uitleg</h1>
    <div class="muted">Wat betekenen de getallen, woorden en letters in deze app? Kort en in gewone taal. Overal in de app zie je ook kleine ${info('eval')}-knopjes met dezelfde uitleg.</div>
    ${order.map(k => `<div class="card" id="u-${k}">${glossaryHtml(k)}</div>`).join('')}
  </div>`;
}

// ---------- startpagina ----------
let monthsShown = 1;
// zoeken en filters op de startpagina (blijven staan als de lijst opnieuw getekend wordt)
const NO_FILTER = { q: '', result: '', speed: '', color: '', moves: '' };
let filters = { ...NO_FILTER };
const FILTER_SELECTS = [
  ['result', 'Uitslag', [['', 'Alle uitslagen'], ['win', 'Gewonnen'], ['loss', 'Verloren'], ['draw', 'Remise']]],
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
let settingsOpen = false;
let homeLoadedAt = 0;
async function renderHome() {
  const user = store.setting('user');
  if (!user) return renderWelcome();
  homeLoadedAt = Date.now();
  app.innerHTML = `<div class="home">
    <div class="home-head"><h1>Mijn partijen</h1>
      <div class="home-tools">
        <button class="btn btn-small" id="refresh" title="Nieuwe partijen ophalen bij chess.com">${ICON.refresh}<span>Verversen</span></button>
        <button class="btn btn-small${settingsOpen ? ' active' : ''}" id="settings-btn" aria-expanded="${settingsOpen}" aria-controls="settings">${ICON.gear}<span>Instellingen</span></button>
      </div></div>
    <div class="muted">Klik op een partij voor de analyse: elke zet beoordeeld, met uitleg in gewone taal.</div>
    <div class="card settings${settingsOpen ? '' : ' hidden'}" id="settings">
      <label>chess.com-gebruikersnaam<input id="user" value="${esc(user)}" size="16"></label>
      <label><span>Analysediepte ${info('depth')}</span><select id="depth">${[12, 14, 16, 18].map(d => `<option value="${d}" ${store.setting('depth') === d ? 'selected' : ''}>${d}${d === 12 ? ' (snel)' : d === 14 ? ' (aanbevolen)' : d === 18 ? ' (traag)' : ''}</option>`).join('')}</select></label>
      <label><span>Zetten tonen als ${info('notation')}</span><select id="notation">${[['both', '♘Nf3 (icoon + letter)'], ['fig', '♘f3 (alleen icoon)'], ['letters', 'Nf3 (alleen letter)']].map(([v, t]) => `<option value="${v}" ${store.setting('notation') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${store.IS_EXTENSION ? `<label class="check"><input type="checkbox" id="intercept" ${store.setting('intercept') ? 'checked' : ''}> Game Review-knop op chess.com opent deze analyse</label>` : ''}
      <label class="check"><input type="checkbox" id="auto" ${store.setting('autoAnalyse') ? 'checked' : ''}> Nieuwe partijen automatisch analyseren ${info('auto')}</label>
      <label><span>Automatisch hoogstens</span><select id="auto-max">${[[0, 'alle nieuwe partijen'], [1, 'de laatste partij'], [3, 'de laatste 3 partijen'], [5, 'de laatste 5 partijen'], [10, 'de laatste 10 partijen'], [20, 'de laatste 20 partijen']].map(([v, t]) => `<option value="${v}" ${(store.setting('autoMax') || 0) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="sound" ${store.setting('sound') ? 'checked' : ''}> Geluid</label>
      <label><span>Bord</span><select id="board-theme">${boardOptions(store.setting('board'))}</select></label>
      <label><span>Stukken</span><select id="piece-set">${pieceOptions(store.setting('pieces'))}</select></label>
      <button class="btn" id="save">Opslaan</button>
      ${store.IS_WEB ? `<div class="notice">Wil je dat de <b>Game Review</b>-knop op chess.com deze analyse opent? Installeer dan de kleine hulpextensie: <a href="${REPO}#installeren" target="_blank" rel="noopener">uitleg</a>.</div>` : ''}
    </div>
    <div class="card"><div id="pend"></div><div id="filters"></div><div id="games"><div class="muted">Partijen laden…</div></div></div>
  </div>`;
  $('#settings-btn').addEventListener('click', e => {
    settingsOpen = !settingsOpen;
    $('#settings').classList.toggle('hidden', !settingsOpen);
    e.currentTarget.classList.toggle('active', settingsOpen);
    e.currentTarget.setAttribute('aria-expanded', settingsOpen);
  });
  $('#refresh').addEventListener('click', () => refreshHome());
  const syncAutoMax = () => { $('#auto-max').disabled = !$('#auto').checked; };
  $('#auto').addEventListener('change', syncAutoMax);
  syncAutoMax();
  // bord en stukken: meteen toepassen (je ziet het direct) en bewaren
  for (const [sel, key] of [['#board-theme', 'board'], ['#piece-set', 'pieces']]) {
    $(sel).addEventListener('change', e => { store.setSetting(key, e.target.value); applyTheme(); });
  }
  $('#save').addEventListener('click', () => {
    const u = $('#user').value.trim();
    if (u) store.setSetting('user', u);
    store.setSetting('sound', $('#sound').checked);
    store.setSetting('depth', parseInt($('#depth').value, 10));
    store.setSetting('notation', $('#notation').value);
    const auto = $('#auto').checked;
    if (auto && !store.setting('autoAnalyse')) store.setSetting('autoSince', Math.floor(Date.now() / 1000));
    store.setSetting('autoAnalyse', auto);
    store.setSetting('autoMax', parseInt($('#auto-max').value, 10) || 0);
    if ($('#intercept')) store.setSetting('intercept', $('#intercept').checked);
    if (auto) aa.autoCheck();
    settingsOpen = false;
    renderHome();
  });
  const box = $('#games');
  const pend = $('#pend');
  let games, done;
  // Eerst de eigen kopie van de vorige keer tonen (meteen), en ondertussen bij chess.com verversen.
  const freshP = store.recentGames(user, monthsShown);
  freshP.catch(() => {});
  let cached = null;
  try {
    const [c, analyses] = await Promise.all([store.cachedRecentGames(user, monthsShown).catch(() => null), store.allAnalyses()]);
    done = new Map(analyses.map(a => [a.id, a]));
    cached = c?.length ? c : null;
    games = cached || await freshP;
  } catch (e) {
    box.innerHTML = `<div class="err">Kon je partijen niet laden: ${esc(e.message)}</div><div style="margin-top:10px"><button class="btn btn-small" id="retry">Opnieuw proberen</button></div>`;
    $('#retry', box).addEventListener('click', () => renderHome());
    box.append(backupBar());
    return;
  }
  if (!games.length) { box.innerHTML = '<div class="muted">Geen partijen gevonden.</div>'; return; }
  const accOf = (g, a) => {
    const pc = g.playerColor;
    if (!a || !pc) return null;
    return a.review?.summary?.[pc]?.accuracy ?? a.accuracy?.[pc] ?? (a.playerColor === pc ? a.playerAccuracy : null);
  };
  const status = (g, s) => {
    if (done.has(g.id)) return '<button class="btn btn-small">Bekijk</button>';
    if (s.current?.id === g.id) return `<span class="row-busy"><span class="spin"></span>${Math.round((100 * s.current.k) / Math.max(1, s.current.n))}%</span>`;
    // loopt er een rij: "Nu" zet deze partij vooraan (de huidige wordt even onderbroken)
    if (s.ids.has(g.id)) return '<span class="queued"><span class="muted small">in de rij</span><button class="btn btn-small" data-now title="Deze partij nu analyseren, daarna verder met de rij">Nu</button></span>';
    if (s.running && aa.isAnalysable(g)) return '<button class="btn btn-small" data-now title="Deze partij nu analyseren, daarna verder met de rij">Analyseer</button>';
    return '<button class="btn btn-small">Analyseer</button>';
  };
  const rowHtml = (g, s) => {
    const a = done.get(g.id);
    const pc = g.playerColor;
    const acc = accOf(g, a);
    const opp = pc === 'w' ? g.black : g.white;
    const res = g.outcome === 'win' ? 'W' : g.outcome === 'loss' ? 'V' : g.outcome === 'draw' ? 'R' : '–';
    const len = `${Math.ceil(g.plies / 2)} zetten`;
    return `<tr class="g" data-id="${g.id}">
      <td><span class="res ${g.outcome}">${res}</span></td>
      <td class="opp"><div class="opp-line"><span class="colordot ${pc || 'w'}"></span>${esc(opp.name)} <span class="muted">(${opp.rating})</span></div><div class="m-meta muted"><span>${esc(g.howNl)}</span> · <span>${len}</span> · <span>${fmtDate(g.date)}</span></div></td>
      <td class="muted c-meta">${esc(g.howNl)}</td>
      <td class="muted c-meta">${len}</td>
      <td class="muted c-meta">${fmtDate(g.date)}</td>
      <td>${acc !== null && acc !== undefined ? `<span class="acc-pill">${acc}%</span>` : '<span class="muted">–</span>'}</td>
      <td class="st">${status(g, s)}</td></tr>`;
  };
  const paintPend = s => {
    const todo = games.filter(g => !done.has(g.id) && aa.isAnalysable(g));
    if (s.running) {
      const cur = s.current;
      const pct = cur ? (100 * (s.done + cur.k / Math.max(1, cur.n))) / Math.max(1, s.total) : (100 * s.done) / Math.max(1, s.total);
      pend.innerHTML = `<div class="new-games"><div><b>Analyseren: partij ${Math.min(s.done + 1, s.total)} van ${s.total}</b>${cur?.opponent ? ` <span class="muted">(tegen ${esc(cur.opponent)})</span>` : ''}
        <div class="progress"><div style="width:${pct.toFixed(0)}%"></div></div>
        <div class="muted small">Je kunt gewoon verder: bekijk alvast een partij of ga naar een andere pagina. Dit loopt door zolang de app open staat.</div></div>
        <button class="btn btn-small" id="pend-stop">Stoppen</button></div>`;
      $('#pend-stop', pend).addEventListener('click', () => aa.stop());
    } else if (todo.length) {
      pend.innerHTML = `<div class="new-games"><div><b>${todo.length} ${todo.length === 1 ? 'partij' : 'partijen'}</b> hieronder ${todo.length === 1 ? 'is' : 'zijn'} nog niet geanalyseerd. Analyseer ze in één keer, dan tellen ze ook mee in je training, openingen en inzichten.</div>
        <button class="btn btn-small btn-green" id="pend-all">${todo.length === 1 ? 'Analyseer deze partij' : `Alle ${todo.length} analyseren`}</button></div>`;
      $('#pend-all', pend).addEventListener('click', () => aa.enqueue(todo, { fast: true }));
    } else {
      pend.innerHTML = '';
    }
  };
  const countsOf = g => {
    const a = done.get(g.id);
    return a ? (a.review?.summary?.[g.playerColor]?.counts || (a.playerColor === g.playerColor ? a.counts : null) || {}) : null;
  };
  const matches = g => {
    const f = filters;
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
      const opp = g.playerColor === 'w' ? g.black : g.white;
      const hay = `${opp?.name || ''} ${openingOf(g, done.get(g.id))} ${g.howNl || ''}`.toLowerCase();
      if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
    }
    return true;
  };
  const filterBar = $('#filters');
  const paintFilters = () => {
    const opps = [...new Set(games.map(g => (g.playerColor === 'w' ? g.black : g.white)?.name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    filterBar.innerHTML = `<div class="filters">
      <input type="search" id="f-q" list="f-opps" placeholder="Zoek tegenstander of opening" value="${esc(filters.q)}" autocomplete="off" enterkeyhint="search">
      <datalist id="f-opps">${opps.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      ${FILTER_SELECTS.map(([k, label, opts]) => `<select data-f="${k}" aria-label="${label}" class="${filters[k] ? 'on' : ''}">${opts.map(([v, t]) => `<option value="${v}" ${filters[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`).join('')}
    </div><div class="filter-info muted small" id="f-info"></div>`;
    $('#f-q', filterBar).addEventListener('input', e => { filters.q = e.target.value.trim(); paint(); });
    $$('select[data-f]', filterBar).forEach(sel => sel.addEventListener('change', e => {
      filters[sel.dataset.f] = e.target.value;
      sel.classList.toggle('on', !!e.target.value);
      paint();
    }));
  };
  const filterActive = () => Object.values(filters).some(Boolean);
  const paint = (s = aa.state()) => {
    const shown = games.filter(matches);
    const fi = $('#f-info', filterBar);
    if (fi) {
      fi.innerHTML = filterActive() ? `${shown.length} van ${games.length} partijen <button type="button" class="linkbtn" id="f-reset">Filters wissen</button>` : '';
      $('#f-reset', fi)?.addEventListener('click', () => { filters = { ...NO_FILTER }; paintFilters(); paint(); });
    }
    const empty = `<div class="muted" style="padding:14px 0">Geen partijen gevonden met deze filters. Zoek je verder terug? Laad dan oudere partijen.</div>`;
    box.innerHTML = `${shown.length ? `<table class="games"><tr><th></th><th>Tegenstander</th><th class="c-meta">Einde</th><th class="c-meta">Lengte</th><th class="c-meta">Datum</th><th>Nauwk. ${info('accuracy')}</th><th></th></tr>${shown.map(g => rowHtml(g, s)).join('')}</table>` : empty}
      <div style="margin-top:12px"><button class="btn btn-small" id="more">Oudere partijen laden</button></div>`;
    $$('tr.g', box).forEach(tr => { tr.dataset.bound = 1; tr.addEventListener('click', () => { location.hash = `#/game/${tr.dataset.id}?u=${encodeURIComponent(user)}`; }); });
    $('#more', box).addEventListener('click', () => { monthsShown++; renderHome(); });
    box.append(backupBar());
    paintPend(s);
  };
  // knop "Nu"/"Analyseer" terwijl er een rij loopt: niet naar de partij gaan, maar hem vooraan zetten
  box.addEventListener('click', e => {
    const btn = e.target.closest('[data-now]');
    if (!btn) return;
    e.stopPropagation();
    const g = games.find(x => x.id === btn.closest('tr.g')?.dataset.id);
    if (g) aa.prioritize(g);
  }, true);
  paintFilters();
  paint();
  // live bijwerken terwijl er op de achtergrond geanalyseerd wordt
  const unsub = aa.onChange(s => {
    if (!box.isConnected) { unsub(); return; }
    if (s.saved) done.set(s.saved.id, s.saved);
    // alleen de statuskolom + balk bijwerken (de hele tabel opnieuw tekenen zou je scrollpositie/klik verstoren)
    for (const tr of $$('tr.g', box)) {
      const g = games.find(x => x.id === tr.dataset.id);
      if (!g) continue;
      const html = status(g, s);
      const td = $('.st', tr);
      if (td.innerHTML !== html) td.innerHTML = html;
      if (s.saved?.id === g.id) tr.outerHTML = rowHtml(g, s);
    }
    $$('tr.g', box).forEach(tr => { if (!tr.dataset.bound) { tr.dataset.bound = 1; tr.addEventListener('click', () => { location.hash = `#/game/${tr.dataset.id}?u=${encodeURIComponent(user)}`; }); } });
    paintPend(s);
  });
  // De lijst kwam uit de eigen kopie: zodra chess.com antwoordt, bijwerken als er iets veranderd is.
  if (cached) {
    freshP.then(fresh => {
      if (!box.isConnected || !fresh.length) return;
      const key = list => list.map(g => `${g.id}:${g.outcome}`).join();
      if (key(fresh) === key(games)) return;
      games = fresh;
      paintFilters();
      paint();
    }).catch(() => { /* chess.com even niet bereikbaar: de bewaarde lijst blijft staan */ });
  }
}

// Partijenlijst opnieuw bij chess.com ophalen (knop, of als je na een tijdje terugkomt in de app)
function refreshHome() {
  store.clearChessComCache();
  renderHome();
  aa.autoCheck();
}
document.addEventListener('visibilitychange', () => {
  const onHome = !location.hash || location.hash === '#/' || location.hash === '#';
  if (document.visibilityState === 'visible' && onHome && $('#games') && Date.now() - homeLoadedAt > 60000) refreshHome();
});

// Back-up maken / terugzetten (bijv. om van de oude extensie naar de online app te verhuizen)
function backupBar() {
  const bar = h(`<div class="backup muted small">Back-up van je analyses en trainingsvoortgang:
    <button class="btn btn-small" id="bk-export">Back-up maken</button>
    <label class="btn btn-small">Back-up terugzetten<input type="file" id="bk-import" accept=".json,application/json" hidden></label>
    <span id="bk-msg"></span></div>`);
  const msg = $('#bk-msg', bar);
  $('#bk-export', bar).addEventListener('click', async () => {
    msg.textContent = 'Bezig…';
    const data = await store.exportBackup();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `schaakanalyse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    msg.textContent = `${data.analyses.length} analyses opgeslagen in een bestand.`;
  });
  $('#bk-import', bar).addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    msg.textContent = 'Terugzetten…';
    try {
      const n = await store.importBackup(JSON.parse(await file.text()));
      msg.textContent = `${n} analyses teruggezet.`;
    } catch (err) {
      msg.textContent = `Mislukt: ${err.message}`;
    }
  });
  return bar;
}

// Eerste keer: vraag om de chess.com-gebruikersnaam (de extensie is ook voor vrienden)
async function renderWelcome() {
  const guess = await store.guessUser().catch(() => '');
  app.innerHTML = `<div class="home"><h1>Welkom!</h1>
    <div class="card welcome">
      <p>Deze app analyseert je afgelopen partijen van chess.com: elke zet krijgt een beoordeling, met uitleg in gewone taal. Daarnaast kun je oefenen met dingen die in jouw partijen vaak misgaan.</p>
      <label>Wat is je gebruikersnaam op chess.com?<input id="user" value="${esc(guess)}" placeholder="bijv. magnuscarlsen" autofocus></label>
      <div style="margin-top:12px"><button class="btn btn-green" id="go">Laat mijn partijen zien</button></div>
      <p class="muted small">De app gebruikt alleen de openbare gegevens van chess.com (Public API). Alles blijft in je eigen browser. Partijen die nog bezig zijn kunnen niet geanalyseerd worden.</p>
      <div id="werr"></div>
    </div></div>`;
  const go = async () => {
    const u = $('#user').value.trim();
    if (!u) return;
    $('#go').disabled = true;
    $('#werr').innerHTML = '<div class="muted small" style="margin-top:8px">Even kijken bij chess.com…</div>';
    try {
      await store.archives(u);
    } catch (e) {
      if (e.notFound) {
        $('#werr').innerHTML = '<div class="err">Die gebruikersnaam kan ik niet vinden op chess.com. Klopt de spelling?</div>';
        $('#go').disabled = false;
        return;
      }
      // chess.com even onbereikbaar: naam toch opslaan, de startpagina probeert het opnieuw
    }
    store.setSetting('user', u);
    renderHome();
    aa.autoCheck();
  };
  $('#go').addEventListener('click', go);
  $('#user').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

// ---------- inzichten ----------
async function renderInsights() {
  app.innerHTML = '<div class="home"><h1>Inzichten</h1><div class="muted">Laden…</div></div>';
  const all = (await store.allAnalyses()).filter(a => a.playerColor);
  const items = all.map(a => {
    const pc = a.playerColor;
    const s = a.review?.summary?.[pc];
    return {
      id: a.id, date: a.date, outcome: a.outcome, how: a.how, opponent: a.opponent,
      acc: a.playerAccuracy ?? s?.accuracy ?? null,
      counts: a.counts || s?.counts || {}, tags: a.tags || s?.tags || {}, phaseAcc: a.phaseAcc || s?.phaseAcc || {},
      opening: a.opening || a.review?.opening?.name || null,
    };
  }).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const root = $('.home');
  if (!items.length) {
    root.innerHTML = '<h1>Inzichten</h1><div class="card">Nog geen geanalyseerde partijen. Analyseer eerst een paar partijen.</div>';
    return;
  }
  const n = items.length;
  const sum = k => items.reduce((a, it) => a + (it.counts[k] || 0), 0);
  const wins = items.filter(i => i.outcome === 'win').length;
  const losses = items.filter(i => i.outcome === 'loss').length;
  const draws = n - wins - losses;
  const accs = items.map(i => i.acc).filter(x => x !== null);
  const avgAcc = accs.length ? (accs.reduce((a, b) => a + b, 0) / accs.length).toFixed(1) : '–';
  const tagTot = {};
  for (const it of items) for (const [t, c] of Object.entries(it.tags)) tagTot[t] = (tagTot[t] || 0) + c;
  const tagRows = Object.entries(tagTot).filter(([t]) => t !== 'delivered_mate').sort((a, b) => b[1] - a[1]);
  const maxTag = tagRows[0]?.[1] || 1;
  const phase = ph => { const v = items.map(i => i.phaseAcc[ph]).filter(x => x !== undefined); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(0) : '–'; };
  const stalemates = items.filter(i => i.how === 'stalemate').length;
  const timeouts = items.filter(i => i.outcome === 'loss' && i.how === 'timeout').length;
  // nauwkeurigheid per partij
  const W = 900, H = 160;
  const pts = items.map((it, i) => it.acc === null ? null : `${(i / Math.max(1, n - 1)) * W},${H - (it.acc / 100) * H}`).filter(Boolean).join(' ');
  root.innerHTML = `<h1>Inzichten</h1><div class="muted">Over ${n} geanalyseerde partijen${store.IS_EXTENSION ? ' (in deze browser)' : ''}.</div>
    <div class="card"><div class="stats-grid">
      <div class="stat"><div class="v">${wins} / ${draws} / ${losses}</div><div class="l">winst / remise / verlies</div></div>
      <div class="stat"><div class="v">${avgAcc}%</div><div class="l">gemiddelde nauwkeurigheid ${info('accuracy')}</div></div>
      <div class="stat"><div class="v" style="color:${CLS.blunder.color}">${(sum('blunder') / n).toFixed(1)}</div><div class="l">blunders per partij</div></div>
      <div class="stat"><div class="v" style="color:${CLS.mistake.color}">${(sum('mistake') / n).toFixed(1)}</div><div class="l">fouten per partij</div></div>
      <div class="stat"><div class="v" style="color:${CLS.miss.color}">${(sum('miss') / n).toFixed(1)}</div><div class="l">gemiste kansen per partij</div></div>
      <div class="stat"><div class="v">${stalemates}</div><div class="l">partijen geëindigd in pat</div></div>
      <div class="stat"><div class="v">${timeouts}</div><div class="l">verloren op tijd</div></div>
      <div class="stat"><div class="v">${phase('opening')} / ${phase('middlegame')} / ${phase('endgame')}</div><div class="l">nauwkeurigheid opening / midden / eind</div></div>
    </div></div>
    <div class="card"><div class="section-title">Nauwkeurigheid per partij ${info('accuracy')}</div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;background:var(--panel-2);border-radius:6px;margin-top:8px" preserveAspectRatio="none">
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#555" stroke-dasharray="4 4"/>
        <polyline points="${pts}" fill="none" stroke="#81b64c" stroke-width="2.5"/></svg>
      <div class="muted" style="font-size:12px">Links oud, rechts nieuw. Middenlijn = 50%.</div></div>
    <div class="card"><div class="section-title">Waar gaat het mis? (totaal)</div><div class="bars" style="margin-top:10px">
      ${tagRows.map(([t, c]) => `<div class="bar"><span>${esc(TAG_LABEL[t] || t)}</span><div class="track"><div style="width:${(100 * c / maxTag).toFixed(0)}%"></div></div><b>${c}</b></div>`).join('')}
    </div></div>
    <div class="card"><div class="section-title">Alle zetten (jij)</div><div class="bars" style="margin-top:10px">
      ${['brilliant', 'great', 'tricky', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'].map(k => `<div class="bar"><span style="display:flex;gap:8px;align-items:center">${clsIcon(k, 18)} ${CLS[k].label}</span><div class="track"><div style="background:${CLS[k].color};width:${(100 * sum(k) / Math.max(1, ...['best', 'good', 'excellent', 'blunder'].map(sum))).toFixed(0)}%"></div></div><b>${sum(k)}</b></div>`).join('')}
    </div></div>`;
  const gems = sum('brilliant');
  $('.card', root).after(
    h(`<a class="card gem-link" href="#/briljant">${clsIcon('brilliant', 34)}<div><b>${gems ? `${gems} briljante ${gems === 1 ? 'zet' : 'zetten'}` : 'Briljante zetten'}</b><div class="muted small">Bekijk je verzameling mooiste zetten</div></div><span class="go">${ICON.next}</span></a>`),
    advancedCard(all),
  );
}

// ---------- PGN plakken ----------
function renderPgn() {
  app.innerHTML = `<div class="home"><h1>PGN plakken</h1>
    <div class="muted">Bijvoorbeeld een partij die je aan het bord speelde, of van een andere site. Zet je naam bij White of Black om "jouw" kant te kiezen.</div>
    <div class="card new-games"><div><b>Geen PGN?</b> Zet de zetten zelf op een bord, bijvoorbeeld terwijl je bij een echte partij meekijkt.</div><a class="btn btn-small btn-green" href="#/live">Naar het live bord</a></div>
    <div class="card"><textarea id="pgn" placeholder='[White "${esc(store.setting('user') || 'Jij')}"]\n[Black "Vriend"]\n\n1. e4 e5 2. Nf3 Nc6 ...'></textarea>
    <div style="margin-top:10px"><button class="btn btn-green" id="go">Analyseer</button></div><div id="perr"></div></div></div>`;
  $('#go').addEventListener('click', async () => {
    const pgn = $('#pgn').value.trim();
    if (!pgn) return;
    try {
      const { parseGame } = await import('../lib/game.js');
      parseGame(pgn);
    } catch (e) {
      $('#perr').innerHTML = `<div class="err" style="margin-top:10px">Deze PGN kan ik niet lezen: ${esc(e.message)}</div>`;
      return;
    }
    const rec = store.pgnToRecord(pgn);
    sessionStorage.setItem('pgn:' + rec.id, pgn);
    location.hash = `#/game/${rec.id}`;
  });
}

window.addEventListener('hashchange', route);
initInfo();
route();
aa.startAuto();
