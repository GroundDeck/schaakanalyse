// Bekende openingen met zwart, voor de openingstrainer. Opzet van de gegevens: zie lib/repertoire.js.
export const ZWART = [
  {
    id: 'caro', color: 'b', vs: 'e4', title: 'Caro-Kann', en: 'Caro-Kann Defense', key: 'e4 c6 d4 d5', sub: 'Met zwart tegen e4: c6 en d5', icon: '♟', level: 1, style: 'Stevig',
    intro: 'Je speelt c6 en daarna d5. Zo pak je het midden zonder je loper op c8 op te sluiten.',
    good: ['Heel stevig: je koning komt zelden in gevaar.', 'Bijna altijd dezelfde opzet, dus makkelijk te onthouden.'],
    mind: 'Je staat soms wat krap. Speel op tijd c5 om lucht te krijgen.',
    basics: { c6: 'Bereidt d5 voor. Je loper op c8 blijft vrij.', d5: 'Val het midden aan.', Bf5: 'Zet de loper buiten, voordat je e6 speelt.', e6: 'Nu mag dit: je loper staat al buiten.', Nf6: 'Ontwikkelt je paard en kijkt naar het midden.', Nc6: 'Ontwikkelt je paard.', Nd7: 'Het paard steunt c5 en e5.', Be7: 'Klaar om te rokeren.', 'O-O': 'Koning veilig.', cxd5: 'Sla terug naar het midden.', Bg4: 'Zet het paard vast.', Bd6: 'De loper kijkt naar h2.', Bg6: 'De loper blijft op de lange lijn.', Bh7: 'Hier is de loper veilig.', Bxd3: 'Ruil. Je andere loper en je paarden staan goed.' },
    plans: [
      { t: 'Speel c5 en val het midden van wit aan.', a: ['c6c5'] },
      { t: 'Zet je torens op c8 en d8.', a: ['a8c8'] },
    ],
    lines: [
      {
        id: 'c-e5', title: 'Wit speelt door naar e5', n: 5,
        pgn: `e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7 {Het paard kan niet naar f6. Hier staat het ook goed: het gaat straks naar g6 of c6.} Nbd2 h6 {Een vluchtveld voor je loper als wit Nh4 speelt.} Nb3 a6 {Bereidt c5 voor. Nu kan er geen stuk naar b5.}`,
        plans: [
          { t: 'Speel c5 en val de pion op d4 aan.', a: ['c6c5', 'c5d4'] },
          { t: 'Zet je toren op c8. Daar gaat straks de lijn open.', a: ['a8c8'] },
        ],
      },
      {
        id: 'c-nc3', title: 'Wit dekt met Nc3', n: 5,
        pgn: `e4 c6 d4 d5 Nc3 dxe4 {Ruil. Zo verdwijnt een middenpion van wit.} Nxe4 Bf5 {Valt het paard aan en je loper staat buiten.} Ng3 Bg6 h4 {Wit wil je loper vangen met h5.} h6 {Geef hem een veld op h7.} Nf3 Nd7 {Houdt Ne5 tegen.} h5 Bh7 Bd3 Bxd3 Qxd3 e6`,
        plans: [
          { t: 'Speel Nf6, Be7 en rokeer. Je staat stevig.', a: ['g8f6', 'f8e7'] },
          { t: 'Daarna kun je met c5 het midden aanvallen.', a: ['c6c5'] },
        ],
      },
      {
        id: 'c-ruil', title: 'Wit ruilt op d5', n: 5,
        pgn: `e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 {Valt d4 aan.} c3 Nf6 Bf4 Bg4 {Je loper komt naar buiten en houdt f3 in de gaten.} Qb3 {Valt b7 aan.} Qd7 {Dekt b7 en maakt de weg vrij voor je toren.} Nd2 e6 Ngf3 Bd6 {Ruil de goede loper van wit.}`,
        plans: [
          { t: 'Loop met je b-pion naar b4. Zo maak je de pion op c3 zwak.', a: ['b7b5', 'b5b4', 'b4c3'] },
          { t: 'Ruil op f3 en op f4, en rokeer kort.', a: ['g4f3', 'd6f4'] },
        ],
      },
      {
        id: 'c-panov', title: 'Wit ruilt en speelt c4 (Panov)', n: 3,
        pgn: `e4 c6 d4 d5 exd5 cxd5 c4 {Wit wil open spel.} Nf6 Nc3 e6 {Dekt d5 stevig.} Nf3 Be7 cxd5 Nxd5 {Je paard blokkeert de pion op d4.} Bd3 Nc6 O-O O-O`,
        plans: [
          { t: 'De pion op d4 staat alleen. Zet er druk op met je lopers en je paard.', a: ['e7f6', 'c6d4'] },
          { t: 'Speel b6 en Bb7. Dan kijkt die loper mee naar d5.', a: ['b7b6', 'c8b7'] },
        ],
      },
      {
        id: 'c-twee', title: 'Wit speelt Nf3 en Nc3', n: 4,
        pgn: `e4 c6 Nf3 d5 Nc3 Bg4 {Zet het paard vast.} h3 Bxf3 {Ruil. Je andere stukken krijgen makkelijke velden.} Qxf3 e6 d3 Nf6 Bd2 Nbd7 {Je opzet staat. Niemand heeft een zwakte.}`,
        plans: [
          { t: 'Speel Bd6 of Be7 en rokeer kort.', a: ['f8d6'] },
          { t: 'Met d4 kun je het paard op c3 wegjagen en ruimte pakken.', a: ['d5d4', 'd4c3'] },
        ],
      },
      {
        id: 'c-bc4', title: 'Wit speelt Bc4', n: 4,
        pgn: `e4 c6 Bc4 d5 {Je wint meteen tijd: de loper moet weg.} exd5 cxd5 Bb3 Nc6 d4 Nf6 Nf3 Bg4 O-O e6 {Alles staat goed en f7 is dicht.}`,
        plans: [
          { t: 'Speel Bd6 en rokeer.', a: ['f8d6'] },
          { t: 'Met Na5 ruil je de loper op b3.', a: ['c6a5', 'a5b3'] },
        ],
      },
      {
        id: 'c-f3', title: 'Wit dekt met f3', n: 2,
        pgn: `e4 c6 d4 d5 f3 e6 {Rustig. De pion op f3 staat het witte paard in de weg.} Nc3 Bb4 {Zet het paard vast, zodat e4 zwakker wordt.} Bf4 Ne7 {Zo houd je de f-pion vrij en kun je snel rokeren.} Qd3 O-O`,
        plans: [
          { t: 'Speel c5 of b6 en val het midden aan.', a: ['c6c5', 'b7b6'] },
          { t: 'Met f5 breek je het midden van wit open.', a: ['f7f5', 'f5e4'] },
        ],
      },
    ],
  },
  {
    id: 'sic', color: 'b', vs: 'e4', title: 'Siciliaans', en: 'Sicilian Defense', key: 'e4 c5', sub: 'Met zwart tegen e4: c5', icon: '♟', level: 3, style: 'Aanvallend',
    intro: 'Je valt het midden aan met een zijpion. De partij wordt meteen scheef, dus je kunt met zwart echt op winst spelen.',
    good: ['De populairste verdediging op hoog niveau.', 'Je krijgt vaak de open c-lijn en een pion meer in het midden.'],
    mind: 'Wit valt snel aan. Je moet hier meer onthouden dan bij e5 of Caro-Kann.',
    basics: { exd5: 'Sla terug.', Qxd5: 'Sla terug. Hier staat je dame goed.', dxe5: 'Pak de pion.', e5: 'Jaag het paard weg en pak het midden.', Be6: 'De loper houdt d5 in de gaten.', Nbd7: 'Je laatste paard doet mee.', c5: 'Valt d4 aan zonder je middenpionnen te gebruiken.', d6: 'Houdt e5 tegen en opent de weg voor je loper.', cxd4: 'Ruil je zijpion tegen een middenpion.', Nf6: 'Valt e4 aan.', a6: 'Houdt stukken van b5 weg en bereidt b5 voor.', Nc6: 'Ontwikkelt je paard en kijkt naar d4.', e6: 'Dekt d5 en opent de weg voor je loper.', Be7: 'Klaar om te rokeren.', 'O-O': 'Koning veilig.', Bg7: 'De loper kijkt dwars door het midden.', g6: 'Je loper gaat naar g7.', d5: 'Breek het midden open.' },
    plans: [
      { t: 'Zet je toren op c8 en druk op de c-lijn.', a: ['a8c8'] },
      { t: 'Loop met b5 naar voren op de damekant.', a: ['b7b5'] },
    ],
    lines: [
      {
        id: 'z-be2', title: 'Open Siciliaans, wit speelt rustig Be2', n: 4,
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 {Dit is de Najdorf, de bekendste vorm.} Be2 e5 {Jaag het paard weg en pak het midden.} Nb3 Be7 O-O O-O Be3 Be6 {De loper houdt d5 in de gaten.}`,
        plans: [
          { t: 'Speel d5 als het kan. Dan heb je geen zwakke pion meer.', a: ['d6d5'] },
          { t: 'Je paard gaat via d7 naar b6 of c5.', a: ['b8d7', 'd7b6'] },
        ],
      },
      {
        id: 'z-be3', title: 'Open Siciliaans, wit speelt Be3 en f3', n: 4,
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 {Wit wil lang rokeren en met zijn pionnen op je koning af.} Be7 Qd2 O-O O-O-O Nbd7 g4 b5 {Jij valt aan de andere kant aan. Wacht niet.}`,
        plans: [
          { t: 'Met b4 jaag je het paard op c3 weg.', a: ['b5b4', 'b4c3'] },
          { t: 'Zet je paard op b6 en dan op c4.', a: ['d7b6', 'b6c4'] },
        ],
      },
      {
        id: 'z-bg5', title: 'Open Siciliaans, wit speelt Bg5', n: 3,
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 {Dekt d5 en f5. Zo staat f7 achter een muur.} f4 Be7 {Haalt de penning weg.} Qf3 Qc7 {De dame dekt e5 en kijkt langs de c-lijn.} O-O-O Nbd7 g4 b5 {Snel zijn. Jouw aanval is net zo gevaarlijk.}`,
        plans: [
          { t: 'Speel b4 en jaag het paard weg.', a: ['b5b4', 'b4c3'] },
          { t: 'Je loper gaat naar b7 en valt e4 aan.', a: ['c8b7', 'b7e4'] },
        ],
      },
      {
        id: 'z-bc4', title: 'Wit speelt meteen Bc4', n: 5,
        pgn: `e4 c5 Bc4 e6 {Sluit de loper af. f7 is meteen veilig.} Nf3 d5 {Win tijd op de loper.} exd5 exd5 Bb3 Nf6 d4 Nc6 O-O c4 {Sluit de loper op b3 op.} Re1+ Be7 Ba4 O-O`,
        plans: [
          { t: 'Zet je loper op g4. Het paard dat d4 dekt staat dan vast.', a: ['c8g4', 'g4f3'] },
          { t: 'Loop met b5 naar voren. De loper op a4 heeft weinig velden.', a: ['b7b5', 'b5a4'] },
        ],
      },
      {
        id: 'z-c3', title: 'Wit speelt c3 (Alapin)', n: 4,
        pgn: `e4 c5 c3 d5 {Nu kan het, want het paard van wit kan niet naar c3 om je dame weg te jagen.} exd5 Qxd5 d4 Nf6 Nf3 e6 Bd3 Nc6 O-O cxd4 cxd4 Be7 Nc3 Qd6 {De dame gaat opzij en houdt d4 in de gaten.}`,
        plans: [
          { t: 'De pion op d4 staat alleen. Zet er een toren tegenover op d8.', a: ['e8g8', 'c6d4'] },
          { t: 'Speel b6 en Bb7.', a: ['b7b6', 'c8b7'] },
        ],
      },
      {
        id: 'z-nc3', title: 'Wit speelt Nc3 en f4', n: 3,
        pgn: `e4 c5 Nc3 Nc6 f4 g6 {Je loper op g7 kijkt straks langs alles heen.} Nf3 Bg7 Bc4 e6 {Sluit de loper van wit af. f5 doet nu minder pijn.} O-O Nge7 {Het paard houdt f5 in de gaten.} d3 O-O`,
        plans: [
          { t: 'Speel d5 en win tijd op de loper.', a: ['d7d5', 'd5c4'] },
          { t: 'Zet je paard op d4.', a: ['c6d4'] },
        ],
      },
      {
        id: 'z-morra', title: 'Wit geeft een pion: d4 en c3 (Morra)', n: 4,
        pgn: `e4 c5 d4 cxd4 c3 dxc3 {Pak hem. Je moet daarna wel netjes verdedigen.} Nxc3 Nc6 Nf3 d6 {Houdt e5 tegen.} Bc4 e6 {Sluit de loper af.} O-O Nf6 Qe2 a6 {Geen stukken op b5.} Rd1 Qc7 {Weg van de toren op d1.}`,
        plans: [
          { t: 'Je hebt een pion meer. Speel Be7 en rokeer.', a: ['f8e7'] },
          { t: 'Daarna Bd7 en je toren naar c8.', a: ['c8d7', 'a8c8'] },
        ],
      },
      {
        id: 'z-dame', title: 'Wit slaat op d4 met de dame', n: 4,
        pgn: `e4 c5 d4 cxd4 Qxd4 Nc6 {Je wint gratis een zet.} Qd1 Nf6 {Valt e4 aan.} Nc3 e6 Nf3 Bb4 {Zet het paard vast en val e4 nog een keer aan.} Bd3 d5 {Pak het midden.} exd5 exd5 O-O O-O`,
        plans: [
          { t: 'Zet je loper op g4 en je toren op e8.', a: ['c8g4', 'f8e8'] },
          { t: 'Met d4 krijg je ruimte en jaag je het paard weg.', a: ['d5d4', 'd4c3'] },
        ],
      },
      {
        id: 'z-bb5', title: 'Wit geeft schaak met Bb5', n: 3,
        pgn: `e4 c5 Nf3 d6 Bb5+ Bd7 {De makkelijkste manier.} Bxd7+ Qxd7 {De dame staat hier goed. Je hebt geen zwakke plekken.} O-O Nf6 e5 dxe5 Nxe5 Qc8 {Uit de aanval van het paard.} Nc3 e6`,
        plans: [
          { t: 'Speel Be7 en rokeer kort.', a: ['f8e7'] },
          { t: 'Met Nbd7 ruil je het paard op e5.', a: ['b8d7', 'd7e5'] },
        ],
      },
    ],
  },
  {
    id: 'frans', color: 'b', vs: 'e4', title: 'Frans', en: 'French Defense', key: 'e4 e6 d4 d5', sub: 'Met zwart tegen e4: e6 en d5', icon: '♟', level: 2, style: 'Stevig',
    intro: 'Je bouwt een muur met e6 en d5 en valt daarna het midden van wit aan met c5.',
    good: ['Je weet altijd wat je plan is: c5 en druk op d4.', 'Veel witspelers verdedigen hun midden slecht.'],
    mind: 'Je loper op c8 zit achter je eigen pionnen. Zoek op tijd een veld voor hem.',
    basics: { e6: 'Bereidt d5 voor.', d5: 'Val e4 aan.', c5: 'Val d4 aan. Dit is je belangrijkste zet.', Nc6: 'Nog een aanvaller op d4.', Qb6: 'Drukt op d4 en b2 tegelijk.', Nf6: 'Ontwikkelt je paard.', Be7: 'Klaar om te rokeren.', Bd6: 'De loper kijkt naar h2.', 'O-O': 'Koning veilig.', cxd4: 'Ruil, dan staat d4 zwakker.', exd5: 'Sla terug. Je loper op c8 is nu vrij.', Nfd7: 'Het paard gaat terug en helpt bij c5.', 'Qa5+': 'Uit de aanval, en meteen schaak.', Nbd7: 'Je laatste paard doet mee.', Bxc5: 'Sla terug. De loper staat hier actief.' },
    plans: [
      { t: 'Val het midden aan met f6.', a: ['f7f6'] },
      { t: 'Breng je loper via d7 naar b5.', a: ['c8d7', 'd7b5'] },
    ],
    lines: [
      {
        id: 'f-e5', title: 'Wit speelt door naar e5', n: 5,
        pgn: `e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Be2 cxd4 {Ruil nu, want wit moet met een pion terugslaan.} cxd4 Nh6 {Dit paard gaat naar f5. Slaat wit met zijn loper op h6, dan pak jij b2.} Nc3 Nf5 {De derde aanvaller op d4.} Na4 Qa5+ Bd2 Bb4 {Nog een stuk erbij, en je ruilt zijn loper.}`,
        plans: [
          { t: 'Ruil op d2 en speel Bd7. Daarna wordt de c-lijn belangrijk.', a: ['b4d2', 'c8d7'] },
          { t: 'Rokeer kort en speel f6 om het midden af te breken.', a: ['e8g8', 'f7f6'] },
        ],
      },
      {
        id: 'f-ruil', title: 'Wit ruilt op d5', n: 5,
        pgn: `e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4 {Doe hetzelfde terug.} Nbd2 Nbd7 c3 c6 {Dekt d5. Alles staat gelijk en veilig.}`,
        plans: [
          { t: 'Zet je dame op c7 en je toren op e8.', a: ['d8c7', 'f8e8'] },
          { t: 'Je loper kan via h5 naar g6 om de sterke loper van wit te ruilen.', a: ['g4h5', 'h5g6'] },
        ],
      },
      {
        id: 'f-nc3', title: 'Wit dekt met Nc3', n: 4,
        pgn: `e4 e6 d4 d5 Nc3 Nf6 {Valt e4 nog een keer aan.} e5 Nfd7 f4 c5 Nf3 Nc6 Be3 cxd4 Nxd4 Bc5 {Drukt op het paard op d4.} Qd2 O-O O-O-O a6 {Bereidt b5 voor. De koningen staan aan andere kanten.}`,
        plans: [
          { t: 'Loop met b5 en b4 naar de witte koning.', a: ['b7b5', 'b5b4', 'b4c3'] },
          { t: 'Ruil op d4 en zet je loper op b7.', a: ['c6d4', 'b7b5', 'c8b7'] },
        ],
      },
      {
        id: 'f-nd2', title: 'Wit dekt met Nd2', n: 3,
        pgn: `e4 e6 d4 d5 Nd2 c5 {Val meteen aan. Het paard op d2 staat zijn eigen dame in de weg.} exd5 exd5 Ngf3 Nc6 Bb5 Bd6 dxc5 Bxc5 O-O Nge7 {Dekt c6, zodat de penning niets doet.} Nb3 Bd6 {De loper gaat uit de aanval en kijkt naar h2.}`,
        plans: [
          { t: 'Rokeer en zet je loper op g4.', a: ['e8g8', 'c8g4'] },
          { t: 'Je stukken staan vrij. Je pion op d5 dek je met stukken.', a: ['e7f5'] },
        ],
      },
      {
        id: 'f-d3', title: 'Wit speelt rustig d3', n: 4,
        pgn: `e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5 g3 Nc6 Bg2 Be7 O-O O-O Re1 b5 {Wit gaat naar jouw koning, dus jij neemt de damekant.}`,
        plans: [
          { t: 'Loop door met a5 en b4.', a: ['a7a5', 'b5b4'] },
          { t: 'Na e5 gaat je paard naar d7.', a: ['f6d7'] },
        ],
      },
      {
        id: 'f-bc4', title: 'Wit speelt Bc4', n: 4,
        pgn: `e4 e6 Bc4 d5 {Je wint tijd op de loper.} exd5 exd5 Bb3 Nf6 d4 Bd6 Nf3 O-O O-O c6 {Dekt d5 stevig, zodat de loper op b3 tegen een muur kijkt.}`,
        plans: [
          { t: 'Zet je loper op g4 en je paard op d7.', a: ['c8g4', 'b8d7'] },
          { t: 'Je toren gaat naar e8.', a: ['f8e8'] },
        ],
      },
    ],
  },
  {
    id: 'scand', color: 'b', vs: 'e4', title: 'Scandinavisch', en: 'Scandinavian Defense', key: 'e4 d5', sub: 'Met zwart tegen e4: meteen d5', icon: '♟', level: 1, style: 'Stevig',
    intro: 'Je valt e4 meteen aan. Wit kan bijna niet anders dan slaan, dus jij bepaalt wat er op het bord komt.',
    good: ['Heel weinig om te onthouden: wit heeft weinig keus.', 'Je loper op c8 komt altijd goed naar buiten.'],
    mind: 'Je dame komt vroeg naar buiten. Zet haar op a5 en laat haar niet vangen.',
    basics: { d5: 'Val e4 meteen aan.', Qxd5: 'Sla terug.', Qa5: 'Hier staat je dame veilig, en ze kijkt naar het paard op c3.', Nf6: 'Ontwikkelt je paard.', c6: 'Geeft je dame een weg terug naar c7 of d8.', Bf5: 'Zet de loper buiten, voordat je e6 speelt.', Bg4: 'Zet het paard vast.', e6: 'Nu mag dit: je loper staat al buiten.', Nc6: 'Ontwikkelt je paard.', Nbd7: 'Je laatste paard doet mee.', Bb4: 'Zet het paard vast.', 'O-O-O': 'Je koning is veilig en je toren drukt op d4.', Qxb4: 'Pak de pion.', Bd6: 'De loper kijkt naar h2.', 'O-O': 'Koning veilig.', Re8: 'Je toren pakt de open lijn.' },
    plans: [
      { t: 'Speel Nbd7 en Be7 en rokeer.', a: ['b8d7'] },
      { t: 'Je dame kan terug naar c7. Daar staat ze veilig.', a: ['a5c7'] },
    ],
    lines: [
      {
        id: 'n-hoofd', title: 'Wit speelt Nc3 en d4', n: 5,
        pgn: `e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6 Qe2 Bb4 {Zet het paard vast en maakt rokeren mogelijk.} O-O-O Nbd7`,
        plans: [
          { t: 'Ruil op c3 als je dame wordt aangevallen.', a: ['b4c3'] },
          { t: 'Rokeer kort en loop met b5 naar voren.', a: ['b7b5', 'b5c4'] },
        ],
      },
      {
        id: 'n-nf3', title: 'Wit speelt Nf3 en d4', n: 4,
        pgn: `e4 d5 exd5 Qxd5 Nf3 Bg4 {De dame hoeft nog niet weg, dus ontwikkel.} Be2 Nc6 O-O O-O-O {Snel. Je toren staat meteen op de d-lijn.} d4 Bxf3 {Ruil het paard dat d4 dekt.} Bxf3 Qxd4 {Je hebt een pion gewonnen.}`,
        plans: [
          { t: 'Ontwikkel met Nf6 en e6. Je hebt een pion meer.', a: ['g8f6', 'e7e6'] },
          { t: 'Ruil dames als het kan. Dan heeft wit geen aanval meer.', a: ['d4d1'] },
        ],
      },
      {
        id: 'n-b4', title: 'Wit offert een pion met b4', n: 1,
        pgn: `e4 d5 exd5 Qxd5 Nc3 Qa5 b4 {Een lokkertje. Pak hem gerust.} Qxb4 Rb1 Qd6 {Terug, en je hebt een pion meer.} Nf3 Nf6 d4 a6 {Houdt Nb5 en Bb5 tegen.}`,
        plans: [
          { t: 'Speel e6 en Be7 en rokeer. Je hebt een pion meer.', a: ['e7e6'] },
          { t: 'Dreigt er niets, ontwikkel dan je loper en je paard.', a: ['b8c6', 'c8f5'] },
        ],
      },
      {
        id: 'n-e5', title: 'Wit loopt door met e5', n: 4,
        pgn: `e4 d5 e5 c5 {Val het midden aan. Je loper op c8 is nog vrij.} Nf3 Nc6 {Valt e5 aan.} d4 Bg4 {Zet het paard vast dat d4 en e5 dekt.} c3 e6 Be2 Nge7 {Dit paard gaat naar f5 en valt d4 aan.}`,
        plans: [
          { t: 'Je paard gaat naar f5. Dan staat er veel druk op d4.', a: ['e7f5', 'f5d4'] },
          { t: 'Zet je dame op b6.', a: ['d8b6', 'b6b2'] },
        ],
      },
      {
        id: 'n-nc3', title: 'Wit slaat niet en speelt Nc3', n: 3,
        pgn: `e4 d5 Nc3 dxe4 {Pak de pion. Wit krijgt hem terug.} Nxe4 Nf6 {Vraag het paard om te ruilen.} Nxf6+ exf6 {Sla met de e-pion. Dan is je loper op f8 vrij en komt er een lijn open voor je toren.} d4 Bd6 Nf3 O-O Be2 Re8`,
        plans: [
          { t: 'Zet je loper op g4 en je paard op d7.', a: ['c8g4', 'b8d7'] },
          { t: 'Je pionnen op f6, f7 en g7 zijn een stevige muur voor je koning.', a: ['c7c6'] },
        ],
      },
    ],
  },
  {
    id: 'kid', color: 'b', vs: 'd4', title: 'Koningsindisch', en: "King's Indian Defense", key: 'd4 Nf6 c4 g6 Nc3 Bg7', sub: 'Met zwart tegen d4: Nf6, g6 en Bg7', icon: '♞', level: 2, style: 'Aanvallend',
    intro: 'Je laat wit het midden bouwen, rokeert snel, en valt het dan aan met e5. Daarna ga je op de koning af.',
    good: ['Dezelfde eerste zetten tegen bijna alles.', 'Je koning staat snel veilig en je krijgt een echte aanval.'],
    mind: 'Je staat eerst krap. Speel op tijd e5 of c5, anders word je weggedrukt.',
    basics: { Nf6: 'Houdt e4 tegen, voorlopig.', g6: 'Je loper gaat naar g7.', Bg7: 'De loper kijkt langs het hele midden.', d6: 'Houdt e5 van wit tegen en bereidt je eigen e5 voor.', 'O-O': 'Je koning staat al vroeg veilig.', e5: 'Nu val je het midden aan.', c5: 'Val het midden van opzij aan.', Nbd7: 'Het paard steunt e5.', Nc6: 'Nog meer druk op d4.', f5: 'Nu begint je aanval op de koning.', Qe7: 'Je dame steunt e5 en maakt plaats voor je torens.', exd5: 'Ruil, dan gaat de e-lijn open.', e6: 'Breek het midden open.' },
    plans: [
      { t: 'Speel e5 en val het midden aan.', a: ['e7e5'] },
      { t: 'Is het midden dicht? Speel dan f5 en ga op de koning af.', a: ['f7f5'] },
    ],
    lines: [
      {
        id: 'r-hoofd', title: 'Wit pakt het hele midden', n: 4,
        pgn: `d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 {De pion is niet echt te winnen: ruilt wit, dan staat zijn e4 onder druk.} O-O Nc6 {Dwingt wit om te kiezen.} d5 Ne7 {Het paard gaat naar de koningskant, waar jij aanvalt.} Ne1 Nd7 {Maakt de weg vrij voor je f-pion.} Nd3 f5`,
        plans: [
          { t: 'Speel f4 en daarna g5 en g4. Al je pionnen lopen naar de koning.', a: ['f5f4', 'g6g5', 'g5g4'] },
          { t: 'Je paard gaat via f6 terug om te helpen.', a: ['d7f6'] },
        ],
      },
      {
        id: 'r-f3', title: 'Wit speelt f3 en Be3', n: 2,
        pgn: `d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 {Val van opzij aan. Pakt wit op c5, dan krijg jij snelle stukken en open lijnen terug.} Nge2 Nc6 d5 Ne5 {Een sterk veld. Het paard valt c4 aan.} Ng3 e6 {Breek het midden open.} Be2 exd5 cxd5`,
        plans: [
          { t: 'Speel a6 en b5. Daar heb jij meer pionnen.', a: ['a7a6', 'b7b5'] },
          { t: 'Zet je toren op e8. De e-lijn is open en e4 is het doelwit.', a: ['f8e8'] },
        ],
      },
      {
        id: 'r-g3', title: 'Wit zet zijn loper op g2', n: 2,
        pgn: `d4 Nf6 c4 g6 g3 Bg7 Bg2 O-O Nc3 d6 Nf3 Nbd7 O-O e5 e4 c6 {Dekt d5 en geeft je dame ruimte.} h3 Re8 {Kijkt naar e4. Slaat wit op e5, dan sta je klaar.}`,
        plans: [
          { t: 'Ruil op d4 en zet je paard op c5.', a: ['e5d4', 'd7c5'] },
          { t: 'Je dame kan naar b6 en drukt dan op d4 en b2.', a: ['d8b6'] },
        ],
      },
      {
        id: 'r-london', title: 'Wit speelt de London', n: 5,
        pgn: `d4 Nf6 Bf4 g6 e3 Bg7 Nf3 d6 Be2 O-O O-O Nbd7 {Bereidt e5 voor, met winst van tijd op de loper.} h3 Qe8 {Dekt e5 van achteren. Nu kan de zet echt.} c4 e5 Bh2 Qe7`,
        plans: [
          { t: 'Speel e4 en jaag het paard op f3 weg.', a: ['e5e4', 'e4f3'] },
          { t: 'Speel a5, zodat wit op de damekant niet vooruit komt.', a: ['a7a5'] },
        ],
      },
      {
        id: 'r-f4', title: 'Wit speelt vier pionnen naar voren', n: 2,
        pgn: `d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 {Indrukwekkend, maar al die pionnen moeten gedekt worden.} O-O Nf3 c5 {Val van opzij aan.} d5 e6 {Breek het midden open voordat wit klaar is.} Be2 exd5 cxd5 Re8 {Valt e4 aan.}`,
        plans: [
          { t: 'Speel b5. Slaat het paard, dan pak jij e4.', a: ['b7b5', 'f6e4'] },
          { t: 'Zet je loper op g4 en ruil het paard dat d4 en e5 dekt.', a: ['c8g4', 'g4f3'] },
        ],
      },
      {
        id: 'r-nf3', title: 'Wit speelt Nf3 en e3', n: 3,
        pgn: `d4 Nf6 Nf3 g6 e3 Bg7 Bd3 d6 O-O O-O Nbd2 Nc6 {Bereidt e5 voor.} c3 e5 {Precies op tijd.} e4 Nh5 {Het paard gaat naar f4, vlak bij de koning.}`,
        plans: [
          { t: 'Spring naar f4 en val de loper op d3 aan.', a: ['h5f4', 'f4d3'] },
          { t: 'Zet je dame op f6 of e7.', a: ['d8f6'] },
        ],
      },
    ],
  },
  {
    id: 'slav', color: 'b', vs: 'd4', title: 'Slavisch', en: 'Slav Defense', key: 'd4 d5 c4 c6', sub: 'Met zwart tegen d4 en c4: d5 en c6', icon: '♟', level: 2, style: 'Stevig',
    intro: 'Je dekt d5 met c6, zodat je loper op c8 vrij blijft. Lijkt veel op de Caro-Kann.',
    good: ['Heel stevig, en je hebt geen slechte loper.', 'Past goed bij de Caro-Kann: dezelfde pionnen, dezelfde plannen.'],
    mind: 'Dit werkt alleen als wit c4 speelt. Doet hij dat niet, kijk dan bij "Zwart tegen d4 en de rest".',
    basics: { d5: 'Pak een plek in het midden.', c6: 'Dekt d5. Je loper op c8 blijft vrij.', Nf6: 'Ontwikkelt je paard en dekt d5.', dxc4: 'Pak de pion. Wit moet tijd steken in terugpakken.', Bf5: 'Zet de loper buiten, voordat je e6 speelt.', e6: 'Nu mag dit: je loper staat al buiten.', Bb4: 'Zet het paard op c3 vast, zodat e4 lastig wordt.', 'O-O': 'Koning veilig.', cxd5: 'Sla terug naar het midden.', Nc6: 'Ontwikkelt je paard.', Bd6: 'Ruil de goede loper van wit.', Nbd7: 'Je laatste paard doet mee.', Bxd3: 'Ruil. Dat is prima voor jou.', Qxd6: 'Sla terug. Je dame staat hier goed.', Bg4: 'Zet je loper buiten voordat je e6 speelt.' },
    plans: [
      { t: 'Speel c5 of e5 als je klaarstaat.', a: ['c6c5'] },
      { t: 'Zet je toren op c8.', a: ['a8c8'] },
    ],
    lines: [
      {
        id: 'v-hoofd', title: 'De hoofdlijn met Nf3 en Nc3', n: 4,
        pgn: `d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 {Houdt b5 tegen.} Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Nbd7`,
        plans: [
          { t: 'Wit wil e4. Zet je loper op g6 en houd dat veld in de gaten.', a: ['f5g6'] },
          { t: 'Speel later c5 of e5 en breek het midden open.', a: ['c6c5'] },
        ],
      },
      {
        id: 'v-ruil', title: 'Wit ruilt op d5', n: 5,
        pgn: `d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 Nc6 Bf4 Bf5 {Doe hetzelfde. Er is niets aan de hand.} e3 e6 Bd3 Bxd3 Qxd3 Bd6 Bxd6 Qxd6`,
        plans: [
          { t: 'Rokeer en zet een toren op de c-lijn. Dat is de enige open lijn.', a: ['e8g8', 'a8c8'] },
          { t: 'Je paard wil via a5 naar c4.', a: ['c6a5', 'a5c4'] },
        ],
      },
      {
        id: 'v-e3', title: 'Wit speelt rustig e3', n: 4,
        pgn: `d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 {Wit wil je loper ruilen.} Bg6 {Laat hem maar. Na de ruil heb jij de h-lijn.} Nxg6 hxg6 {Sla met de h-pion. Je toren op h8 doet nu mee.} Bd3 Nbd7 O-O Bd6`,
        plans: [
          { t: 'Je toren en je loper kijken allebei naar h2.', a: ['d6h2', 'h8h2'] },
          { t: 'Zet je dame op c7 of e7.', a: ['d8c7'] },
        ],
      },
      {
        id: 'v-nc3', title: 'Wit speelt eerst Nc3', n: 3,
        pgn: `d4 d5 c4 c6 Nc3 Nf6 e3 a6 {Een nuttige wachtzet: je bereidt b5 voor.} Nf3 b5 {Vraag wit wat hij met c4 wil.} b3 Bg4 Be2 e6 O-O Nbd7`,
        plans: [
          { t: 'Speel Bd6 of Be7 en rokeer kort.', a: ['f8d6'] },
          { t: 'Met c5 of b4 pak je ruimte op de damekant.', a: ['b5b4', 'b4c3'] },
        ],
      },
    ],
  },
];
