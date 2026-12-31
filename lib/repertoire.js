// Openingstrainer: de lijnen, de bekende valletjes en de plannen voor erna. Alleen gegevens; het rekenwerk staat in lib/opening-trainer.js.
// Alle zetten zijn nagerekend met Stockfish : nooit meer dan ongeveer een halve pion slechter dan de beste zet.
//
// pgn: de zetten in SAN. Tekst tussen { } hoort bij de zet ervoor: bij jouw zet waarom je hem speelt, bij de tegenstander wat hij wil.
//   Een uitleg hoeft maar in één lijn te staan: dezelfde stelling in een andere lijn krijgt hem vanzelf.
// n: hoe vaak je dit ongeveer tegenkomt (1 = zelden, 5 = heel vaak); jouw eigen partijen tellen daar bovenop.
// plans: "Wat nu?" aan het eind: { t: tekst, a: pijlen }.
// key: de zetten waaraan je de opening herkent (voor het bordje en de naam). en: de Engelse naam, zoals op chess.com.
// level: 1 = makkelijk te leren, 3 = veel te onthouden. vs: tegen welke eerste zet van wit (alleen bij zwart). good/mind: waarom wel, en waar je op let.
// traps: valletjes die hierbij horen. De andere bekende openingen staan in repertoire-wit.js en repertoire-zwart.js.
// basics: korte uitleg bij een zet die in elke lijn terugkomt, als er bij die stelling niets eigens staat.

import { WIT } from './repertoire-wit.js';
import { ZWART } from './repertoire-zwart.js';

const LONDON_PLANS = [
  { t: 'Zet je paard op Ne5. Daar staat het sterk, en met de pion naar f4 zet je het vast.', a: ['f3e5', 'f2f4'] },
  { t: 'Staat je paard op e5? Dan kan je dame naar f3 of h5. Samen met je loper op d3 val je h7 aan.', a: ['d3h7', 'd1h5'] },
  { t: 'Open het midden met e4 als je stukken klaarstaan en je koning veilig is.', a: ['e3e4'] },
];

