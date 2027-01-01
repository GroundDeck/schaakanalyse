// Router + welkom + inzichten + nieuwe partij + uitleg.
import * as store from './store.js';
import { mountFindGame } from './find-game.js';
import { renderReview, cleanupReview } from './review-page.js';
import { renderTraining, cleanupTraining, warmTraining } from './training-page.js';
import { renderLive, cleanupLive } from './live-page.js';
import { renderOpenings, cleanupOpenings } from './openings-page.js';
import { renderHome } from './home-page.js';
import { renderSettings } from './settings-page.js';
import { PIECE_SYMBOLS } from './piece-icons.js';
import { $, $$, h, esc, nl, waitPage, skeleton } from './util.js';
import { CLS, TAG_LABEL } from '../lib/review.js';
import { clsIcon, ICON } from './icons.js';
import * as aa from './auto-analyse.js';
import { info, initInfo, GLOSSARY, glossaryHtml } from './glossary.js';
import { advancedCard, renderBrilliant } from './stats-page.js';
import { applyTheme } from './theme.js';
import { watchVersion } from './update.js';
import { startCloud, onNews } from './cloud.js';
import { trackScreenHeight } from './screen-height.js';

// 2.0: nieuwe stukken en stukicoontjes in de tekst. Eén keer voor iedereen aan; daarna geldt weer je eigen keuze.
if ((store.setting('look') || 1) < 2) {
  localStorage.removeItem('sa.pieces');
  localStorage.removeItem('sa.notation');
  store.setSetting('look', 2);
}
applyTheme();
trackScreenHeight();
$('#sprite').innerHTML = `<svg width="0" height="0">${PIECE_SYMBOLS}</svg>`;

const app = $('#app');
// Voortgang van de achtergrond-analyse (op elke pagina zichtbaar)
function paintChip(s = aa.state()) {
  const chip = $('#aa-chip');
  chip.classList.toggle('hidden', !s.running);
  if (!s.running) { chip.innerHTML = ''; return; }
  const cur = s.current;
  const pct = cur ? Math.round((100 * cur.k) / Math.max(1, cur.n)) : 0;
  chip.innerHTML = `<span class="spin"></span><span>${Math.min(s.done + 1, s.total)}/${s.total}${cur ? ` · ${pct}%` : ''}</span><button type="button" class="aa-stop" title="Stoppen">×</button>`;
  chip.title = cur?.opponent ? `Partij tegen ${cur.opponent}` : '';
  $('.aa-stop', chip).addEventListener('click', () => aa.stop());
}
aa.onChange(paintChip);

