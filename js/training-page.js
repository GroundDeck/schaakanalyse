// Trainingspagina: overzicht met "dit kun je het beste oefenen" + oefensessies op het bord.
// Oefenstof: basiseindspelen (K+D/K+T tegen K) en stellingen uit je eigen geanalyseerde partijen.
import * as store from './store.js';
import { $, $$, h, esc as escRaw, figHtml as esc, pieceIcons, waitPage, skeleton } from './util.js';
import { ICON } from './icons.js';
import { MODULES, moduleById, buildPuzzlesAsync, recommend, gameMoments } from '../lib/training.js';
import { Session, progress } from './training-session.js';
import * as aa from './auto-analyse.js';
import { renderPuzzles, cleanupPuzzles } from './puzzle-page.js';
import { Daily, WarmUp, GameSet, dailyCard, practised } from './mix.js';
import { openingProgress } from './opening-session.js';
import { allCourses, isLearned } from '../lib/opening-trainer.js';
import { renderCoach, cleanupCoach } from './coach-page.js';

let active = null;
let dataCache = null; // { key, analyses, puzzles }

async function loadData(onStatus) {
  onStatus?.('Partijen laden…');
  const analyses = await store.fullAnalyses();
  const key = analyses.map(a => `${a.id}:${a.review?.v}`).sort().join(',');
  if (dataCache?.key === key) return dataCache;
  onStatus?.('Oefeningen zoeken in je partijen…');
  const puzzles = await buildPuzzlesAsync(analyses, (k, n) => onStatus?.(`Oefeningen zoeken in je partijen… ${k}/${n}`));
  dataCache = { key, analyses, puzzles };
  return dataCache;
}
// Alvast uitrekenen terwijl je op een andere pagina bent, zodat Training meteen opent.
export function warmTraining() { return loadData().catch(() => {}); }

const WAIT = `<div class="home"><h1>Training</h1><div class="muted" id="tr-status">Laden…</div>${skeleton(5)}</div>`;

export async function renderTraining(root, parts) {
  cleanupTraining();
  if (parts[1] === 'puzzels') return renderPuzzles(root, parts[2]);
  if (parts[1] === 'coach') return renderCoach(root);
  if (parts[1] === 'vandaag') return renderDaily(root, Daily);
  if (parts[1] === 'opwarmen') return renderDaily(root, WarmUp);
  if (parts[1] === 'potje') return renderGameSet(root, parts[2], parts[3] === 'partij');
  if (parts[1]) return renderSession(root, parts[1]);
  return renderOverview(root);
}

export function cleanupTraining() {
  active?.destroy();
  active = null;
  cleanupPuzzles();
  cleanupCoach();
}

