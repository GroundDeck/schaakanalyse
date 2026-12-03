// Router + startpagina + inzichten + PGN plakken.
import * as store from './store.js';
import { renderReview, cleanupReview } from './review-page.js';
import { renderTraining, cleanupTraining } from './training-page.js';
import { renderOpenings, cleanupOpenings } from './openings-page.js';
import { $, $$, h, esc, fmtDate } from './util.js';
import { CLS, TAG_LABEL } from '../lib/review.js';
import { clsIcon } from './icons.js';

const app = $('#app');
$('#mode-label').textContent = store.IS_EXTENSION ? 'extensie' : store.IS_SERVER ? 'lokaal' : store.IS_WEB ? 'online' : '';
const REPO = 'https://github.com/GroundDeck/schaakanalyse';

async function route() {
  const hash = location.hash.slice(1) || '/';
  const [path, query] = hash.split('?');
  const params = new URLSearchParams(query || '');
  const parts = path.split('/').filter(Boolean);
  $$('.topbar .navlink').forEach(a => a.classList.toggle('active', a.dataset.nav === (parts[0] || 'home')));
  window.scrollTo(0, 0);
  if (parts[0] === 'game' && parts[1]) { cleanupTraining(); cleanupOpenings(); return renderReview(app, decodeURIComponent(parts[1]), params); }
  cleanupReview();
  if (parts[0] === 'training') { cleanupOpenings(); return renderTraining(app, parts); }
  cleanupTraining();
  if (parts[0] === 'openingen') return renderOpenings(app, params);
  cleanupOpenings();
  if (parts[0] === 'inzichten') return renderInsights();
  if (parts[0] === 'pgn') return renderPgn();
  return renderHome();
}

