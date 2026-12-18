// "Kort samengevat": een paar zinnen per partij. Waar ging het mis (welke fase), welke fout maak je vaker
// (vergeleken met je eerdere partijen) en een concrete tip daarvoor. Werkt in Node en browser, zonder DOM.
import { TAG_LABEL } from './review.js';

// Concrete tip per soort fout (in gewone taal, voor beginners)
export const TAG_TIP = {
  hangs_piece: 'Kijk vóór elke zet: welk stuk van mij staat straks aangevallen en niet (genoeg) gedekt?',
  loses_material: 'Tel bij slaan en ruilen eerst: hoeveel stukken vallen dat veld aan, en hoeveel verdedigen het?',
  allowed_mate: 'Kijk na elke zet van je tegenstander eerst naar schaakjes en dreigingen tegen je eigen koning.',
  missed_mate: 'Zoek elke zet eerst naar schaak, dan naar slaan, dan naar dreigingen. Zo vind je matjes.',
  missed_material: 'Kijk na elke zet van je tegenstander: staat er nu iets ongedekt dat ik gratis kan slaan?',
  fork: 'Let op velden waar een paard of pion twee van je stukken tegelijk kan aanvallen (vork).',
  stalemate_blunder: 'Sta je ver voor? Laat de koning van je tegenstander altijd een vrij veld, of geef schaak.',
  repetition_while_winning: 'Sta je voor? Speel dan niet steeds dezelfde zetten: drie keer dezelfde stelling is remise.',
  insufficient_while_winning: 'Sta je voor? Ruil je laatste pionnen niet weg: zonder genoeg materiaal is het remise.',
};

const PHASE_NL = { opening: 'de opening', middlegame: 'het middenspel', endgame: 'het eindspel' };
const ignore = t => t === 'delivered_mate';

// Tel de fouten (tags) van `color` in een (compacte of volledige) review
export function tagCounts(review, color) {
  const out = {};
  for (const m of review?.moves || []) {
    if ((m.c ?? m.color) !== color) continue;
    for (const t of m.tags || []) if (!ignore(t)) out[t] = (out[t] || 0) + 1;
  }
  return out;
}

// review: volledige reviewGame-uitkomst. color: jouw kleur. history: eerdere analyses
// ([{ playerColor, review }], nieuwste eerst; deze partij zelf niet). Geeft een lijst zinnen (HTML-vrij).
export function gameTakeaways(review, color, history = []) {
  if (!color) return [];
  const s = review.summary[color];
  const out = [];

  // 1. Fases: waar ging het goed, waar mis?
  const phases = Object.entries(s.phaseAcc || {}).filter(([, v]) => v !== undefined);
  if (phases.length >= 2) {
    phases.sort((a, b) => a[1] - b[1]);
    const [worst, wAcc] = phases[0];
    const [best, bAcc] = phases[phases.length - 1];
    if (bAcc - wAcc >= 8) out.push({ kind: 'phase', text: `${cap(PHASE_NL[best])} ging goed (${Math.round(bAcc)}%), in ${PHASE_NL[worst]} ging het mis (${Math.round(wAcc)}%).` });
    else out.push({ kind: 'phase', text: `Je speelde overal ongeveer even sterk (${phases.map(([p, v]) => `${PHASE_NL[p]} ${Math.round(v)}%`).join(', ')}).` });
  }

  // 2. Je fout van deze partij, vergeleken met eerdere partijen
  const here = tagCounts(review, color);
  const past = {};
  const recent = history.filter(a => a.playerColor && a.review).slice(0, 20);
  for (const a of recent) for (const [t, n] of Object.entries(tagCounts(a.review, a.playerColor))) past[t] = (past[t] || 0) + n;
  const pastTop = Object.entries(past).sort((a, b) => b[1] - a[1])[0];
  const top = Object.entries(here).sort((a, b) => b[1] - a[1] || (past[b[0]] || 0) - (past[a[0]] || 0))[0];
  if (top) {
    const [t, n] = top;
    let txt = `Je grootste valkuil hier: ${TAG_LABEL[t] || t} (${n}×).`;
    if (recent.length >= 3 && past[t]) {
      txt += pastTop && pastTop[0] === t
        ? ` Dat is ook je meest voorkomende fout in je laatste ${recent.length} partijen (${past[t]}×).`
        : ` In je laatste ${recent.length} partijen gebeurde dat ${past[t]}×.`;
    } else if (recent.length >= 3) txt += ` In je laatste ${recent.length} partijen gebeurde dat niet: een uitschieter.`;
    out.push({ kind: 'pattern', tag: t, text: txt });
    if (TAG_TIP[t]) out.push({ kind: 'tip', tag: t, text: `Tip: ${TAG_TIP[t]}` });
  } else if (pastTop && recent.length >= 3) {
    out.push({ kind: 'pattern', tag: pastTop[0], text: `Geen typische fout deze partij. Let wel op je meest voorkomende fout uit eerdere partijen: ${TAG_LABEL[pastTop[0]] || pastTop[0]} (${pastTop[1]}× in je laatste ${recent.length}).` });
  }

  // 3. Je sterkste moment
  const strong = review.moves.filter(m => m.color === color && ['brilliant', 'great', 'tricky'].includes(m.cls));
  if (strong.length) {
    const m = strong.find(x => x.cls === 'brilliant') || strong.find(x => x.cls === 'great') || strong[0];
    out.push({ kind: 'strong', ply: m.ply, text: `Sterkste moment: ${m.moveNo}${m.color === 'w' ? '.' : '...'} ${m.san}.` });
  }
  return out;
}

const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