const VAST = [
  {
    id: 'london', color: 'w', title: 'London', en: 'London System', key: 'd4 d5 Bf4', sub: 'Met wit: d4 en Bf4', icon: '♗', level: 1, style: 'Stevig', traps: ['t-englund', 't-nh5', 't-nfd2', 't-b2', 't-d6e5'],
    good: ['Bijna altijd dezelfde opstelling, wat zwart ook doet.', 'Je koning staat veilig en je weet waar je aanval komt.'],
    mind: 'Speel Bf4 vóór e3, anders zit je loper opgesloten.',
    intro: 'Eén opstelling voor bijna alles: pionnen op d4, e3 en c3, loper op f4, paarden op f3 en d2, loper op d3. Daarna rokeren en aanvallen.',
    basics: {
      Bf4: 'De loper gaat naar buiten vóórdat je e3 speelt.', e3: 'Dekt d4 en maakt de weg vrij voor je andere loper.',
      Nf3: 'Je paard komt in het spel en kijkt naar e5.', Bd3: 'Je loper kijkt naar h7, vlak naast de zwarte koning.',
      Bg3: 'Ga opzij voor de ruil. Slaat zwart op g3, dan sla je terug met je h-pion.', Qxd3: 'Sla terug met de dame. Zij staat daar goed.',
      'O-O': 'Breng je koning in veiligheid en je toren in het spel.',
    },
    lines: [
      {
        id: 'l-hoofd', title: 'Zwart zet alles netjes neer', n: 5,
        pgn: `d4 {Een pion in het midden, en ruimte voor je loper op c1.} d5 Bf4 {De loper gaat naar buiten vóórdat je e3 speelt. Anders zit hij opgesloten achter je eigen pionnen.} Nf6 e3 {Dekt je pion op d4 en maakt de weg vrij voor je andere loper.} e6 Nf3 {Je paard komt in het spel en kijkt naar e5.} Bd6 {Zwart wil je sterke loper ruilen.} Bg3 {Ga opzij. Slaat zwart op g3, dan sla je terug met je h-pion en krijgt je toren een open lijn.} O-O Bd3 {Je loper kijkt nu naar h7, vlak naast de zwarte koning.} c5 c3 {Houdt je midden stevig. Slaat zwart op d4, dan sla jij terug met een pion.} Nc6 Nbd2 {Je laatste paard doet mee en helpt om later e4 te spelen. Je opstelling staat.}`,
        plans: LONDON_PLANS,
      },
      {
        id: 'l-ruil', title: 'Zwart ruilt de lopers op g3', n: 3,
        pgn: `d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 {Sla terug met de h-pion, naar het midden toe. Je toren op h1 kijkt nu recht naar h7.} O-O Bd3 {Loper en toren wijzen nu allebei naar h7.} Nbd7 Nbd2 {Rokeer nog niet: je toren staat op h1 precies goed voor de aanval.}`,
        plans: [
          { t: 'Speel Ne5 en daarna je dame naar f3. Alles wijst dan naar de zwarte koning.', a: ['f3e5', 'd1f3', 'f3h5'] },
          { t: 'Jaag het paard op f6 weg met g4 en g5. Dat paard beschermt h7.', a: ['g3g4', 'g4g5'] },
          { t: 'Rokeer lang. Je koning staat dan veilig en je toren op h1 blijft aanvallen.', a: ['e1c1', 'h1h7'] },
        ],
      },
      {
        id: 'l-pc6-bg4', title: 'Zwart speelt Nc6 en Bg4', n: 4,
        pgn: `d4 d5 Bf4 Nc6 {Het paard staat zijn eigen c-pion in de weg. Dat is goed voor jou.} e3 Nf6 Nf3 Bg4 {Zwart zet je paard vast: het staat voor je dame.} Be2 {Haalt de penning weg. Je paard mag nu weer gewoon zetten.} e6 O-O {Breng je koning in veiligheid.} Bd6 Bg3 {Hetzelfde als altijd: laat hem maar ruilen op g3 als hij dat wil.} O-O Nbd2 {Je laatste paard doet mee.}`,
        plans: [
          { t: 'Speel c4 en val het midden aan. Zwart kan niet met een c-pion helpen, want zijn paard staat ervoor.', a: ['c2c4', 'c4d5'] },
          { t: 'Vraag met h3 wat de loper wil: ruilen of weggaan.', a: ['h2h3'] },
          { t: 'Gaat de c-lijn open? Zet er een toren op en druk op c7.', a: ['a1c1', 'c1c7'] },
        ],
      },
      {
        id: 'l-pc6-bf5', title: 'Zwart speelt Nc6 en Bf5', n: 3,
        pgn: `d4 d5 Bf4 Nc6 e3 Nf6 Nf3 Bf5 {Zwart doet jouw loper na. Let op Nb4: dan worden c2 en je loper lastig.} Bd3 {Ruil zijn goede loper. Bovendien is c2 nu gedekt.} Bxd3 Qxd3 {Sla terug met de dame. Zij staat hier goed en dekt alles.} e6 O-O Bd6 Bg3`,
        plans: [
          { t: 'Speel c4 en val d5 aan.', a: ['c2c4', 'c4d5'] },
          { t: 'Zet je paard op d2 en open het midden met e4.', a: ['b1d2', 'e3e4'] },
          { t: 'Met Qb5 val je twee dingen tegelijk aan: het paard op c6 en de pion op b7.', a: ['d3b5', 'b5b7'] },
        ],
      },
      {
        id: 'l-qb6', title: 'Zwart valt b2 aan met c5 en Qb6', n: 3,
        pgn: `d4 d5 Bf4 c5 {Zwart valt meteen je midden aan.} e3 Nc6 c3 {Dekt d4 nog een keer. Je pionnen op c3, d4 en e3 zijn samen een muur.} Qb6 {De dame valt je pion op b2 aan, want je loper staat daar niet meer.} Qb3 {Dekt b2 en biedt een dameruil aan. Slaat zwart, dan krijgt je toren op a1 een open lijn.} c4 Qc2 {Ga opzij. Zwart heeft zijn pion vastgezet, dus de druk op d4 is weg.} Nf6 Nd2 {Rustig verder met je stukken. Straks wil je e4 spelen.}`,
        plans: [
          { t: 'Speel e4. De zwarte pion op c4 is te ver doorgelopen en kan je midden niet meer aanvallen.', a: ['e3e4'] },
          { t: 'Zet je paard op f3 en daarna op e5.', a: ['g1f3', 'f3e5'] },
          { t: 'Val de pionnenketen aan met b3.', a: ['b2b3', 'b3c4'] },
        ],
      },
      {
        id: 'l-b2', title: 'Zwart speelt meteen Qb6', n: 2,
        pgn: `d4 d5 Bf4 c5 e3 Qb6 {De dame komt vroeg naar buiten en kijkt naar b2.} Nc3 {Laat de pion maar staan. Je valt d5 aan, en pakken op b2 loopt voor zwart slecht af.} Qxb2 {Zwart pakt de pion toch.} Nxd5 {Nu dreigt Nc7+: schaak, en tegelijk val je de toren op a8 aan.}`,
        plans: [
          { t: 'Nc7+ valt de koning en de toren tegelijk aan.', a: ['d5c7', 'c7a8'] },
          { t: 'Met Rb1 jaag je de dame weg. Ze heeft weinig velden.', a: ['a1b1', 'b1b2'] },
          { t: 'Bb5+ brengt nog een stuk in de aanval, met schaak.', a: ['f1b5', 'b5e8'] },
        ],
      },
      {
        id: 'l-bf5', title: 'Zwart doet je na met Bf5', n: 3,
        pgn: `d4 d5 Bf4 Bf5 {Zwart speelt jouw opening terug.} e3 e6 Bd3 {Ruil de loper die straks je koning kan aanvallen.} Bxd3 Qxd3 Nf6 Nf3 Bd6 Bg3 O-O O-O`,
        plans: [
          { t: 'Speel c4 en val het midden aan. Jij bent aan zet, dus jij begint.', a: ['c2c4', 'c4d5'] },
          { t: 'Zet je paard op d2 en open het midden met e4.', a: ['b1d2', 'e3e4'] },
          { t: 'Ne5 blijft een sterk veld voor je paard.', a: ['f3e5'] },
        ],
      },
      {
        id: 'l-e6-c5', title: 'Zwart speelt e6 en ruilt op d4', n: 2,
        pgn: `d4 e6 Bf4 c5 e3 cxd4 exd4 {Sla terug met de e-pion. Je loper op c1 is al buiten, dus niets zit in de weg.} Nc6 c3 {Dekt d4 stevig.} Nf6 Nf3 d5 Bd3`,
        plans: [
          { t: 'Rokeer en zet een toren op e1. Je hebt een open e-lijn.', a: ['e1g1', 'f1e1'] },
          { t: 'Ne5 en daarna je dame naar f3: alles naar de koning.', a: ['f3e5', 'd1f3'] },
          { t: 'Speel Nbd2 en breng het paard via f1 naar g3.', a: ['b1d2', 'd2f1', 'f1g3'] },
        ],
      },
      {
        id: 'l-bb4', title: 'Zwart geeft schaak op b4', n: 3,
        pgn: `d4 e6 Bf4 Bb4+ {Een schaak dat zwart weinig oplevert.} c3 {Deze zet wilde je toch al doen, en de loper moet nu weer weg.} Ba5 e3 Nf6 Nf3 O-O Bd3`,
        plans: [
          { t: 'Rokeer en speel daarna b4. De loper op a5 moet dan nog een keer weg.', a: ['e1g1', 'b2b4', 'b4a5'] },
          { t: 'Met Nbd2 en e4 pak je het hele midden.', a: ['b1d2', 'e3e4'] },
          { t: 'Val h7 aan met je loper en dame.', a: ['d3h7', 'd1c2'] },
        ],
      },
      {
        id: 'l-ki', title: 'Zwart speelt g6 en Bg7', n: 3,
        pgn: `d4 Nf6 Bf4 g6 {Zwart wil zijn loper op g7 zetten, gericht op jouw midden.} e3 Bg7 Nf3 d6 h3 {Maakt h2 vrij voor je loper. Zo kan het zwarte paard hem niet opjagen via h5.} O-O Be2 {De loper op d3 zou hier tegen een muur kijken. Op e2 staat hij veilig.} Nbd7 O-O`,
        plans: [
          { t: 'Speel c4 en neem ruimte aan de damekant.', a: ['c2c4', 'b2b4'] },
          { t: 'Zet zwart op slot met c3 en Nbd2, en kijk rustig wat hij doet.', a: ['c2c3', 'b1d2'] },
          { t: 'Speelt zwart e5, dan ga je met je loper naar h2. Daar blijft hij veilig.', a: ['f4h2'] },
        ],
      },
      {
        id: 'l-g6', title: 'Zwart begint met g6', n: 3,
        pgn: `d4 g6 Bf4 {Je opstelling werkt tegen bijna alles. Begin er gewoon mee.} Bg7 e3 d6 Nf3 Nf6 h3 O-O Be2 Nbd7 O-O`,
        plans: [
          { t: 'Speel c4 en neem ruimte aan de damekant.', a: ['c2c4', 'b2b4'] },
          { t: 'Zet zwart op slot met c3 en Nbd2, en kijk rustig wat hij doet.', a: ['c2c3', 'b1d2'] },
          { t: 'Speelt zwart e5, dan ga je met je loper naar h2. Daar blijft hij veilig.', a: ['f4h2'] },
        ],
      },
      {
        id: 'l-d6', title: 'Zwart begint met d6', n: 3,
        pgn: `d4 d6 Bf4 {Speelt zwart nu te snel e5, dan win je een pion: dat staat bij de valletjes.} Nf6 Nf3 {Eerst het paard, dan houd je e5 in de gaten.} g6 e3 Bg7 h3 O-O Be2 Nbd7 O-O`,
        plans: [
          { t: 'Speel c4 en neem ruimte aan de damekant.', a: ['c2c4', 'b2b4'] },
          { t: 'Zet zwart op slot met c3 en Nbd2, en kijk rustig wat hij doet.', a: ['c2c3', 'b1d2'] },
          { t: 'Speelt zwart e5, dan ga je met je loper naar h2. Daar blijft hij veilig.', a: ['f4h2'] },
        ],
      },
      {
        id: 'l-c6', title: 'Zwart begint met c6', n: 2,
        pgn: `d4 c6 Bf4 d5 e3 Bf5 {Zwart zet zijn loper ook eerst naar buiten.} Bd3 {Ruil de loper die straks je koning kan aanvallen.} Bxd3 Qxd3 e6 Nf3 Nf6 O-O`,
        plans: [
          { t: 'Speel c4 en val het midden aan.', a: ['c2c4', 'c4d5'] },
          { t: 'Zet je paard op d2 en open het midden met e4.', a: ['b1d2', 'e3e4'] },
          { t: 'Ne5 is een sterk veld voor je paard.', a: ['f3e5'] },
        ],
      },
      {
        id: 'l-nc6', title: 'Zwart begint met Nc6', n: 3,
        pgn: `d4 Nc6 Nf3 {Hier eerst je paard. Na Bf4 zou zwart met e5 je pion en je loper tegelijk aanvallen.} d5 Bf4 {Nu e5 gedekt is, mag de loper naar buiten.} Nf6 e3 Bg4 Be2 e6 O-O`,
        plans: [
          { t: 'Speel c4 en val het midden aan. Zwart kan niet met een c-pion helpen, want zijn paard staat ervoor.', a: ['c2c4', 'c4d5'] },
          { t: 'Vraag met h3 wat de loper wil: ruilen of weggaan.', a: ['h2h3'] },
          { t: 'Breng je laatste paard in het spel met Nbd2.', a: ['b1d2'] },
        ],
      },
      {
        id: 'l-f5', title: 'Zwart begint met f5', n: 1,
        pgn: `d4 f5 {Het Hollands. Zwart maakt zijn eigen koning wat zwakker.} Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O O-O`,
        plans: [
          { t: 'Speel c4 en zet je paard op c3. Zo houd je e4 in de gaten.', a: ['c2c4', 'b1c3'] },
          { t: 'Open het midden met e4 als je klaarstaat. De zwarte koning staat minder veilig.', a: ['b1d2', 'e3e4'] },
          { t: 'Ne5 blijft een sterk veld.', a: ['f3e5'] },
        ],
      },
      {
        id: 'l-b6', title: 'Zwart speelt b6 en Bb7', n: 2,
        pgn: `d4 Nf6 Bf4 e6 e3 b6 Nf3 Bb7 Bd3 {Je loper en die op b7 vechten om het veld e4.} Be7 O-O`,
        plans: [
          { t: 'Speel Nbd2 en daarna e4. Dan staat de loper op b7 tegen een muur te kijken.', a: ['b1d2', 'e3e4'] },
          { t: 'c4 geeft je nog meer ruimte in het midden.', a: ['c2c4'] },
          { t: 'Ne5 en dan Qf3: je valt aan en je ruilt zijn loper op b7.', a: ['f3e5', 'd1f3'] },
        ],
      },
      {
        id: 'l-e5', title: 'Zwart geeft een pion met e5', n: 4,
        pgn: `d4 e5 {Het Englund-gambiet. Zwart geeft een pion en hoopt op een valletje.} dxe5 {Pak hem gewoon. Je krijgt er een pion voor.} Nc6 Nf3 {Dekt je pion op e5 en brengt een paard in het spel.} d6 exd6 {Ruil nog een keer. Je blijft een pion voor.} Bxd6 e3`,
        plans: [
          { t: 'Rokeer snel. Je staat een pion voor, dus je hoeft niets te forceren.', a: ['f1e2', 'e1g1'] },
          { t: 'Zet je paard op c3 en dan op e4 of b5, tegen de loper op d6.', a: ['b1c3', 'c3e4', 'e4d6'] },
          { t: 'Ruil stukken als het kan. Met een pion meer wordt het eindspel makkelijker voor jou.', a: [] },
        ],
      },
      {
        id: 'l-e5-d6', title: 'Zwart geeft een pion en speelt d6', n: 2,
        pgn: `d4 e5 dxe5 d6 Nf3 dxe5 Qxd8+ {Ruil de dames. De zwarte koning moet terugslaan en mag niet meer rokeren.} Kxd8 Nxe5 {Een pion gewonnen, en je paard valt f7 aan. Daar pak je de koning en de toren tegelijk aan.}`,
        plans: [
          { t: 'Dreiging: Nxf7+ met een vork op de koning en de toren.', a: ['e5f7', 'f7h8'] },
          { t: 'Breng je loper naar f4 en rokeer lang. Je toren staat dan meteen op de d-lijn, tegenover de koning.', a: ['c1f4', 'e1c1'] },
        ],
      },
    ],
  },
  {
    id: 'e5', color: 'b', title: 'Zwart tegen e4: e5', en: "King's Pawn Game", key: 'e4 e5', vs: 'e4', sub: 'Met zwart tegen e4: e5', icon: '♟', level: 1, style: 'Stevig', traps: ['t-herder-qh5', 't-herder-qf3', 't-herder-g6', 't-g4', 't-f7-ng5', 't-jerome', 't-vork-d5', 't-spaans'],
    good: ['Je pakt meteen je deel van het midden.', 'Je leert de bekendste stellingen die er zijn.'],
    mind: 'Let de eerste zetten op f7. Daar gaan bijna alle snelle aanvallen naartoe.',
    intro: 'Tegen 1. e4 speel je zelf e5. Daarna steeds hetzelfde idee: paarden naar f6 en c6, loper naar c5, d6 en rokeren. De lijnen laten zien waar je moet opletten.',
    basics: {
      Nf6: 'Een paard in het spel, en je valt e4 aan.', Nc6: 'Dekt e5 en ontwikkelt een stuk.', Bc5: 'Je loper kijkt naar f2, het zwakste veld van wit.',
      Be7: 'Rustig, en klaar om te rokeren.', d6: 'Dekt e5 en maakt je loper op c8 vrij.', 'O-O': 'Koning in veiligheid, toren in het spel.',
      dxe4: 'Je hebt je stuk terug.', Nxd5: 'Je hebt je pion terug en je paard staat sterk in het midden.',
    },
    lines: [
      {
        id: 'e-bc4', title: 'Wit speelt Bc4', n: 5,
        pgn: `e4 e5 {Pak ook je deel van het midden. Je loper en dame krijgen ruimte.} Bc4 {De loper kijkt naar f7, je zwakste veld.} Nf6 {De beste zet: je valt e4 aan, en Qh5 kan niet meer, want dan sla je de dame.} d3 Bc5 {Je loper kijkt nu naar f2, net zoals zijn loper naar f7 kijkt.} Nf3 Nc6 {Dekt je pion op e5.} O-O d6 {Dekt e5 nog een keer en maakt je loper op c8 vrij.} c3 O-O {Koning veilig. Je hele opstelling staat.}`,
        plans: [
          { t: 'Speel Bg4 en zet het paard op f3 vast. Dat paard beschermt de witte koning.', a: ['c8g4', 'g4f3'] },
          { t: 'Geef je loper een vluchtveld met a6. Dan kan hij naar a7 als wit hem aanvalt.', a: ['a7a6', 'c5a7'] },
          { t: 'Breng je paard via e7 naar g6, richting de witte koning.', a: ['c6e7', 'e7g6'] },
        ],
      },
      {
        id: 'e-bc4-qf3', title: 'Wit speelt Bc4 en Qf3', n: 3,
        pgn: `e4 e5 Bc4 Nf6 Qf3 {Wit hoopt op mat op f7, maar je paard op f6 staat in de weg.} Nc6 {Gewoon verder ontwikkelen. Je wilt Nd4 spelen, tegen de dame en c2.} Ne2 Bc5 d3 d6 {Je loper op c8 mag nu ook meedoen, en wil naar g4.}`,
        plans: [
          { t: 'Speel Bg4. De dame op f3 moet weg, en daarna staat het paard op e2 in de problemen.', a: ['c8g4', 'g4f3'] },
          { t: 'Rokeer. Daarna is f7 geen zwak punt meer.', a: ['e8g8'] },
          { t: 'Jaag de dame verder op met Nd4.', a: ['c6d4', 'd4f3'] },
        ],
      },
      {
        id: 'e-bc4-nc3', title: 'Wit speelt Bc4 en Nc3', n: 3,
        pgn: `e4 e5 Bc4 Nf6 Nc3 Nxe4 {Een truc: je geeft het paard even terug, maar je wint het zo weer.} Nxe4 d5 {Deze pion valt het paard en de loper tegelijk aan. Wit kan er maar één redden.} Bd3 dxe4 Bxe4 Bd6 {Dekt e5. Je hebt een pion in het midden en wit niet.}`,
        plans: [
          { t: 'Rokeer en speel f5. De loper op e4 moet dan weg en jij pakt het midden.', a: ['e8g8', 'f7f5', 'f5e4'] },
          { t: 'Zet je paard op c6 en je loper op e6. Al je stukken hebben ruimte.', a: ['b8c6', 'c8e6'] },
        ],
      },
      {
        id: 'e-qh5', title: 'Wit speelt meteen Qh5', n: 4,
        pgn: `e4 e5 Qh5 {Wit valt e5 aan en wil met Bc4 mat geven op f7.} Nc6 {Eerst e5 dekken.} Bc4 {Nu dreigt mat: Qxf7.} g6 {Houdt het mat tegen en jaagt de dame weg.} Qf3 {Weer mat dreigen op f7.} Nf6 {Zet je paard ertussen. De dreiging is voorbij en je hebt meer stukken in het spel.} Ne2 Bg7 {Maak de rokade klaar.} d3 d6 {Geeft je andere loper ruimte.}`,
        plans: [
          { t: 'Bg4 valt de dame aan. Ze moet alweer lopen, en jij ontwikkelt.', a: ['c8g4', 'g4f3'] },
          { t: 'Nd4 valt de dame en c2 tegelijk aan.', a: ['c6d4', 'd4c2'] },
          { t: 'Rokeer. Je koning staat veilig achter g6 en de loper op g7.', a: ['e8g8'] },
        ],
      },
      {
        id: 'e-ital', title: 'Italiaans: Nf3 en Bc4', n: 5,
        pgn: `e4 e5 Nf3 {Wit valt je pion op e5 aan.} Nc6 {Dekt e5 en ontwikkelt een stuk.} Bc4 Bc5 {Zet je loper ook actief neer. Hij kijkt naar f2.} c3 {Wit wil d4 spelen.} Nf6 {Val e4 aan, dan heeft wit minder tijd voor d4.} d3 d6 O-O O-O`,
        plans: [
          { t: 'Speel a6, zodat je loper naar a7 kan en op de diagonaal blijft.', a: ['a7a6', 'c5a7'] },
          { t: 'Ruil de sterke witte loper met Be6.', a: ['c8e6', 'e6c4'] },
          { t: 'Breng je paard via e7 naar g6, richting de witte koning.', a: ['c6e7', 'e7g6'] },
        ],
      },
      {
        id: 'e-ital-d4', title: 'Italiaans met een snelle d4', n: 2,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 {Slaan, anders duwt wit door.} cxd4 Bb4+ {Schaak! Zo verlies je geen tijd met je aangevallen loper.} Nc3 Nxe4 {Pak de pion. Het paard op c3 zit vast voor de koning en kan niet terugslaan.} O-O Bxc3 {Ruil meteen, voordat wit gevaarlijk wordt.}`,
        plans: [
          { t: 'Speel daarna d5: je geeft je paard op e4 steun en valt de loper aan.', a: ['d7d5', 'd5c4'] },
          { t: 'Rokeer zo snel mogelijk. Je staat voor, dus alleen je koning is nog een zorg.', a: ['e8g8'] },
        ],
      },
      {
        id: 'e-ital-ng5', title: 'Italiaans: wit valt f7 aan met Ng5', n: 3,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 Ng5 {Paard en loper vallen samen f7 aan.} O-O {Rokeren dekt f7 met je toren. Ruilen op f7 kost wit een loper en paard voor een toren en pion.} d3 h6 {Jaag het paard weg.} Nf3 d6`,
        plans: [
          { t: 'Speel Bg4 en zet het paard op f3 vast.', a: ['c8g4', 'g4f3'] },
          { t: 'Speel a6 om je loper te bewaren.', a: ['a7a6', 'c5a7'] },
          { t: 'Nd4 maakt de druk op f3 nog groter.', a: ['c6d4', 'd4f3'] },
        ],
      },
      {
        id: 'e-spaans', title: 'Spaans: Nf3 en Bb5', n: 3,
        pgn: `e4 e5 Nf3 Nc6 Bb5 {De loper valt het paard aan dat e5 dekt.} a6 {Vraag wat de loper wil.} Ba4 Nf6 {Val e4 aan.} O-O Be7 {Een rustige plek, en je kunt zo rokeren.} Re1 b5 {Nu e4 gedekt is, dreigt wit echt e5 te pakken. Jaag dus eerst de loper weg.} Bb3 d6 {Dekt e5 definitief.} c3 O-O`,
        plans: [
          { t: 'Speel Na5 en val de loper op b3 aan. Daarna kan je c-pion naar c5.', a: ['c6a5', 'a5b3', 'c7c5'] },
          { t: 'Zet je loper op b7. Gaat het paard op c6 opzij, dan kijkt hij naar e4.', a: ['c8b7', 'b7e4'] },
          { t: 'Met Bg4 zet je het paard op f3 vast.', a: ['c8g4', 'g4f3'] },
        ],
      },
      {
        id: 'e-spaans-ruil', title: 'Spaans: wit ruilt op c6', n: 2,
        pgn: `e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 {Sla terug met de d-pion. Je loper en dame krijgen meteen ruimte.} Nxe5 {Dit lijkt een gratis pion.} Qd4 {Maar nu val je het paard en de pion op e4 tegelijk aan.} Nf3 Qxe4+ {Je hebt je pion terug, met schaak.}`,
        plans: [
          { t: 'Ruil de dames als wit dat wil. Je hebt twee lopers en die houden van een open bord.', a: ['c8g4', 'f8d6'] },
          { t: 'Speel Bg4 en rokeer lang. Al je stukken staan dan snel goed.', a: ['c8g4', 'e8c8'] },
        ],
      },
      {
        id: 'e-schots', title: 'Schots: Nf3 en d4', n: 4,
        pgn: `e4 e5 Nf3 Nc6 d4 {Wit opent het midden meteen.} exd4 {Slaan is het beste.} Nxd4 Nf6 {Val e4 aan.} Nc3 Bb4 {Zet het paard vast, dan is e4 opnieuw in gevaar.} Nxc6 bxc6 {Sla naar het midden toe. Je pionnen steunen straks d5.} Bd3 d5 {Val het witte midden aan. Je staat prima.}`,
        plans: [
          { t: 'Rokeer, en zet je toren op e8 tegenover e4.', a: ['e8g8', 'f8e8', 'e8e4'] },
          { t: 'Speel Bg4 als de dame op d1 staat. Dan moet wit iets lelijks doen.', a: ['c8g4', 'g4d1'] },
        ],
      },
      {
        id: 'e-schots-bc4', title: 'Schots gambiet: d4 en Bc4', n: 2,
        pgn: `e4 e5 Nf3 Nc6 d4 exd4 Bc4 {Wit laat de pion op d4 even staan en wil snel aanvallen.} Nf6 {Val e4 aan.} e5 d5 {De belangrijkste zet: je paard loopt niet weg, maar je valt de loper aan.} Bb5 Ne4 {Een sterk veld in het midden.} Nxd4 Bd7 {Haalt de penning weg en dekt je paard op c6.}`,
        plans: [
          { t: 'Zet je loper op c5. Samen met het paard op e4 val je f2 aan.', a: ['f8c5', 'e4f2'] },
          { t: 'Rokeer kort en val daarna de pion op e5 aan.', a: ['e8g8', 'c6e5'] },
        ],
      },
      {
        id: 'e-d4', title: 'Wit speelt d4 en slaat met de dame', n: 4,
        pgn: `e4 e5 d4 exd4 {Slaan. Zo lok je de dame naar het midden.} Qxd4 Nc6 {Val de dame aan. Ze moet weer weg en jij hebt een stuk in het spel.} Qe3 Nf6 {Nog een stuk, en je valt e4 aan.} Nc3 Bb4 {Zet het paard vast dat e4 dekt.} Bd2 O-O {Koning veilig, en je toren kan naar e8.} O-O-O Re8 {Nu staat je toren tegenover e4 en de dame daarachter.}`,
        plans: [
          { t: 'Ruil op c3 en pak daarna de pion op e4.', a: ['b4c3', 'f6e4'] },
          { t: 'd5 opent de lijnen tegenover de witte dame.', a: ['d7d5', 'd5e4'] },
        ],
      },
      {
        id: 'e-deens', title: 'Deens gambiet: d4 en c3', n: 2,
        pgn: `e4 e5 d4 exd4 c3 {Wit wil pionnen geven voor een snelle aanval.} d5 {Doe niet mee. Met deze zet open jij zelf het midden.} exd5 Qxd5 {De dame staat hier goed, want het veld c3 is bezet door een pion en niet door een paard.} cxd4 Nc6 {Val d4 aan.} Nf3 Bg4 {Zet het paard vast dat d4 dekt.} Be2 Bb4+ {Nog een stuk in het spel, met schaak.} Nc3 Bxf3 {Ruil het paard dat d4 dekt.} Bxf3 Qc4 {De dame staat hier veilig en wit kan niet rokeren.}`,
        plans: [
          { t: 'Pak d4 als het kan. De pion staat alleen.', a: ['c6d4'] },
          { t: 'Rokeer lang. Je toren staat dan meteen tegenover d4.', a: ['e8c8', 'd8d4'] },
          { t: 'Ruil dames als wit dat aanbiedt. De losse pion op d4 blijft dan zwak.', a: [] },
        ],
      },
      {
        id: 'e-weens', title: 'Weens gambiet: Nc3 en f4', n: 2,
        pgn: `e4 e5 Nc3 Nf6 {Ontwikkelen en e4 aanvallen.} f4 d5 {Sla niet op f4, want dan jaagt e5 je paard weg. Val zelf het midden aan.} fxe5 Nxe4 {Een sterk paard in het midden.} Nf3 Be7 {Rustig, en klaar om te rokeren.} d4 O-O`,
        plans: [
          { t: 'Val het midden aan met c5.', a: ['c7c5', 'c5d4'] },
          { t: 'Ruil de paarden op c3 en speel daarna c5.', a: ['e4c3', 'c7c5'] },
          { t: 'Speel f5 of f6 en open de lijn voor je toren.', a: ['f7f6', 'f6e5'] },
        ],
      },
      {
        id: 'e-kg', title: 'Koningsgambiet: f4', n: 2,
        pgn: `e4 e5 f4 exf4 {Pak de pion. Wit heeft zijn koning zwakker gemaakt.} Nf3 d5 {Geef de pion terug en krijg al je stukken in het spel.} exd5 Nf6 {Val d5 aan.} Bc4 Nxd5 {Je hebt de pion weer.} O-O Be7`,
        plans: [
          { t: 'Rokeer meteen. Je staat een pion voor.', a: ['e8g8'] },
          { t: 'Steun de pion op f4 met g5, maar pas als je koning veilig is.', a: ['e8g8', 'g7g5'] },
          { t: 'Be6 dekt je paard en kijkt naar de loper op c4.', a: ['c8e6', 'd5c3'] },
        ],
      },
      {
        id: 'e-d3', title: 'Wit speelt rustig d3', n: 3,
        pgn: `e4 e5 d3 {Wit speelt voorzichtig. Dan mag jij het midden pakken.} Nf6 Nf3 Nc6 Be2 d5 {Jij pakt de ruimte die wit laat liggen.} exd5 Nxd5 O-O Be7`,
        plans: [
          { t: 'Rokeer, en speel daarna f5. Je pionnen op e5 en f5 nemen het hele midden.', a: ['e8g8', 'f7f5'] },
          { t: 'Be6 ondersteunt het paard op d5.', a: ['c8e6'] },
          { t: 'Zet een toren op e8, achter je pion op e5.', a: ['e8g8', 'f8e8'] },
        ],
      },
      {
        id: 'e-nf3-d3', title: 'Wit speelt Nf3 en rustig d3', n: 3,
        pgn: `e4 e5 Nf3 Nc6 d3 Nf6 Be2 d5 {Wit doet niets in het midden. Pak die ruimte zelf.} exd5 Nxd5 O-O Be7`,
        plans: [
          { t: 'Rokeer, en speel daarna f5. Je pionnen op e5 en f5 nemen het hele midden.', a: ['e8g8', 'f7f5'] },
          { t: 'Be6 ondersteunt het paard op d5.', a: ['c8e6'] },
        ],
      },
      {
        id: 'e-vier', title: 'Vierpaardenspel met Bb5', n: 2,
        pgn: `e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 {Doe hetzelfde terug. De stelling is gelijk.} O-O O-O d3 d6`,
        plans: [
          { t: 'Bg4 zet het paard op f3 vast.', a: ['c8g4', 'g4f3'] },
          { t: 'Ne7 en Ng6: je paard gaat richting de witte koning.', a: ['c6e7', 'e7g6'] },
          { t: 'Ruil op c3 als wit Bg5 speelt. Dan kan Nd5 niet meer.', a: ['b4c3'] },
        ],
      },
    ],
  },
  {
    id: 'd5', color: 'b', title: 'Zwart tegen d4 en de rest: d5', en: "Queen's Gambit Declined", key: 'd4 d5', vs: 'd4', sub: 'Met zwart tegen d4, Nf3, c4 en e3: d5', icon: '♟', level: 1, style: 'Stevig', traps: ['t-olifant'],
    good: ['Eén opzet tegen bijna alles behalve e4.', 'Stevig midden en weinig risico.'],
    mind: 'Je loper op c8 staat soms wat stil. Zoek een moment om hem buiten te zetten.',
    intro: 'Tegen alles wat geen e4 is: pion naar d5, paard naar f6, pion naar e6, loper naar e7 of d6 en rokeren. Stevig en makkelijk te onthouden.',
    basics: {
      d5: 'Pak je deel van het midden.', Nf6: 'Een paard in het spel dat het veld e4 in de gaten houdt.', e6: 'Dekt d5 en maakt de weg vrij voor je loper op f8.',
      Be7: 'Klaar om te rokeren.', Bd6: 'Je loper staat actief en je kunt rokeren.', 'O-O': 'Koning in veiligheid, toren in het spel.',
    },
    lines: [
      {
        id: 'd-qgd', title: 'Damegambiet: c4', n: 4,
        pgn: `d4 d5 {Pak je deel van het midden.} c4 {Wit valt je pion op d5 aan.} e6 {Dek d5 met een pion. Slaat wit, dan sla jij terug en staat er weer een pion.} Nc3 Nf6 {Dekt d5 nog een keer.} Bg5 {Zet je paard vast voor je dame.} Nbd7 {Dekt het paard op f6. Er zit ook een valletje in: zie Olifantval.} e3 Be7 {Haalt de penning weg.} Nf3 O-O Bd3 dxc4 {Nu pas slaan: de loper heeft net een zet gedaan en moet nog een keer.} Bxc4 c5 {Val het midden aan. Zo krijg je ruimte.}`,
        plans: [
          { t: 'Speel a6 en b5, en zet daarna je loper op b7.', a: ['a7a6', 'b7b5', 'c8b7'] },
          { t: 'Ruil op d4. Wit houdt dan een losse pion over die je kunt aanvallen.', a: ['c5d4', 'd7b6'] },
        ],
      },
      {
        id: 'd-qgd-g3', title: 'Damegambiet met g3', n: 1,
        pgn: `d4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4 {Pak de pion. Wit moet tijd verliezen om hem terug te halen.}`,
        plans: [
          { t: 'Speel a6 en b5 om de pion te houden of ruimte te winnen.', a: ['a7a6', 'b7b5'] },
          { t: 'Zet je loper via d7 op c6, tegenover de loper op g2.', a: ['c8d7', 'd7c6'] },
        ],
      },
      {
        id: 'd-london', title: 'Wit speelt de London', n: 3,
        pgn: `d4 d5 Bf4 {Jouw eigen opening! Je weet wat wit wil.} Nf6 e3 c5 {Val het midden aan voordat wit alles klaar heeft.} c3 Nc6 {Druk op d4.} Nf3 Qb6 {Val b2 aan. De loper dekt die pion niet meer.} Qb3 c4 {Jaag de dame weg en win ruimte.} Qc2 Bf5 {Ontwikkelen met een aanval op de dame. Slaan kan niet: dan pak jij op b2 en daarna de toren.} Qc1 e6`,
        plans: [
          { t: 'Ruim op aan de damekant: b5 en b4.', a: ['b6a5', 'b7b5', 'b5b4'] },
          { t: 'Speel Be7 en rokeer.', a: ['f8e7', 'e8g8'] },
          { t: 'Nh5 valt de sterke loper op f4 aan.', a: ['f6h5', 'h5f4'] },
        ],
      },
      {
        id: 'd-colle', title: 'Wit speelt d4, Nf3 en e3', n: 3,
        pgn: `d4 d5 Nf3 Nf6 e3 {Wit sluit zijn eigen loper op c1 op.} Bf5 {Zet je loper buiten voordat je e6 speelt.} Bd3 e6 {Dekt je loper en d5.} O-O Bd6 Bxf5 exf5 {Sla terug met de pion. Je paard krijgt nu e4 als vast veld.}`,
        plans: [
          { t: 'Rokeer en zet je paard op e4.', a: ['e8g8', 'f6e4'] },
          { t: 'Breng je andere paard via d7 naar f6.', a: ['b8d7', 'd7f6'] },
          { t: 'Staat je paard op e4? Dan kan je dame naar h4, richting de witte koning.', a: ['f6e4', 'd8h4'] },
        ],
      },
      {
        id: 'd-e3', title: 'Wit begint met e3', n: 3,
        pgn: `e3 {Voorzichtig. Jij mag het midden pakken.} d5 d4 Nf6 Nf3 Bf5 Bd3 e6`,
        plans: [
          { t: 'Speel Bd6 en rokeer.', a: ['f8d6', 'e8g8'] },
          { t: 'Val het midden aan met c5.', a: ['c7c5', 'c5d4'] },
        ],
      },
      {
        id: 'd-nf3', title: 'Wit begint met Nf3 en g3', n: 3,
        pgn: `Nf3 d5 g3 Nf6 Bg2 e6 {Stevig. Je loper op f8 kan nu naar buiten.} O-O Be7 {Klaar om te rokeren.} d3 O-O Nbd2 c5 {Neem ruimte. Jij hebt nu het midden.}`,
        plans: [
          { t: 'Zet je paard op c6 en houd e4 en e5 in de gaten.', a: ['b8c6', 'c6e5'] },
          { t: 'Speel b5 en val aan op de damekant. Daar heb jij de ruimte.', a: ['b7b5', 'c5c4'] },
        ],
      },
      {
        id: 'd-c4', title: 'Wit begint met c4', n: 1,
        pgn: `c4 e6 {Je maakt d5 klaar, zodat je met een pion kunt terugslaan.} Nc3 d5 d4 Nf6`,
        plans: [
          { t: 'Je zit nu in het damegambiet. Zet je paard op d7, je loper op e7 en rokeer.', a: ['b8d7', 'f8e7', 'e8g8'] },
          { t: 'Val later het midden aan met c5.', a: ['c7c5', 'c5d4'] },
        ],
      },
      {
        id: 'd-e4', title: 'Wit geeft een pion met e4', n: 2,
        pgn: `d4 d5 e4 {Het Blackmar-Diemer-gambiet: wit wil snel aanvallen.} dxe4 {Pak de pion.} Nc3 Nf6 f3 exf3 {Pak er nog een mee.} Nxf3 e6 {Stevig staan is nu belangrijker dan nog meer pakken.} Bd3 Be7 O-O O-O`,
        plans: [
          { t: 'Speel c5 en ruil stukken. Je staat een pion voor.', a: ['c7c5', 'c5d4'] },
          { t: 'Let op h7. Zet je toren op e8 en je paard via d7 naar f8, dan is dat veld veilig.', a: ['f8e8', 'b8d7', 'd7f8'] },
        ],
      },
      {
        id: 'd-jobava', title: 'Wit speelt Nc3 en Bf4', n: 2,
        pgn: `d4 d5 Nc3 Nf6 Bf4 {Wit wil Nb5 spelen, tegen c7.} e6 Nb5 {Dreigt op c7 je koning en toren aan te vallen.} Na6 {Dekt c7. Het paard staat aan de rand, maar dat is even niet erg.} e3 Be7 Nf3 O-O`,
        plans: [
          { t: 'Jaag het paard weg met c6. Daarna komt je eigen paard via c7 weer in het spel.', a: ['c7c6', 'a6c7'] },
          { t: 'Val het midden aan met c5.', a: ['c7c5', 'c5d4'] },
        ],
      },
    ],
  },
];
export const COURSES = [...VAST, ...WIT, ...ZWART];

