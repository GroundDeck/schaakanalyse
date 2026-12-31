// Korte uitleg van schaakwoorden en getallen, voor beginners.
// Gebruikt in de ⓘ-knopjes (info('eval')) en op de pagina Uitleg.
import { CLS, CLS_ORDER } from '../lib/review.js';
import { CLS_HELP, clsIcon } from './icons.js';
import { pieceIcons } from './util.js';

export const GLOSSARY = {
  eval: {
    title: 'De getallen +1,5 en −0,8 (evaluatie)',
    text: `De computer zegt met één getal <b>wie er beter staat en hoeveel</b>.
      <ul><li><b>+</b> = goed voor wit, <b>−</b> = goed voor zwart.</li>
      <li>Het getal is in <b>pionnen</b>: +1 betekent dat wit ongeveer zo goed staat alsof hij één pion meer heeft. +3 is ongeveer een paard of loper meer.</li>
      <li>Tussen −0,5 en +0,5: ongeveer gelijk. Vanaf ±3: meestal gewonnen.</li>
      <li><b>M3</b> = er is een mat in 3 zetten. −M3 = zwart kan mat geven.</li></ul>`,
  },
  points: {
    title: 'Hoeveel is een stuk waard?',
    text: `Pion <b>1</b> · paard <b>3</b> · loper <b>3</b> · toren <b>5</b> · dame <b>9</b>. De koning kun je niet ruilen.
      Zo zie je of een ruil goed is: geef je een toren (5) voor een paard (3), dan verlies je 2 punten.`,
  },
  accuracy: {
    title: 'Nauwkeurigheid',
    text: `Hoe dicht je zetten bij de beste zetten van de computer zaten, van <b>0 tot 100%</b>.
      <ul><li>100% = elke zet net zo goed als de computer. Dat haalt bijna niemand.</li>
      <li>Elke fout kost procenten, een blunder het meest.</li>
      <li>Het zegt niet wie er won: je kunt winnen met 50% en verliezen met 80%.</li></ul>
      Vergelijk het vooral met je <b>eigen</b> eerdere partijen (zie Inzichten): gaat je gemiddelde omhoog, dan word je beter.`,
  },
  gamerating: {
    title: 'Partijrating',
    text: `Een schatting van het niveau waarop je <b>deze ene partij</b> speelde. Speelde je nauwkeuriger dan normaal is voor je rating, dan ligt hij hoger, en andersom.
      <ul><li>Eén partij zegt niet zoveel: hij schommelt flink. Kijk vooral naar het gemiddelde.</li>
      <li>Chess.com vertelt niet hoe zij hem uitrekenen. Hier vergelijken we met je andere geanalyseerde partijen, dus het getal lijkt erop maar is niet gelijk.</li></ul>`,
  },
  skills: {
    title: 'Opening, tactiek, strategie en eindspel',
    text: `Hoe goed je per onderdeel speelde, vergeleken met jezelf en je tegenstanders in je geanalyseerde partijen (die zijn ongeveer even sterk).
      <ul><li><b>Opening:</b> je nauwkeurigheid in de eerste zetten.</li>
      <li><b>Tactiek:</b> kansen op mat of materiaal die je vond of miste, en wat je weggaf.</li>
      <li><b>Strategie:</b> je nauwkeurigheid in rustige zetten, waar niets te slaan valt.</li>
      <li><b>Eindspel:</b> je nauwkeurigheid als er nog weinig stukken over zijn.</li></ul>
      De symbolen zijn dezelfde als bij de zetten. Een streepje betekent: te weinig zetten om iets te zeggen.`,
  },
  notation: {
    title: 'Zetten lezen (notatie)',
    text: `<b>♘f3</b> betekent: paard naar f3. Het icoon laat zien welk stuk er gaat. Op chess.com en in een PGN staat er een Engelse letter:
      <ul><li>♔ koning = <b>K</b> (King) · ♕ dame = <b>Q</b> (Queen) · ♖ toren = <b>R</b> (Rook) · ♗ loper = <b>B</b> (Bishop) · ♘ paard = <b>N</b> (kNight)</li>
      <li>♙ pion heeft geen letter: <b>♙e4</b> is een pion naar e4.</li>
      <li><b>x</b> = slaat: <b>♗xe5</b> = loper slaat op e5. <b>♙exd5</b> = pion van de e-lijn slaat op d5.</li>
      <li><b>+</b> = schaak · <b>#</b> = schaakmat · <b>O-O</b> = korte rokade · <b>O-O-O</b> = lange rokade · <b>♙e8=♕</b> = pion wordt een dame.</li>
      <li><b>12.</b> = zet 12 van wit, <b>12...</b> = zet 12 van zwart.</li></ul>
      Het veld: eerst de kolom (a tot h, van links naar rechts gezien vanaf wit), dan de rij (1 tot 8, vanaf wit).
      Beweeg je muis over een zet in de zettenlijst: dan staat er in gewone woorden wat hij betekent.`,
  },
  classes: {
    title: 'De beoordelingen (Blunder, Goed, …)',
    html: () => `<div class="legend">${CLS_ORDER.map(k => `${clsIcon(k, 20)}<div><b style="color:${CLS[k].color}">${CLS[k].label}</b>: ${CLS_HELP[k]}</div>`).join('')}</div>`,
  },
  chesscom: {
    title: 'Waarom wijkt het soms af van chess.com?',
    text: `We doen het zoveel mogelijk zoals chess.com het uitlegt, maar het is nooit precies hetzelfde:
      <ul><li><b>Andere rekenkracht.</b> Chess.com rekent op hun servers langer en dieper door. Hier rekent je eigen computer, een paar seconden per stelling. Een "enige goede zet" (Geweldig) of een offer (Briljant) hangt af van hoe goed de tweede keus is, en juist dat verschilt dan soms net.</li>
      <li><b>Geheime formule.</b> Chess.com vertelt wat de soorten betekenen, maar niet de precieze getallen. Bijvoorbeeld dat Geweldig en Briljant voor beginners ruimer zijn; hoeveel precies is niet bekend. Wij doen dat ook (op basis van je rating), met eigen getallen.</li>
      <li>Wil je dichterbij komen: zet de <b>analysediepte</b> op 16 of 18 en klik bij een partij op <b>Opnieuw analyseren</b>.</li></ul>`,
  },
  bar: {
    title: 'De balk naast het bord',
    text: 'Dezelfde evaluatie als een balk: hoe meer wit, hoe beter wit staat. In het midden = gelijk. Het getal staat aan de kant van wie voor staat en telt in pionnen: 3.0 is ongeveer drie pionnen voorsprong. M4 = mat in 4 zetten.',
  },
  depth: {
    title: 'Analysediepte',
    text: 'Hoeveel zetten de computer vooruit rekent. Hoger = preciezer, maar trager. 14 is voor onze partijen ruim genoeg: fouten van mensen ziet de computer dan allemaal. Wil je dat Geweldig en Briljant beter overeenkomen met chess.com, kies dan 16 of 18.',
  },
  auto: {
    title: 'Automatisch analyseren',
    text: `Staat de app open (in een tabblad), dan kijkt hij elke paar minuten of je een nieuwe partij hebt uitgespeeld, en analyseert die meteen.
      Partijen die nog bezig zijn, staan nog niet in de openbare archieven van chess.com en worden dus nooit geanalyseerd.
      De computer rekent op jouw eigen apparaat, daarom alleen als de app open staat, en rustig (met 2 rekenkernen).
      Met "Automatisch hoogstens" kies je hoeveel van je laatste partijen er zo vanzelf worden geanalyseerd; oudere partijen analyseer je dan zelf met de knop.`,
  },
};

