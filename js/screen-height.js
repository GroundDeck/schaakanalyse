// Houdt --screen-h (css/app.css) gelijk aan de hoogte die echt in beeld is.
// Browsers op een iPad rekenen 100vh zonder adresbalk en tabbladen, en niet elke browser geeft 100dvh goed door.
// Een vastgezet element van boven tot onder heeft wel altijd de goede hoogte.
export function trackScreenHeight() {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const measure = () => {
    const height = probe.offsetHeight;
    if (height) document.documentElement.style.setProperty('--screen-h', `${height}px`);
  };
  measure();
  new ResizeObserver(measure).observe(probe);
}
