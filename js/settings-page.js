// Instellingen: account, analyse, uiterlijk, back-up en de weg naar de uitleg. Alles wordt meteen bewaard.
import { SOUND_SETS, demoSound, canPlaySilent, applySilent, wake } from './sound.js';
import * as store from './store.js';
import { $, h, esc, pieceIcons } from './util.js';
import { ICON } from './icons.js';
import { info } from './glossary.js';
import { applyTheme, boardOptions, pieceOptions } from './theme.js';
import { Chessground } from '../vendor/chessground.js';
import { attachFx } from './board-fx.js';
import * as aa from './auto-analyse.js';
import * as cloud from './cloud.js';
import { VERSION } from './version.js';
import { newest, update } from './update.js';

const REPO = 'https://github.com/GroundDeck/schaakanalyse';
const options = (list, cur) => list.map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`).join('');
// Voorbeeldbord: loper slaat f7 met schaak, dus een spoor, een geslagen stuk en een trillende koning in één zet
const EXAMPLE = ['r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'r1bqkb1r/pppp1Bpp/2n2n2/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4'];
const LIVELY = [['vol', 'Levendig'], ['rustig', 'Rustig'], ['uit', 'Uit']];

export function renderSettings(app) {
  const set = store.setting;
  app.innerHTML = `<div class="home settings-page"><h1>Instellingen</h1>
    <div class="card"><h2>Account</h2>
      <div class="set-row"><label for="user">Gebruikersnaam op chess.com</label><input id="user" value="${esc(set('user'))}" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div id="user-msg" class="muted small" role="status"></div>
    </div>
    <div class="card" id="cloud" hidden></div>
    <div class="card"><h2>Uiterlijk</h2><div class="set-look"><div>
      <div class="set-row"><label for="board-theme">Bord</label><select id="board-theme">${boardOptions(set('board'))}</select></div>
      <div class="set-row"><label for="piece-set">Stukken</label><select id="piece-set">${pieceOptions(set('pieces'))}</select></div>
      <div class="set-row"><span><label for="notation">Zetten in tekst</label> ${info('notation')}</span><select id="notation">${options([['fig', 'Icoon'], ['both', 'Icoon en letter'], ['letters', 'Letter (Nf3)']], set('notation'))}</select></div>
      <div class="set-row"><span>Voorbeeld</span><b id="not-ex"></b></div>
      <div class="set-row"><label for="lively">Bewegende stukken</label><span class="set-sound"><button type="button" class="btn icon-btn" id="lively-demo" aria-label="Laat zien" title="Laat zien">${ICON.play}</button><select id="lively">${options(LIVELY, set('lively'))}</select></span></div>
      <div class="set-row"><label for="hang-wiggle">Hangende stukken laten opvallen: rood veld en trillen</label><input type="checkbox" class="switch" id="hang-wiggle" ${set('hangWiggle') ? 'checked' : ''}></div>
      <div class="set-row"><label for="move-tags">Naam tonen bij een vork, offer, mat en andere bijzondere zetten</label><input type="checkbox" class="switch" id="move-tags" ${set('moveTags') ? 'checked' : ''}></div>
      <div class="set-row"><label for="sound">Geluid</label><input type="checkbox" class="switch" id="sound" ${set('sound') ? 'checked' : ''}></div>
      <div class="set-row"><label for="sound-set">Klank van de stukken</label><span class="set-sound"><button type="button" class="btn icon-btn" id="sound-demo" aria-label="Laat horen" title="Laat horen">${ICON.play}</button><select id="sound-set">${options(SOUND_SETS.map(s => [s.id, s.label]), set('soundSet'))}</select></span></div>
      ${canPlaySilent() ? `<div class="set-row"><label for="sound-silent">Geluid ook in de stille modus (stopt muziek van andere apps)</label><input type="checkbox" class="switch" id="sound-silent" ${set('soundSilent') ? 'checked' : ''}></div>` : ''}
      <div id="sound-msg" class="muted small" role="status"></div>
    </div><div class="mini" aria-hidden="true"><div class="cg-wrap" id="set-board"></div></div></div></div>
    <div class="card"><h2>Analyse</h2>
      <div class="set-row"><span><label for="depth">Analysediepte</label> ${info('depth')}</span><select id="depth">${options([[12, '12 (snel)'], [14, '14 (aanbevolen)'], [16, '16'], [18, '18 (traag)']], set('depth'))}</select></div>
      <div class="set-row"><span><label for="auto">Nieuwe partijen automatisch analyseren</label> ${info('auto')}</span><input type="checkbox" class="switch" id="auto" ${set('autoAnalyse') ? 'checked' : ''}></div>
      <div class="set-row"><label for="auto-max">Automatisch hoogstens</label><select id="auto-max">${options([[0, 'alle nieuwe partijen'], [1, 'de laatste partij'], [3, 'de laatste 3 partijen'], [5, 'de laatste 5 partijen'], [10, 'de laatste 10 partijen'], [20, 'de laatste 20 partijen']], set('autoMax') || 0)}</select></div>
      ${store.IS_EXTENSION ? `<div class="set-row"><label for="intercept">Game Review-knop op chess.com opent deze analyse</label><input type="checkbox" class="switch" id="intercept" ${set('intercept') ? 'checked' : ''}></div>` : ''}
      ${store.IS_WEB ? `<p class="muted small">Wil je dat de <b>Game Review</b>-knop op chess.com deze analyse opent? Installeer dan de kleine hulpextensie: <a href="${REPO}#installeren" target="_blank" rel="noopener">uitleg</a>.</p>` : ''}
    </div>
    <a class="card link-card" href="#/uitleg">${ICON.book}<div><b>Uitleg</b><div class="muted small">Wat betekenen de getallen, symbolen en letters?</div></div>${ICON.next}</a>
    <div class="card" id="backup"><h2>Back-up</h2></div>
    <div class="card"><h2>Versie</h2><div class="set-row"><span id="ver-msg" role="status">Je gebruikt versie ${VERSION}.</span><button type="button" class="btn" id="ver-get">Nieuwste ophalen</button></div></div>
  </div>`;
  $('#backup', app).append(backupBar());
  cloudCard($('#cloud', app));
  const say = t => { const m = $('#ver-msg', app); if (m) m.textContent = t; };
  newest().then(v => say(v === VERSION ? `Je hebt de nieuwste versie (${v}).` : `Versie ${v} staat klaar. Je gebruikt nu ${VERSION}.`)).catch(() => {});
  $('#ver-get', app).addEventListener('click', e => { e.currentTarget.disabled = true; say('Ophalen…'); update(); });
  const example = () => { $('#not-ex', app).innerHTML = pieceIcons({ fig: '♘f3 ♙dxe5', both: '♘Nf3 ♙dxe5', letters: 'Nf3 dxe5' }[set('notation')]); };
  example();
  const on = (sel, fn) => $(sel, app)?.addEventListener('change', e => fn(e.target));
  on('#board-theme', el => { store.setSetting('board', el.value); applyTheme(); });
  on('#piece-set', el => { store.setSetting('pieces', el.value); applyTheme(); });
  on('#notation', el => { store.setSetting('notation', el.value); example(); });
  const cg = attachFx(Chessground($('#set-board', app), { fen: EXAMPLE[0], lastMove: ['f1', 'c4'], viewOnly: true, coordinates: false, animation: { enabled: true } }));
  let demoT;
  const demo = () => {
    clearTimeout(demoT);
    $('#set-board', app).parentElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    cg.set({ animation: { enabled: false } });
    cg.set({ fen: EXAMPLE[0], lastMove: ['f1', 'c4'], check: false });
    cg.set({ animation: { enabled: true } });
    demoT = setTimeout(() => cg.set({ fen: EXAMPLE[1], lastMove: ['c4', 'f7'], check: 'black' }), 350);
  };
  on('#hang-wiggle', el => store.setSetting('hangWiggle', el.checked));
  on('#move-tags', el => store.setSetting('moveTags', el.checked));
  on('#lively', el => { store.setSetting('lively', el.value); demo(); });
  $('#lively-demo', app).addEventListener('click', demo);
  const listen = async () => {
    wake();
    const ok = await demoSound().catch(() => false);
    $('#sound-msg', app).textContent = !ok ? 'Je telefoon of browser houdt het geluid nog tegen. Tik nog een keer op het driehoekje.'
      : canPlaySilent() ? 'Hoor je niets? Kijk of je telefoon op stil staat, of zet hierboven aan dat het ook dan te horen is.' : '';
  };
  on('#sound', el => { store.setSetting('sound', el.checked); if (el.checked) listen(); });
  on('#sound-set', el => { store.setSetting('soundSet', el.value); listen(); });
  on('#sound-silent', el => { store.setSetting('soundSilent', el.checked); applySilent(); listen(); });
  $('#sound-demo', app).addEventListener('click', listen);
  on('#depth', el => store.setSetting('depth', parseInt(el.value, 10)));
  on('#intercept', el => store.setSetting('intercept', el.checked));
  const syncMax = () => { $('#auto-max', app).disabled = !$('#auto', app).checked; };
  syncMax();
  on('#auto', el => {
    if (el.checked) store.setSetting('autoSince', Math.floor(Date.now() / 1000));
    store.setSetting('autoAnalyse', el.checked);
    syncMax();
    if (el.checked) aa.autoCheck();
  });
  on('#auto-max', el => { store.setSetting('autoMax', parseInt(el.value, 10) || 0); aa.autoCheck(); });
  on('#user', async el => {
    const u = el.value.trim();
    const msg = $('#user-msg', app);
    if (!u) { el.value = set('user'); return; }
    if (u === set('user')) return;
    msg.textContent = 'Even kijken bij chess.com…';
    try { await store.archives(u); } catch (e) {
      if (e.notFound) { msg.textContent = 'Die gebruikersnaam kan ik niet vinden op chess.com. Klopt de spelling?'; return; }
      // chess.com even onbereikbaar: naam toch opslaan
    }
    store.setSetting('user', u);
    msg.textContent = `Opgeslagen. Je ziet nu de partijen van ${u}.`;
    cloudCard($('#cloud', app));
    aa.autoCheck();
  });
}

// Alles op al je apparaten: alleen voor de namen die in de cloud mogen (js/cloud.js)
let offCloud = null;
function cloudCard(box) {
  offCloud?.();
  box.hidden = !cloud.canUse();
  if (box.hidden) return;
  const clock = t => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  const line = s => (s.busy ? (s.left > 1 ? `Bezig met bijwerken: nog ${s.left}…` : 'Bezig met bijwerken…')
    : s.error || (s.at ? `Bijgewerkt om ${clock(s.at)}.` : ''));
  const calcLine = c => (cloud.working().now ? `De cloud berekent nu je potje tegen ${cloud.working().now.opponent || '?'}${cloud.working().ids.size > 1 ? `, daarna nog ${cloud.working().ids.size - 1}` : ''}.` : !c ? '' : c.error || c.ids === false || !c.at ? 'Potjes berekenen terwijl de app dicht is, lukt nu niet. Dat gebeurt dan zoals altijd als je de app opent.'
    : `Nieuwe potjes worden ook berekend als de app dicht is. Laatst gekeken om ${clock(c.at)}${c.waiting ? `, nog ${c.waiting} te gaan (van alle gebruikers samen)` : ''}.`);
  // Vrije opslag, en hoeveel potjes daar naar schatting nog in passen
  const room = async () => {
    const u = await cloud.usage().catch(() => null);
    const el = $('#cl-use', box);
    if (!u || !el) return;
    const mb = n => `${(n / 1e6).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} MB`;
    const about = n => Number(n.toPrecision(n < 1000 ? 1 : 2)).toLocaleString('nl-NL');
    const months = u.month ? u.left / u.month : 0;
    const time = months >= 24 ? `${about(Math.floor(months / 12))} jaar` : months >= 2 ? `${Math.floor(months)} maanden` : 'minder dan twee maanden';
    el.innerHTML = `<div class="progress"><div style="width:${Math.min(100, Math.max(1, (100 * u.used) / u.limit)).toFixed(1)}%"></div></div>
      <div><b>${mb(u.limit - u.used)} vrij</b> van ${mb(u.limit)}. Er passen nog ongeveer <b>${about(u.left)} potjes</b> in.</div>
      <div class="muted">${u.month ? `In jouw tempo (${u.month} in de laatste 30 dagen) is dat ${time}. ` : ''}Er staan nu ${u.mine.toLocaleString('nl-NL')} potjes van jou in, van gemiddeld ${Math.round(u.perGame / 1000)} KB. De ruimte deel je met de andere gebruikers.</div>`;
  };
  let wasBusy = false;
  const draw = () => {
    const s = cloud.state();
    if (s.on && s.code !== 'code') {
      box.innerHTML = `<h2>Op al je apparaten</h2><p class="muted">Staat aan. Je analyses, favorieten, training en keuzes worden vanzelf gedeeld tussen de apparaten waarop je dit aanzet.</p>
        <div class="backup"><button class="btn" id="cl-now">Nu bijwerken</button><button class="btn" id="cl-off">Uitzetten op dit apparaat</button></div>
        <div id="cl-msg" class="small ${s.error ? 'err' : 'muted'}" role="status">${esc(line(s))}</div>
        <div id="cl-calc" class="small muted">${esc(calcLine(s.calc))}</div>
        <div id="cl-use" class="small"></div>`;
      room();
      $('#cl-now', box).addEventListener('click', () => cloud.sync());
      $('#cl-off', box).addEventListener('click', () => { cloud.turnOff(); draw(); });
      return;
    }
    box.innerHTML = `<h2>Op al je apparaten</h2><p class="muted">Vul op elk apparaat dezelfde code in. Dan staan je analyses, favorieten, training en keuzes overal klaar.</p>
      <form class="find-form"><input id="cl-code" type="password" placeholder="Code" aria-label="Code" autocomplete="current-password"><button class="btn btn-green">Aanzetten</button></form>
      <div id="cl-msg" class="small ${s.error ? 'err' : 'muted'}" role="status" style="margin-top:10px">${esc(s.error || '')}</div>`;
    $('form', box).addEventListener('submit', async e => {
      e.preventDefault();
      const code = $('#cl-code', box).value;
      if (!code.trim()) return;
      $('button', box).disabled = true;
      const msg = t => { const m = $('#cl-msg', box); if (m) m.textContent = t; };
      msg('Even controleren…');
      try { await cloud.turnOn(code); draw(); } catch (err) {
        msg(err.message);
        if ($('#cl-code', box)) $('button', box).disabled = false;
      }
    });
  };
  draw();
  const offWork = cloud.onWork(() => {
    if (!box.isConnected) { offWork(); return; }
    const el = $('#cl-calc', box);
    if (el) el.textContent = calcLine(cloud.state().calc);
  });
  cloud.followWork();
  offCloud = cloud.onStatus(s => {
    if (!box.isConnected) { offCloud?.(); return; }
    if (!s.on) return;
    if (!$('#cl-now', box) || s.code === 'code') { draw(); return; }
    const m = $('#cl-msg', box);
    m.textContent = line(s);
    $('#cl-calc', box).textContent = calcLine(s.calc);
    if (wasBusy && !s.busy) room();
    wasBusy = s.busy;
    m.className = `small ${s.error ? 'err' : 'muted'}`;
  });
}

// Back-up maken / terugzetten (bijv. om naar een andere browser of computer te verhuizen)
function backupBar() {
  const bar = h(`<div><p class="muted">Je analyses, favorieten en trainingsvoortgang staan in deze browser. Met een back-up bewaar je ze in een bestand, bijvoorbeeld om ze op een ander apparaat terug te zetten.</p>
    <div class="backup"><button class="btn" id="bk-export">Back-up maken</button>
    <label class="btn">Back-up terugzetten<input type="file" id="bk-import" accept=".json,application/json" hidden></label></div>
    <div id="bk-msg" class="muted small" role="status"></div></div>`);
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