// ---------- overzicht ----------
async function renderOverview(root) {
  const current = waitPage(root, WAIT);
  let data;
  let recent = null;
  try {
    const user = store.setting('user');
    [data, recent] = await Promise.all([
      loadData(t => { const s = $('#tr-status', root); if (s) s.textContent = t; }),
      user ? store.cachedRecentGames(user, 1).catch(() => null) : null,
    ]);
  } catch (e) {
    if (current()) root.innerHTML = `<div class="home"><h1>Training</h1><div class="err">Kon je partijen niet laden: ${esc(e.message)}</div></div>`;
    return;
  }
  if (!current()) return;
  const prog = progress();
  const { games, recs } = recommend(data.analyses, prog.modules || {});
  const top = recs[0];
  const count = id => (data.puzzles[id] ? data.puzzles[id].length : null);
  const solvedIn = id => Object.keys(prog.solved || {}).filter(k => k.endsWith(':' + id)).length;
  const statLine = m => {
    const mp = prog.modules?.[m.id] || {};
    if (m.kind === 'endgame') {
      const parts = [`${mp.solves?.length || 0}× ${{ promote: 'een dame gehaald', catch: 'de pion gepakt', draw: 'remise gehouden' }[m.goal] || 'mat gegeven'}`];
      if (mp.stalemates && m.goal !== 'draw') parts.push(`${mp.stalemates}× pat`);
      if (mp.best && m.goal !== 'draw') parts.push(`snelste: ${mp.best} zetten`);
      return parts.join(' · ');
    }
    if (m.kind === 'drill') return `${mp.solves?.length || 0}× opgelost${mp.tries ? ` · ${mp.tries}× mis` : ''}`;
    const n = count(m.id);
    if (!n) return 'Nog geen stellingen: analyseer eerst een paar partijen.';
    return `${solvedIn(m.id)} van ${n} opgelost`;
  };
  const pct = m => {
    if (m.kind === 'endgame') return Math.min(100, ((prog.modules?.[m.id]?.solves?.length || 0) / 5) * 100);
    if (m.kind === 'drill') return Math.min(100, ((prog.modules?.[m.id]?.solves?.length || 0) / 20) * 100);
    const n = count(m.id);
    return n ? Math.min(100, (100 * solvedIn(m.id)) / n) : 0;
  };
  const reasonOf = id => recs.find(r => r.id === id)?.reason || '';
  const card = m => `<a class="mod-card ${m.id === top.id ? 'is-rec' : ''}" href="#/training/${m.id}">
        ${m.id === top.id ? '<span class="mod-flag">Aanbevolen</span>' : ''}
        <div class="mod-top"><div class="mod-icon ${m.icon.length > 1 ? 'small' : ''}">${pieceIcons(m.icon)}</div><div><div class="mod-title">${esc(m.title)}</div><div class="mod-sub">${esc(m.sub)}</div></div></div>
        <div class="mod-desc">${esc(m.desc)}</div>
        <div class="mod-why">${esc(reasonOf(m.id))}</div>
        <div class="mod-prog"><div style="width:${pct(m).toFixed(0)}%"></div></div>
        <div class="mod-stat">${esc(statLine(m))}</div>
      </a>`;

  root.innerHTML = `<div class="home training">
    <h1>Training</h1>
    <div class="muted">Basisoefeningen en oefeningen uit je eigen partijen. De app kiest wat je het meest helpt, op basis van ${games === 1 ? 'je laatste partij' : games ? `je laatste ${games} partijen` : 'je partijen'}.</div>
    <div id="tr-new"></div>
    ${dailyCard(top)}
    <a class="go-row" href="#/training/opwarmen">${ICON.flame}<span><b>Opwarmen voor je potje</b><small>Drie minuten: een paar makkelijke puzzels en je opening</small></span>${ICON.next}</a>
    <div class="mod-grid two">
      <a class="mod-card" href="#/training/puzzels"><div class="mod-top"><div class="mod-icon">${pieceIcons('♞')}</div><div><div class="mod-title">Puzzels</div><div class="mod-sub">Op jouw niveau, per thema of op tijd</div></div></div>
        <div class="mod-desc">Duizenden puzzels uit echte partijen: vorken, penningen, mat en meer. Ze groeien mee met wat je kunt.</div>
        <div class="mod-stat">${store.setting('puzzles')?.n ? `Puzzelrating ${store.setting('puzzles').rating} · ${store.setting('puzzles').n} gedaan` : 'Nog niet geoefend'}</div></a>
      <a class="mod-card" href="#/openingen/trainer"><div class="mod-top"><div class="mod-icon">${pieceIcons('♝')}</div><div><div class="mod-title">Openingstrainer</div><div class="mod-sub">Je opening met wit en met zwart</div></div></div>
        <div class="mod-desc">Leer je opening uit je hoofd, met bij elke zet waarom. Ook: wat is daarna je plan, en bekende valletjes.</div>
        <div class="mod-stat">${openingStat()}</div></a>
      <a class="mod-card" href="#/training/coach"><div class="mod-top"><div class="mod-icon">${ICON.coach}</div><div><div class="mod-title">Speel met de coach</div><div class="mod-sub">Een hele partij met uitleg bij elke zet</div></div></div>
        <div class="mod-desc">Speel tegen de computer op jouw niveau. De coach zegt wat je zet doet, waarschuwt als iets misgaat en laat je de zet terugnemen.</div>
        <div class="mod-stat">${store.setting('coachGame') ? 'Je hebt nog een partij openstaan' : 'Nieuwe partij'}</div></a>
      ${lastGameCard(data.analyses)}
    </div>
    <h2 class="tr-group">Basistraining <span class="muted small">altijd beschikbaar, met zo min mogelijk stukken</span></h2>
    <div class="mod-grid">${MODULES.filter(m => m.group === 'basis').map(card).join('')}</div>
    <h2 class="tr-group">Uit je eigen partijen <span class="muted small">stellingen waar het bij jou misging</span></h2>
    <div class="mod-grid">${MODULES.filter(m => m.group !== 'basis').map(card).join('')}</div>
    <p class="muted small" style="margin-top:14px">Hoe kiest de app? Hij telt in je laatste partijen hoe vaak je pat zette terwijl je gewonnen stond, stukken liet hangen, gratis materiaal liet liggen en mat miste. Wat het vaakst misgaat (vergeleken met een haalbaar doel) komt bovenaan. Oefen je ergens veel op, dan schuift de volgende vanzelf naar boven. Dit wordt elke keer opnieuw uitgerekend uit je geanalyseerde partijen: nieuwe fouten geven vanzelf nieuwe oefeningen, ook zonder update van de app.</p>
  </div>`;
  checkNewGames(root, data, recent);
}

