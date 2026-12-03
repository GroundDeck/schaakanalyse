// Draait op chess.com. Doet twee dingen:
//  1. Een klik op een "Game Review"-link (naar /analysis/game/live/<id>?tab=review) opent je eigen analyse.
//     Alt+klik = toch de gewone chess.com-review.
//  2. Op een partijpagina staat rechtsonder een knop "Mijn analyse".
// De extensie analyseert alleen partijen die in de openbare archieven staan, dus alleen AFGELOPEN partijen.
(() => {
  const GAME_RE = /\/(?:analysis\/)?game\/(live|daily)\/(\d+)/;
  let intercept = true;
  try {
    chrome.storage.local.get({ intercept: true }, v => { intercept = v.intercept !== false; });
    chrome.storage.onChanged.addListener(ch => { if (ch.intercept) intercept = ch.intercept.newValue !== false; });
  } catch {}

  function usersOnPage(root = document) {
    const set = new Set();
    root.querySelectorAll('[data-test-element="user-tagline-username"]').forEach(e => set.add(e.textContent.trim()));
    const m = /^Chess: (\S+) vs (\S+)/.exec(document.title);
    if (m) { set.add(m[1]); set.add(m[2]); }
    const p = /\/(?:games\/archive|member)\/([\w-]+)/.exec(location.pathname);
    if (p) set.add(p[1]);
    const q = new URLSearchParams(location.search).get('username');
    if (q) set.add(q);
    return [...set].filter(u => /^[\w-]{2,30}$/.test(u));
  }

  function open(gameId, extraUsers = []) {
    try {
      chrome.runtime.sendMessage({ type: 'open-review', gameId, users: [...new Set([...extraUsers, ...usersOnPage()])] });
    } catch (e) {
      alert('Mijn Schaakanalyse: de extensie is bijgewerkt. Herlaad deze pagina (F5).');
    }
  }

  document.addEventListener('click', e => {
    if (!intercept || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    const a = e.target.closest && e.target.closest('a[href*="/analysis/game/"]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    const isReview = /[?&]tab=review/.test(href) || /review/i.test(a.getAttribute('aria-label') || '') || /review/i.test(a.textContent || '');
    const m = GAME_RE.exec(href);
    if (!isReview || !m) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const row = a.closest('tr, [class*="archive"], [class*="game-row"]');
    const rowUsers = row ? [...row.querySelectorAll('[data-test-element="user-tagline-username"], a[href*="/member/"]')]
      .map(x => x.textContent.trim()).filter(t => /^[\w-]{2,30}$/.test(t)) : [];
    open(m[2], rowUsers);
  }, true);

  // Zwevende knop op partijpagina's
  function updateButton() {
    const m = GAME_RE.exec(location.pathname);
    let btn = document.getElementById('mijn-analyse-btn');
    if (!m) { btn?.remove(); return; }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'mijn-analyse-btn';
      btn.type = 'button';
      btn.title = 'Open deze (afgelopen) partij in Mijn Schaakanalyse';
      btn.innerHTML = '<svg viewBox="0 0 64 64" width="22" height="22"><path fill="#fff" d="M32 10a8 8 0 0 1 5 14.2c2.6 1.6 4.4 4.3 4.6 7.8H22.4c.2-3.5 2-6.2 4.6-7.8A8 8 0 0 1 32 10zM24 35h16l3 12H21zM16 50h32v5H16z"/></svg><span>Mijn analyse</span>';
      btn.addEventListener('click', () => { const g = GAME_RE.exec(location.pathname); if (g) open(g[2]); });
      document.body.appendChild(btn);
    }
  }
  updateButton();
  let last = location.href;
  setInterval(() => { if (location.href !== last) { last = location.href; updateButton(); } }, 800);
})();
