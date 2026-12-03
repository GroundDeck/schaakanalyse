// Hulpextensie voor de online app. De app zelf staat op internet (altijd de nieuwste versie);
// deze extensie zorgt er alleen voor dat de Game Review-knop en de knop "Mijn analyse" op chess.com
// die app openen. Hij hoeft dus zelden bijgewerkt te worden.
const DEFAULT_URL = 'https://grounddeck.github.io/schaakanalyse/';

async function appUrl() {
  const { appUrl } = await chrome.storage.local.get({ appUrl: '' });
  const u = (appUrl || '').trim();
  return /^https?:\/\/[^\s]+$/.test(u) ? u.replace(/\/?$/, '/') : DEFAULT_URL;
}

chrome.action.onClicked.addListener(async () => {
  chrome.tabs.create({ url: await appUrl() });
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'open-review' || !/^\d+$/.test(String(msg.gameId))) return;
  const users = (msg.users || []).filter(u => /^[\w-]{2,30}$/.test(u)).slice(0, 4);
  appUrl().then(base => {
    chrome.tabs.create({
      url: `${base}#/game/cc-${msg.gameId}?u=${encodeURIComponent(users.join(','))}`,
      index: sender.tab ? sender.tab.index + 1 : undefined,
    });
  });
});