// Nieuwe partijen die nog niet geanalyseerd zijn? Dan kun je ze hier in één keer laten analyseren,
// zodat hun fouten meetellen in de aanbeveling en de oefeningen.
// Alle partijen van de laatste maand die nog niet geanalyseerd zijn (geen maximum meer: na "Alle N analyseren" is de balk weg).
async function checkNewGames(root, data, recent) {
  const box = $('#tr-new', root);
  const user = store.setting('user');
  if (!box || !user) return;
  const have = new Set(data.analyses.map(a => a.id));
  const todoAll = () => recent.filter(g => !have.has(g.id) && aa.isAnalysable(g));
  let changed = false;
  const paint = s => {
    if (!box.isConnected) return false;
    if (s.running) {
      const cur = s.current;
      const pct = cur ? (100 * (s.done + cur.k / Math.max(1, cur.n))) / Math.max(1, s.total) : (100 * s.done) / Math.max(1, s.total);
      box.innerHTML = `<div class="card new-games"><div><b>Analyseren: partij ${Math.min(s.done + 1, s.total)} van ${s.total}</b>${cur?.opponent ? ` <span class="muted">(tegen ${esc(cur.opponent)})</span>` : ''}<div class="progress"><div style="width:${pct.toFixed(0)}%"></div></div><div class="muted small">Je kunt intussen gewoon oefenen. Zodra het klaar is, ververst deze pagina de aanbeveling.</div></div><button class="btn btn-small">Stoppen</button></div>`;
      $('button', box).addEventListener('click', () => aa.stop());
      return true;
    }
    const todo = todoAll();
    if (!todo.length) { box.innerHTML = ''; return true; }
    box.innerHTML = `<div class="card new-games"><div><b>${todo.length} ${todo.length === 1 ? 'partij' : 'partijen'}</b> van de afgelopen maand ${todo.length === 1 ? 'is' : 'zijn'} nog niet geanalyseerd. Analyseer ze, dan tellen de fouten daaruit mee in je oefeningen en de aanbeveling.</div><button class="btn btn-small btn-green">${todo.length === 1 ? 'Analyseer deze partij' : `Alle ${todo.length} analyseren`}</button></div>`;
    $('button', box).addEventListener('click', () => aa.enqueue(todo, { fast: true }));
    return true;
  };
  // eerst met de bewaarde lijst (staat er dan meteen, dus niets verspringt), daarna met de verse van chess.com
  if (recent) paint(aa.state());
  try { recent = await store.recentGames(user, 1, 0, 40000); } catch { if (!recent) return; }
  if (!paint(aa.state())) return;
  const unsub = aa.onChange(s => {
    if (s.saved) { have.add(s.saved.id); changed = true; }
    if (!paint(s)) { unsub(); return; }
    // klaar: oefeningen en aanbeveling opnieuw uitrekenen met de nieuwe partijen
    if (!s.running && changed && !$('.session', root)) {
      unsub();
      dataCache = null;
      renderOverview(root);
    }
  });
}