// Bekende valletjes: de zetten in `lead` staan er al, daarna ben jij. ask = de opdracht, win = wat je ermee bereikt.
export const TRAPS = [
  {
    id: 't-herder-qh5', title: 'Herdersmat met Qh5', color: 'b', lead: 'e4 e5 Bc4 Bc5 Qh5',
    ask: 'Wit dreigt mat op f7 en valt ook e5 aan. Welke zet dekt allebei?', no: { g6: 'Dan slaat wit met schaak op e5, en daarna je toren op h8.', Nf6: 'Dan is het mat: Qxf7.', Nc6: 'Dan is het mat: Qxf7.' },
    pgn: 'Qe7 {De dame dekt f7 en e5 tegelijk. Let op: g6 verliest een toren, want wit slaat dan met schaak op e5.} Nf3 Nc6 {Nu is e5 ook met een paard gedekt. Straks jaag je de dame weg met Nf6.}', win: 'Geen mat en niets verloren. De witte dame moet straks weer weg.',
  },
  {
    id: 't-herder-qf3', title: 'Herdersmat met Qf3', color: 'b', lead: 'e4 e5 Bc4 Bc5 Qf3',
    ask: 'Wit dreigt mat op f7. Houd het tegen met een zet die ook een stuk ontwikkelt.',
    pgn: 'Nf6 {Je paard staat tussen de dame en f7. Je hebt meteen een stuk meer in het spel.} Ne2 O-O {Je toren dekt nu f7 en je koning is veilig.}', win: 'Je hebt meer stukken in het spel, en de dame staat in de weg voor het paard van wit.',
  },
  {
    id: 't-herder-g6', title: 'Herdersmat na Nc6', color: 'b', lead: 'e4 e5 Bc4 Nc6 Qh5',
    ask: 'Het paard dekt e5 al. Hoe jaag je de dame weg en houd je het mat tegen?', no: { Nf6: 'Dan is het mat: Qxf7.' },
    pgn: 'g6 {Hier mag g6 wel, want je paard op c6 dekt e5.} Qf3 {Weer mat dreigen.} Nf6 {Ertussen. Wit heeft drie zetten met de dame gedaan en niets bereikt.}', win: 'Jij hebt twee paarden in het spel, wit een dame die moet vluchten.',
  },
  {
    id: 't-g4', title: 'Wit valt te wild aan', color: 'b', lead: 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 g4',
    ask: 'Wit wil je paard wegjagen met g5. Jij was eerder: val twee dingen tegelijk aan.',
    pgn: 'Nd4 {Je paard valt de dame aan, en ook c2. Daar zou het de koning en de toren pakken.} Qd3 d5 {Open het midden. De witte dame en loper staan allebei in de weg.}', win: 'Je hebt de leiding en wit moet steeds met dezelfde stukken lopen.',
  },
  {
    id: 't-f7-ng5', title: 'Aanval op f7 met Ng5', color: 'b', lead: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5',
    ask: 'Paard en loper vallen samen f7 aan. Hoe sluit je de loper af?',
    pgn: 'd5 {De pion staat tussen de loper en f7.} exd5 Na5 {Val de loper aan. Sla niet op d5 met je paard: dan offert wit op f7 en wordt je koning opgejaagd.} Bb5+ c6 {Weer een aanval op de loper.} dxc6 bxc6', win: 'Je staat een pion achter, maar wit moet blijven lopen en jij krijgt snel alle stukken in het spel.',
    no: { h6: 'Dan slaat het paard op f7 en valt je dame en toren tegelijk aan.' },
  },
  {
    id: 't-jerome', title: 'Wit offert op f7', color: 'b', lead: 'e4 e5 Nf3 Nc6 Bc4 Bc5 Bxf7+',
    ask: 'Wit geeft een loper voor een aanval. Durf je te pakken?',
    pgn: 'Kxf7 {Gewoon pakken.} Nxe5+ Nxe5 {Nog een stuk.} Qh5+ {Schaak, en de dame valt ook je paard aan.} Ng6 {Dekt het schaak. Wit pakt zo je loper, maar jij blijft een stuk voor.} Qxc5 d6 {De dame moet weer weg.}', win: 'Je staat een stuk voor. Je koning loopt rustig terug via f8 of g8.',
  },
  {
    id: 't-vork-d5', title: 'De vorktruc met Nxe4', color: 'b', lead: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4',
    ask: 'Je kunt een pion winnen, ook al is die gedekt. Zie je hoe je je paard terugkrijgt?',
    pgn: 'Nxe4 Nxe4 d5 {De vork: pion valt paard en loper tegelijk aan.} Bd3 dxe4 Bxe4 Bd6', win: 'Even veel stukken, en jij hebt een pion in het midden.',
  },
  {
    id: 't-spaans', title: 'De gratis pion op e5', color: 'b', lead: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5',
    ask: 'Wit pakte een pion. Haal hem terug met een dubbele aanval.',
    pgn: 'Qd4 {Valt het paard op e5 en de pion op e4 tegelijk aan.} Nf3 Qxe4+', win: 'Je hebt je pion terug, en twee lopers op een open bord.',
  },
  {
    id: 't-olifant', title: 'De olifantval', color: 'b', lead: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5',
    ask: 'Wit denkt dat je paard vastzit voor je dame. Is dat zo?',
    pgn: 'Nxd5 {Sla toch! Wit mag je dame hebben.} Bxd8 Bb4+ {Schaak. Wit kan alleen zijn dame ertussen zetten.} Qd2 Bxd2+ Kxd2 Kxd8', win: 'Je hebt een heel stuk gewonnen.',
  },
  {
    id: 't-englund', title: 'De val in het Englund-gambiet', color: 'w', lead: 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2',
    ask: 'De dame valt je toren op a1 aan. Eén logische zet verliest. Welke is goed?', no: { Bc3: 'Hier zit de val: Bb4 zet je loper vast, en daarna volgt mat of je verliest een toren.' },
    pgn: 'Nc3 {Dekt alles. Bc3 lijkt logisch, maar dan komt Bb4 en verlies je.} Bb4 Rb1 {Jaag de dame weg.} Qa3 Nd5 {Valt de loper aan en dreigt een vork op c7.}', win: 'Je staat een pion voor en alle zwarte stukken staan slecht.',
  },
  {
    id: 't-nh5', title: 'Zwart jaagt op je loper', color: 'w', lead: 'd4 d5 Bf4 Nf6 e3 Nh5',
    ask: 'Zwart valt je loper op f4 aan. Kijk eens goed waar dat paard staat.',
    pgn: 'Qxh5 {Gratis paard. Door e3 kan je dame naar h5.}', win: 'Een heel paard gewonnen.',
  },
  {
    id: 't-nfd2', title: 'De loper lijkt gevangen', color: 'w', lead: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 Nh5 Bg5 h6 Bh4 g5',
    ask: 'Je loper kan nergens meer veilig heen. Of toch iets beters?',
    pgn: 'Nfd2 {Je paard stapt opzij en je dame kijkt ineens naar h5. Zwart kan niet allebei houden.} gxh4 Qxh5', win: 'Je hebt je stuk terug, en de zwarte pionnen bij de koning zijn stuk.',
  },
  {
    id: 't-b2', title: 'De giftige pion op b2', color: 'w', lead: 'd4 d5 Bf4 c5 e3 Qb6 Nc3 Qxb2',
    ask: 'Zwart heeft een pion gepakt met zijn dame. Wat staat er nu zwak?',
    pgn: 'Nxd5 {Dreigt een vork op c7: koning en toren.} e5 Rb1 {Jaag eerst de dame weg.} Qxa2 Nc7+ {Schaak, en de toren op a8 valt.}', win: 'Je wint een toren, en de zwarte koning staat open.',
  },
  {
    id: 't-d6e5', title: 'Zwart speelt te snel e5', color: 'w', lead: 'd4 d6 Bf4 e5',
    ask: 'Zwart valt je loper en je pion aan. Kun je hier een pion winnen?',
    pgn: 'dxe5 dxe5 Qxd8+ {Eerst de dames ruilen. De koning moet terugslaan en mag niet meer rokeren.} Kxd8 Bxe5', win: 'Een pion voor, en de zwarte koning staat in het midden.',
  },
  {
    id: 't-legal', title: 'De mat van Légal', color: 'w', lead: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6',
    ask: 'Je paard op f3 staat vast voor je dame. Zet het toch weg, en geef mat.',
    pgn: 'Nxe5 {Je geeft je dame weg! Slaat zwart op e5, dan sla jij op g4 en ben je een pion voor.} Bxd1 Bxf7+ Ke7 Nd5#', win: 'Mat met twee paarden en een loper.',
  },
  {
    id: 't-f6', title: 'De slechte zet f6', color: 'w', lead: 'e4 e5 Nf3 f6',
    ask: 'Zwart dekt e5 met de f-pion. Dat is de slechtste manier. Straf het af.',
    pgn: 'Nxe5 {Offer het paard. Slaat zwart, dan komt je dame met schaak.} fxe5 Qh5+ g6 {Zwart zet een pion ertussen.} Qxe5+ {Schaak, en de toren op h8 valt.}', win: 'Je wint een toren.',
  },
  {
    id: 't-petrov', title: 'Zwart doet je te lang na', color: 'w', lead: 'e4 e5 Nf3 Nf6 Nxe5 Nxe4',
    ask: 'Zwart kopieert je zetten. Val zijn paard aan op de e-lijn.',
    pgn: 'Qe2 {Het paard wordt aangevallen, en erachter staat de koning.} Nf6 Nc6+ {Aftrekschaak: je dame geeft schaak en je paard valt de dame aan.}', win: 'Je wint de dame.',
  },
  {
    id: 't-shilling', title: 'Hap niet in de pion op e5', color: 'w', lead: 'e4 e5 Nf3 Nc6 Bc4 Nd4',
    ask: 'Zwart laat de pion op e5 zomaar staan. Verdacht! Wat is een veilige, goede zet?', no: { Nxe5: 'Dat is precies wat zwart wil. Na Qg5 valt hij je paard en g2 tegelijk aan.' },
    pgn: 'Nxd4 {Ruil het paard. Niet slaan op e5, want na Qg5 verlies je veel.} exd4 O-O {Koning veilig. Jij hebt meer stukken in het spel.}', win: 'Geen gevaar meer, en je staat iets beter.',
  },
];
