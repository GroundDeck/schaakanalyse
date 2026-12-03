// Achtergrond van de extensie: opent de analyse-pagina (in de extensie zelf, geen server nodig).
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'open-review' || !/^\d+$/.test(String(msg.gameId))) return;
  const users = (msg.users || []).filter(u => /^[\w-]{2,30}$/.test(u)).slice(0, 4);
  const url = chrome.runtime.getURL(`index.html#/game/cc-${msg.gameId}?u=${encodeURIComponent(users.join(','))}`);
  chrome.tabs.create({ url, index: sender.tab ? sender.tab.index + 1 : undefined });
});
