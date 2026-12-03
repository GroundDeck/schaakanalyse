// Instellingen van de hulpextensie (opgeslagen in chrome.storage.local).
const $ = id => document.getElementById(id);
chrome.storage.local.get({ intercept: true, appUrl: '' }, v => {
  $('intercept').checked = v.intercept !== false;
  $('appUrl').value = v.appUrl || '';
});
$('save').addEventListener('click', () => {
  const appUrl = $('appUrl').value.trim();
  if (appUrl && !/^https?:\/\/[^\s]+$/.test(appUrl)) { $('saved').textContent = 'Ongeldig adres'; return; }
  chrome.storage.local.set({ intercept: $('intercept').checked, appUrl }, () => {
    $('saved').textContent = 'Opgeslagen';
    setTimeout(() => { $('saved').textContent = ''; }, 1500);
  });
});