export function glossaryHtml(key) {
  const g = GLOSSARY[key];
  if (!g) return '';
  return `<div class="info-title">${g.title}</div><div class="info-text">${g.html ? g.html() : pieceIcons(g.text)}</div>`;
}

// Klein ⓘ-knopje; de uitleg verschijnt bij klikken (of met de muis erop)
export function info(key, label = '') {
  return `<button type="button" class="info-btn" data-info="${key}" aria-label="Uitleg: ${GLOSSARY[key]?.title || key}">${label || 'i'}</button>`;
}

let pop = null;
let popFor = null;
function hidePop() { pop?.remove(); pop = null; popFor = null; }
function showPop(btn) {
  if (popFor === btn) return;
  hidePop();
  pop = document.createElement('div');
  pop.className = 'info-pop';
  pop.innerHTML = glossaryHtml(btn.dataset.info) + '<a class="info-more" href="#/uitleg">Alle uitleg</a>';
  document.body.append(pop);
  popFor = btn;
  const r = btn.getBoundingClientRect();
  const w = Math.min(340, window.innerWidth - 16);
  pop.style.width = `${w}px`;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
  pop.style.left = `${left + window.scrollX}px`;
  const below = r.bottom + 8;
  const ph = pop.offsetHeight;
  const top = below + ph > window.innerHeight - 8 && r.top - ph - 8 > 8 ? r.top - ph - 8 : below;
  pop.style.top = `${top + window.scrollY}px`;
}
export function initInfo() {
  document.addEventListener('click', e => {
    const btn = e.target.closest?.('.info-btn');
    if (btn) { e.preventDefault(); e.stopPropagation(); popFor === btn ? hidePop() : showPop(btn); return; }
    if (pop && !e.target.closest('.info-pop')) hidePop();
  }, true);
  // Alleen als je er zelf heen beweegt: verschijnt er een knopje onder een stilstaande muis, dan springt er niets open
  document.addEventListener('mousemove', e => {
    const btn = (e.movementX || e.movementY) && e.target.closest?.('.info-btn');
    if (btn && btn !== popFor && matchMedia('(hover: hover)').matches) showPop(btn);
  }, { passive: true });
  window.addEventListener('hashchange', hidePop);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') hidePop(); });
}