async function route() {
  const hash = location.hash.slice(1) || '/';
  const [path, query] = hash.split('?');
  const params = new URLSearchParams(query || '');
  const parts = path.split('/').filter(Boolean);
  const page = { briljant: 'inzichten', uitleg: 'instellingen', game: 'home', pgn: 'home' }[parts[0]] || parts[0] || 'home';
  $$('#nav .navlink').forEach(a => {
    a.classList.toggle('active', a.dataset.nav === page);
    if (a.dataset.nav === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // pagina's die op gegevens wachten, gaan zelf naar boven zodra ze er staan (waitPage in js/util.js)
  app.pageTurn = null;
  app.toTop = !parts[0] || ['training', 'openingen', 'inzichten', 'briljant'].includes(parts[0]);
  if (!app.toTop) window.scrollTo(0, 0);
  cleanupLive();
  if (parts[0] === 'game' && parts[1]) { cleanupTraining(); cleanupOpenings(); return renderReview(app, decodeURIComponent(parts[1]), params); }
  cleanupReview();
  if (parts[0] === 'training') { cleanupOpenings(); return renderTraining(app, parts); }
  cleanupTraining();
  if (parts[0] === 'openingen') return renderOpenings(app, params, parts);
  cleanupOpenings();
  if (parts[0] === 'live') return renderLive(app, params);
  if (parts[0] === 'inzichten') return renderInsights();
  if (parts[0] === 'briljant') return renderBrilliant(app);
  if (parts[0] === 'pgn') return renderPgn(params);
  if (parts[0] === 'uitleg') return renderUitleg();
  if (parts[0] === 'instellingen') return renderSettings(app);
  return store.setting('user') ? renderHome(app) : renderWelcome();
}

// ---------- uitleg (woordenlijst voor beginners) ----------
function renderUitleg() {
  const order = ['eval', 'points', 'accuracy', 'notation', 'classes', 'chesscom', 'bar', 'depth', 'auto'];
  app.innerHTML = `<div class="home uitleg"><h1>Uitleg</h1>
    <div class="muted">Wat betekenen de getallen, woorden en letters in deze app? Kort en in gewone taal. Overal in de app zie je ook kleine ${info('eval')}-knopjes met dezelfde uitleg.</div>
    ${order.map(k => `<div class="card" id="u-${k}">${glossaryHtml(k)}</div>`).join('')}
  </div>`;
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
    renderHome(app);
    aa.autoCheck();
  };
  $('#go').addEventListener('click', go);
  $('#user').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

// ---------- inzichten ----------
async function renderInsights() {
  const current = waitPage(app, `<div class="home"><h1>Inzichten</h1><div class="muted">Laden…</div>${skeleton(4)}</div>`);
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
  if (!current()) return;
  app.innerHTML = '<div class="home"></div>';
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
      <div class="stat"><div class="v">${nl(avgAcc)}%</div><div class="l">gemiddelde nauwkeurigheid ${info('accuracy')}</div></div>
      <div class="stat"><div class="v" style="color:${CLS.blunder.color}">${nl((sum('blunder') / n).toFixed(1))}</div><div class="l">blunders per partij</div></div>
      <div class="stat"><div class="v" style="color:${CLS.mistake.color}">${nl((sum('mistake') / n).toFixed(1))}</div><div class="l">fouten per partij</div></div>
      <div class="stat"><div class="v" style="color:${CLS.miss.color}">${nl((sum('miss') / n).toFixed(1))}</div><div class="l">gemiste kansen per partij</div></div>
      <div class="stat"><div class="v">${stalemates}</div><div class="l">partijen geëindigd in pat</div></div>
      <div class="stat"><div class="v">${timeouts}</div><div class="l">verloren op tijd</div></div>
      <div class="stat"><div class="v">${phase('opening')} / ${phase('middlegame')} / ${phase('endgame')}</div><div class="l">nauwkeurigheid opening / midden / eind</div></div>
    </div></div>
    <div class="card"><div class="section-title">Nauwkeurigheid per partij ${info('accuracy')}</div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;background:var(--panel-2);border-radius:6px;margin-top:8px" preserveAspectRatio="none">
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#555" stroke-dasharray="4 4"/>
        <polyline points="${pts}" fill="none" stroke="var(--green)" stroke-width="2.5"/></svg>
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
function renderPgn(params) {
  app.innerHTML = `<div class="home"><h1>Nieuwe partij</h1>
    <div class="muted">Je partijen van chess.com komen vanzelf in de lijst. Mis je er een, of wil je een andere partij toevoegen? Dat kan hier.</div>
    <div class="card" id="find-opp"></div>
    <a class="card link-card" href="#/live">${ICON.board}<div><b>Zet voor zet op het live bord</b><div class="muted small">Bijvoorbeeld terwijl je bij een echte partij meekijkt, ook met de camera.</div></div>${ICON.next}</a>
    <div class="card"><h2>PGN plakken</h2><p class="muted">Een partij van een andere site, of een die je hebt opgeschreven. Zet je naam bij White of Black om jouw kant te kiezen.</p><textarea id="pgn" placeholder='[White "${esc(store.setting('user') || 'Jij')}"]\n[Black "Vriend"]\n\n1. e4 e5 2. Nf3 Nc6 ...'></textarea>
    <div style="margin-top:10px"><button class="btn btn-green" id="go">Analyseer</button></div><div id="perr"></div></div></div>`;
  mountFindGame($('#find-opp'), params.get('tegen') || '');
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
// eerst de potjes uit de cloud: wat een ander apparaat al berekende, hoeft hier niet meer
startCloud().finally(() => aa.startAuto());
watchVersion();
onNews(() => { if (location.hash.startsWith('#/inzichten')) renderInsights(); });
// Zodra het rustig is alvast de training klaarzetten, dan opent die pagina zonder wachten.
const warm = () => (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => warmTraining());
setTimeout(warm, 2500);
// Oude samenvattingen zijn op de achtergrond bijgewerkt: de cijfers op deze pagina kloppen nu pas helemaal.
store.onUpgraded(() => { if (location.hash.startsWith('#/inzichten')) renderInsights(); warm(); });