// ---------- startpagina ----------
let monthsShown = 1;
async function renderHome() {
  const user = store.setting('user');
  if (!user) return renderWelcome();
  app.innerHTML = `<div class="home">
    <h1>Mijn partijen</h1>
    <div class="muted">Klik op een partij voor de analyse: elke zet beoordeeld, met uitleg in gewone taal.</div>
    <div class="card settings">
      <label>chess.com-gebruikersnaam<input id="user" value="${esc(user)}" size="16"></label>
      <label>Analysediepte<select id="depth">${[12, 14, 16, 18].map(d => `<option value="${d}" ${store.setting('depth') === d ? 'selected' : ''}>${d}${d === 12 ? ' (snel)' : d === 14 ? ' (aanbevolen)' : d === 18 ? ' (traag)' : ''}</option>`).join('')}</select></label>
      ${store.IS_EXTENSION ? `<label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="intercept" ${store.setting('intercept') ? 'checked' : ''}> Game Review-knop op chess.com opent deze analyse</label>` : ''}
      <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="sound" ${store.setting('sound') ? 'checked' : ''}> Geluid</label>
      <button class="btn" id="save">Opslaan</button>
    </div>
    ${store.IS_WEB ? `<div class="notice" style="margin-top:12px">Wil je dat de <b>Game Review</b>-knop op chess.com deze analyse opent? Installeer dan de kleine hulpextensie: <a href="${REPO}#installeren" target="_blank" rel="noopener">uitleg</a>.</div>` : ''}
    <div class="card"><div id="games"><div class="muted">Partijen laden…</div></div></div>
  </div>`;
  $('#save').addEventListener('click', () => {
    const u = $('#user').value.trim();
    if (u) store.setSetting('user', u);
    store.setSetting('sound', $('#sound').checked);
    store.setSetting('depth', parseInt($('#depth').value, 10));
    if ($('#intercept')) store.setSetting('intercept', $('#intercept').checked);
    renderHome();
  });
  const box = $('#games');
  try {
    const [games, analyses] = await Promise.all([store.recentGames(user, monthsShown), store.allAnalyses()]);
    const done = new Map(analyses.map(a => [a.id, a]));
    if (!games.length) { box.innerHTML = '<div class="muted">Geen partijen gevonden.</div>'; return; }
    const rows = games.map(g => {
      const a = done.get(g.id);
      const pc = g.playerColor;
      const acc = a ? (a.playerAccuracy ?? a.review?.summary?.[pc]?.accuracy) : null;
      const opp = pc === 'w' ? g.black : g.white;
      const res = g.outcome === 'win' ? 'W' : g.outcome === 'loss' ? 'V' : g.outcome === 'draw' ? 'R' : '–';
      return `<tr class="g" data-id="${g.id}">
        <td><span class="res ${g.outcome}">${res}</span></td>
        <td><span class="colordot ${pc || 'w'}"></span>${esc(opp.name)} <span class="muted">(${opp.rating})</span></td>
        <td class="muted">${esc(g.howNl)}</td>
        <td class="muted">${Math.ceil(g.plies / 2)} zetten</td>
        <td class="muted">${fmtDate(g.date)}</td>
        <td>${acc !== null && acc !== undefined ? `<span class="acc-pill">${acc}%</span>` : '<span class="muted">–</span>'}</td>
        <td><button class="btn btn-small">${a ? 'Bekijk' : 'Analyseer'}</button></td></tr>`;
    }).join('');
    box.innerHTML = `<table class="games"><tr><th></th><th>Tegenstander</th><th>Einde</th><th>Lengte</th><th>Datum</th><th>Nauwk.</th><th></th></tr>${rows}</table>
      <div style="margin-top:12px"><button class="btn btn-small" id="more">Oudere partijen laden</button></div>`;
    $$('tr.g', box).forEach(tr => tr.addEventListener('click', () => { location.hash = `#/game/${tr.dataset.id}?u=${encodeURIComponent(user)}`; }));
    $('#more').addEventListener('click', () => { monthsShown++; renderHome(); });
    box.append(backupBar());
  } catch (e) {
    box.innerHTML = `<div class="err">Kon partijen niet laden: ${esc(e.message)}</div>`;
  }
}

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
    try {
      await store.archives(u);
    } catch {
      $('#werr').innerHTML = '<div class="err">Die gebruikersnaam kan ik niet vinden op chess.com. Klopt de spelling?</div>';
      $('#go').disabled = false;
      return;
    }
    store.setSetting('user', u);
    renderHome();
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
      <div class="stat"><div class="v">${avgAcc}%</div><div class="l">gemiddelde nauwkeurigheid</div></div>
      <div class="stat"><div class="v" style="color:${CLS.blunder.color}">${(sum('blunder') / n).toFixed(1)}</div><div class="l">blunders per partij</div></div>
      <div class="stat"><div class="v" style="color:${CLS.mistake.color}">${(sum('mistake') / n).toFixed(1)}</div><div class="l">fouten per partij</div></div>
      <div class="stat"><div class="v" style="color:${CLS.miss.color}">${(sum('miss') / n).toFixed(1)}</div><div class="l">gemiste kansen per partij</div></div>
      <div class="stat"><div class="v">${stalemates}</div><div class="l">partijen geëindigd in pat</div></div>
      <div class="stat"><div class="v">${timeouts}</div><div class="l">verloren op tijd</div></div>
      <div class="stat"><div class="v">${phase('opening')} / ${phase('middlegame')} / ${phase('endgame')}</div><div class="l">nauwkeurigheid opening / midden / eind</div></div>
    </div></div>
    <div class="card"><div class="section-title">Nauwkeurigheid per partij</div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;background:var(--panel-2);border-radius:6px;margin-top:8px" preserveAspectRatio="none">
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#555" stroke-dasharray="4 4"/>
        <polyline points="${pts}" fill="none" stroke="#81b64c" stroke-width="2.5"/></svg>
      <div class="muted" style="font-size:12px">Links oud, rechts nieuw. Middenlijn = 50%.</div></div>
    <div class="card"><div class="section-title">Waar gaat het mis? (totaal)</div><div class="bars" style="margin-top:10px">
      ${tagRows.map(([t, c]) => `<div class="bar"><span>${esc(TAG_LABEL[t] || t)}</span><div class="track"><div style="width:${(100 * c / maxTag).toFixed(0)}%"></div></div><b>${c}</b></div>`).join('')}
    </div></div>
    <div class="card"><div class="section-title">Alle zetten (jij)</div><div class="bars" style="margin-top:10px">
      ${['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'].map(k => `<div class="bar"><span style="display:flex;gap:8px;align-items:center">${clsIcon(k, 18)} ${CLS[k].label}</span><div class="track"><div style="background:${CLS[k].color};width:${(100 * sum(k) / Math.max(1, ...['best', 'good', 'excellent', 'blunder'].map(sum))).toFixed(0)}%"></div></div><b>${sum(k)}</b></div>`).join('')}
    </div></div>`;
}

// ---------- PGN plakken ----------
function renderPgn() {
  app.innerHTML = `<div class="home"><h1>PGN plakken</h1>
    <div class="muted">Bijvoorbeeld een partij die je aan het bord speelde, of van een andere site. Zet je naam bij White of Black om "jouw" kant te kiezen.</div>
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
route();