function openingStat() {
  const lines = allCourses().flatMap(c => c.lines);
  const n = lines.filter(l => isLearned(openingProgress(), l.id)).length;
  return Object.keys(openingProgress()).length ? `${n} van ${lines.length} lijnen geleerd` : 'Nog niet geoefend';
}

// Je laatste geanalyseerde potje waar iets te oefenen valt
function lastGameCard(analyses) {
  const recent = analyses.filter(a => a.playerColor && a.source !== 'live').sort((a, b) => (b.endTime || 0) - (a.endTime || 0)).slice(0, 5);
  for (const a of recent) {
    const n = gameMoments(a).length;
    if (!n) continue;
    const done = practised(a.id);
    return `<a class="mod-card" href="#/training/potje/${encodeURIComponent(a.id)}"><div class="mod-top"><div class="mod-icon">${ICON.retry}</div><div><div class="mod-title">Oefen je laatste potje</div><div class="mod-sub">Tegen ${escRaw(a.opponent || 'je tegenstander')}</div></div></div>
        <div class="mod-desc">De momenten waar het voor jou misging, opnieuw op het bord. Nu vind je de betere zet.</div>
        <div class="mod-stat">${done ? 'Geoefend. Nog een keer kan altijd.' : `${n} ${n === 1 ? 'moment' : 'momenten'}`}</div></a>`;
  }
  return '';
}

// ---------- sessie ----------
// fromGame: geopend vanuit de analyse, dan gaat Stoppen daarheen terug
async function renderGameSet(root, id, fromGame) {
  const current = waitPage(root, WAIT);
  const a = (await loadData().catch(() => null))?.analyses.find(x => x.id === id);
  if (!current()) return;
  const n = a ? gameMoments(a).length : 0;
  if (n) active = new GameSet(root, a, fromGame);
  else root.innerHTML = `<div class="home"><h1>Oefen je potje</h1><div class="card">${a ? 'In dit potje ging niets mis waar je op kunt oefenen. Knap!' : 'Dit potje is nog niet geanalyseerd.'} <a href="#/training">Naar de training</a></div></div>`;
}
async function renderDaily(root, Kind) {
  const current = waitPage(root, WAIT);
  // eigen partijen niet te laden? Dan alleen de basisoefeningen en puzzels
  const data = await loadData(t => { const s = $('#tr-status', root); if (s) s.textContent = t; }).catch(() => ({ analyses: [], puzzles: {} }));
  if (current()) active = new Kind(root, data, recommend(data.analyses, progress().modules || {}).recs);
}

async function renderSession(root, id) {
  const mod = moduleById(id);
  if (!mod) { location.hash = '#/training'; return; }
  const current = waitPage(root, WAIT);
  let data = { puzzles: {} };
  if (mod.kind !== 'endgame' && mod.kind !== 'drill') {
    try {
      data = await loadData(t => { const s = $('#tr-status', root); if (s) s.textContent = t; });
    } catch (e) {
      if (current()) root.innerHTML = `<div class="home"><div class="err">Kon je partijen niet laden: ${esc(e.message)}</div></div>`;
      return;
    }
  }
  if (!current()) return;
  active = new Session(root, mod, data.puzzles[mod.id] || []);
}
