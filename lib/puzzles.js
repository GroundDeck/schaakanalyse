// Losse puzzels (uit de open database van Lichess): thema's, een puzzelrating die meegroeit, en de volgende puzzel kiezen.
// Werkt in Node en browser (geen DOM). data/puzzles.json: { themes: [..], puzzles: [[id, fen, "uci uci …", rating, [thema's]], …] }
// De eerste zet in de rij is van de tegenstander, daarna ben jij aan zet.

export const THEMES = {
  hangingPiece: { title: 'Hangende stukken', icon: '+', tip: 'Een stuk staat ongedekt. Kijk bij elke zet: wat kan ik slaan, en kan de ander terugslaan?' },
  fork: { title: 'Vork', icon: '♘', tip: 'Een vork: één stuk valt er twee tegelijk aan. De ander kan er maar één redden.' },
  pin: { title: 'Penning', icon: '♗', tip: 'Een penning: een stuk kan niet weg, omdat er een duurder stuk (of de koning) achter staat.' },
  skewer: { title: 'Spies', icon: '♖', tip: 'Een spies: je valt een duur stuk aan. Gaat het weg, dan pak je het stuk erachter.' },
  discoveredAttack: { title: 'Aftrekaanval', icon: '⇗', tip: 'Een aftrekaanval: je zet een stuk weg en het stuk erachter valt opeens iets aan.' },
  trappedPiece: { title: 'Gevangen stuk', icon: '▣', tip: 'Een gevangen stuk: het heeft geen veilig veld meer. Val het aan en je wint het.' },
  mateIn1: { title: 'Mat in 1', icon: '1#', tip: 'Mat in 1: kijk eerst naar alle schaakzetten, en of de koning dan nog weg kan.' },
  mateIn2: { title: 'Mat in 2', icon: '2#', tip: 'Mat in 2: zoek een zet waarna de koning bijna geen velden meer heeft, vaak een schaak.' },
  backRankMate: { title: 'Mat op de onderste rij', icon: '♜', tip: 'Mat op de onderste rij: de koning zit opgesloten achter zijn eigen pionnen.' },
  sacrifice: { title: 'Offer', icon: '!!', tip: 'Een offer: je geeft materiaal en krijgt er meer voor terug, of het is mat.' },
  deflection: { title: 'Weglokken', icon: '↷', tip: 'Weglokken: je dwingt een verdediger weg van het stuk of veld dat hij bewaakt.' },
  defensiveMove: { title: 'Verdedigen', icon: '⛨', tip: 'Verdedigen: zoek eerst wat de ander dreigt, en dan de zet die dat stopt.' },
  promotion: { title: 'Promotie', icon: '♕', tip: 'Promotie: een pion die de overkant haalt wordt een dame. Soms is dat meer waard dan een stuk.' },
  endgame: { title: 'Eindspel', icon: '♔', tip: 'Eindspel: weinig stukken op het bord. Je koning doet mee en pionnen willen naar de overkant.' },
};
// Bij de uitleg eerst het thema dat de puzzel het best beschrijft
const TELLING = ['mateIn1', 'fork', 'skewer', 'discoveredAttack', 'backRankMate', 'pin', 'trappedPiece', 'deflection', 'hangingPiece', 'sacrifice', 'mateIn2', 'promotion', 'defensiveMove', 'endgame'];
export const mainTheme = themes => TELLING.find(t => themes.includes(t)) || null;

export function readPuzzles(data) {
  return data.puzzles.map(([id, fen, moves, rating, th]) => ({ id, fen, moves: moves.split(' '), rating, themes: th.map(i => data.themes[i]) }));
}

export const MIN_RATING = 400;
// Puzzels zijn zwaarder geteld dan partijen: wie 400 speelt, lost puzzels van ±650 op.
export const startRating = rating => Math.round(Math.max(550, Math.min(2000, (rating || 400) + 250)));

// Nieuwe puzzelrating. In het begin grote stappen, zodat je snel op je eigen niveau zit.
export function nextRating(rating, puzzle, ok, n) {
  const expected = 1 / (1 + 10 ** ((puzzle - rating) / 400));
  const k = n < 12 ? 80 : n < 40 ? 40 : 20;
  return Math.max(MIN_RATING, Math.round(rating + k * ((ok ? 1 : 0) - expected)));
}

// Een puzzel rond `rating` die je nog niet had. Zijn ze op, dan de puzzel die het langst geleden is.
// seen: puzzel-id's, oudste eerst
export function pickPuzzle(list, rating, seen = [], rand = Math.random) {
  if (!list.length) return null;
  const had = new Map(seen.map((id, i) => [id, i]));
  for (let width = 60; width <= 480; width *= 2) {
    const near = list.filter(p => Math.abs(p.rating - rating) <= width && !had.has(p.id));
    if (near.length >= (width < 480 ? 4 : 1)) return near[Math.floor(rand() * near.length)];
  }
  const fresh = list.filter(p => !had.has(p.id));
  if (fresh.length) return fresh.reduce((a, b) => (Math.abs(b.rating - rating) < Math.abs(a.rating - rating) ? b : a));
  return list.reduce((a, b) => (had.get(b.id) < had.get(a.id) ? b : a));
}

// Snelle ronde: begint makkelijk en wordt steeds lastiger
export const roundRating = (rating, solved) => Math.max(MIN_RATING, rating - 350) + solved * 35;
