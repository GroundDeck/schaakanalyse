// "Potje nog niet in je lijst?": zoek een afgelopen partij via de naam van je tegenstander.
import * as store from './store.js';
import { $, esc, fmtDate } from './util.js';
import { ICON, resultIcon } from './icons.js';

export const isPlayerName = s => /^[\w-]{3,30}$/.test(s);
const RESULT = { win: 'Gewonnen', loss: 'Verloren', draw: 'Remise' };
const SHOWN = 10;

export function mountFindGame(box, name = '') {
  const user = store.setting('user');
  box.innerHTML = `<h2>Potje nog niet in je lijst?</h2>
    <p class="muted">Vul de naam van je tegenstander in. Een net gespeeld potje staat bij chess.com soms al bij je tegenstander, maar nog niet bij jou.</p>
    <form class="find-form"><input id="opp" value="${esc(name)}" placeholder="Gebruikersnaam op chess.com" aria-label="Gebruikersnaam van je tegenstander" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search">
      <button class="btn btn-green">Zoek potje</button></form>
    <div id="opp-out" aria-live="polite"></div>`;
  const out = $('#opp-out', box);
  const btn = $('button', box);
  const say = (html, cls = 'muted') => { out.innerHTML = `<div class="${cls}" style="margin-top:10px">${html}</div>`; };

  const search = async () => {
    const opp = $('#opp', box).value.trim().replace(/^@/, '');
    if (!opp) return;
    if (!user) return say('Vul eerst je eigen gebruikersnaam in op de startpagina.', 'err');
    if (!isPlayerName(opp)) return say('Dit is geen gebruikersnaam van chess.com. Die heeft alleen letters, cijfers, - en _.', 'err');
    if (opp.toLowerCase() === user.toLowerCase()) return say('Dat ben je zelf. Vul de naam van je tegenstander in.', 'err');
    btn.disabled = true;
    say(`Zoeken bij ${esc(opp)}…`);
    try {
      store.clearChessComCache(); // opnieuw zoeken = ook echt opnieuw vragen
      const games = await store.gamesAgainst(opp, user);
      if (!games.length) {
        say(`Geen recent afgelopen potje van jou tegen ${esc(opp)} gevonden. Net klaar? Probeer het over een minuutje nog eens.`);
        return;
      }
      store.addFound(games).catch(e => console.warn('Gevonden potjes bewaren', e));
      out.innerHTML = `<div class="find-list">${games.slice(0, SHOWN).map(g => `<a class="find-row" href="#/game/${encodeURIComponent(g.id)}?u=${encodeURIComponent(opp)}">
        ${resultIcon(g.outcome)}<div><b>${RESULT[g.outcome] || 'Partij'} met ${g.playerColor === 'w' ? 'wit' : 'zwart'}</b>${g.isNew ? ' <span class="find-new">nog niet in je lijst</span>' : ''}
        <div class="muted small">${esc(fmtDate(g.date))}, ${Math.ceil(g.plies / 2)} zetten, ${esc(g.howNl)}</div></div>${ICON.next}</a>`).join('')}</div>`;
    } catch (e) {
      say(e.notFound ? `${esc(opp)} kan ik niet vinden op chess.com. Klopt de spelling?` : esc(e.message), 'err');
    } finally {
      btn.disabled = false;
    }
  };
  $('form', box).addEventListener('submit', e => { e.preventDefault(); search(); });
  if (name) search();
}
