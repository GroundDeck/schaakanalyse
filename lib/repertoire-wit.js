// Bekende openingen met wit, voor de openingstrainer. Opzet van de gegevens: zie lib/repertoire.js.
export const WIT = [
  {
    id: 'ital', color: 'w', title: 'Italiaans', en: 'Italian Game', key: 'e4 e5 Nf3 Nc6 Bc4', traps: ['t-legal', 't-shilling', 't-petrov', 't-f6'], sub: 'Met wit: e4, Nf3 en Bc4', icon: '♗', level: 1, style: 'Aanvallend',
    intro: 'Je zet snel je stukken neer en richt je loper op f7, het zwakste punt van zwart.',
    good: ['Logische zetten, makkelijk te onthouden.', 'Veel zwartspelers op jouw niveau gaan al vroeg de fout in op f7.'],
    mind: 'Val niet te vroeg aan met alleen je dame. Eerst al je stukken, dan de aanval.',
    basics: { e4: 'Pakt het midden en maakt de weg vrij voor je loper en je dame.', Nf3: 'Valt de pion op e5 aan en brengt je paard in het spel.', Bc4: 'De loper kijkt naar f7. Alleen de koning dekt dat veld.', 'O-O': 'Je koning is veilig en je toren doet mee.', d3: 'Dekt e4 en geeft je andere loper ruimte.', c3: 'Bereidt d4 voor en geeft je loper een veld om naartoe terug te gaan.', Nc3: 'Nog een stuk erbij, en e4 is gedekt.', d4: 'Pak het midden zodra het kan.', exd5: 'Pak de pion.', dxc6: 'Pak ook deze pion.', Ng5: 'Loper en paard vallen nu samen f7 aan.', Nxf7: 'Offer je paard. De koning moet naar buiten.', 'Qf3+': 'Schaak, en je valt het paard op d5 nog een keer aan.', Nxd4: 'Sla terug. Je paard staat sterk in het midden.' },
    plans: [
      { t: 'Zet je toren op e1 en je paard via d2 en f1 op g3. Dan staat alles klaar bij de koning.', a: ['f1e1', 'b1d2', 'd2f1'] },
      { t: 'Speel d4 als je stukken klaarstaan. Dan gaat het midden open op jouw moment.', a: ['d3d4'] },
    ],
    lines: [
      {
        id: 'i-rustig', title: 'Zwart zet zijn loper op c5', n: 5,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Bc5 {Zwart doet hetzelfde en kijkt naar f2.} c3 {Bereidt d4 voor. Ook kan je loper straks terug naar c2.} Nf6 {Zwart valt je pion op e4 aan.} d3 {Dekt e4. Rustig opbouwen, je aanval komt later.} d6 O-O O-O Re1 {De toren dekt e4 en helpt straks bij d4.} a6 Bb3 {De loper gaat uit de weg voordat zwart hem met b5 of Na5 lastigvalt.}`,
        plans: [
          { t: 'Breng je paard via d2 en f1 naar g3. Daar kijkt het naar f5, vlak bij de koning.', a: ['b1d2', 'd2f1', 'f1g3'] },
          { t: 'Speel daarna d4 en open het midden.', a: ['d3d4'] },
          { t: 'Met h3 houd je Bg4 tegen, zodat je paard op f3 vrij blijft.', a: ['h2h3'] },
        ],
      },
      {
        id: 'i-d4', title: 'Zwart opent het midden met d5', n: 3,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 O-O O-O d5 {Zwart gooit het midden open.} exd5 {Pak de pion.} Nxd5 Re1 {Nu valt je toren samen met je paard de pion op e5 aan.} Bg4 Nbd2 {Dekt je paard op f3 nog een keer.}`,
        plans: [
          { t: 'Met h3 vraag je de loper wat hij wil. Gaat hij naar h5, dan kun je hem met g4 verder jagen.', a: ['h2h3', 'h3g4'] },
          { t: 'De pion op e5 is het doelwit. Je paard gaat naar e4 of c4 om te helpen.', a: ['d2e4', 'f3e5'] },
        ],
      },
      {
        id: 'i-ng5', title: 'Aanval op f7 met Ng5', n: 5,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Nf6 {Zwart kijkt niet naar f7.} Ng5 {Loper en paard vallen nu samen f7 aan.} d5 {De enige goede verdediging: de loper wordt afgesloten.} exd5 Na5 {Zwart jaagt op je loper en geeft een pion.} Bb5+ {Weg uit de aanval, met schaak.} c6 dxc6 bxc6 Bd3 {De loper gaat terug en houdt e4 in de gaten. Je staat een pion voor.} Nd5 Nf3 {Je paard stond aangevallen door de dame. Terug, en meteen kijkt het naar e5.}`,
        plans: [
          { t: 'Je hebt een pion meer. Rokeer en zet rustig je stukken neer.', a: ['e1g1'] },
          { t: 'De pion op e5 staat alleen. Val hem aan met je toren op e1.', a: ['e1g1', 'f3e5'] },
        ],
      },
      {
        id: 'i-lever', title: 'De gebraden lever: offer op f7', n: 5,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 {De fout die bijna iedereen maakt.} Nxf7 {Offer je paard. De koning moet naar buiten.} Kxf7 Qf3+ {Schaak, en je valt het paard op d5 nog een keer aan.} Ke6 {Alleen zo houdt zwart het paard gedekt. De koning staat nu midden op het bord.} Nc3 {Nog een aanvaller op d5. Het paard staat vast voor de koning.} Nce7 d4 {Open het midden, want daar staat de zwarte koning.} c6 dxe5 {Weer een pion, en de koning staat nog kaler.}`,
        plans: [
          { t: 'Breng je loper naar g5 en rokeer lang. Dan kijkt je toren mee naar het paard op d5.', a: ['c1g5', 'e1c1'] },
          { t: 'Met Ne4 springt je paard naar d6 of c5, vlak naast de koning.', a: ['c3e4', 'e4d6'] },
        ],
      },
      {
        id: 'i-lever-nb4', title: 'De gebraden lever: zwart dekt met Nb4', n: 3,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4 {De beste verdediging: dekt d5 en valt c2 aan.} O-O {Breng je toren in het spel. Pakt zwart op c2, dan is zijn paard te ver weg om de koning te helpen.} c6 d4 {Alle lijnen naar de koning gaan open.}`,
        plans: [
          { t: 'Je toren gaat naar e1 en kijkt dan recht naar de koning.', a: ['f1e1'] },
          { t: 'Je loper komt naar g5 of f4, met steeds een nieuwe dreiging.', a: ['c1g5', 'c1f4'] },
        ],
      },
      {
        id: 'i-be7', title: 'Zwart speelt voorzichtig Be7', n: 2,
        pgn: `e4 e5 Nf3 Nc6 Bc4 Be7 {Veilig, maar een beetje krap.} d4 {Pak meteen ruimte in het midden.} exd4 Nxd4 {Je paard staat sterk in het midden.} Nf6 Nc3 O-O O-O d6 h3 {Houdt Bg4 en Ng4 tegen.}`,
        plans: [
          { t: 'Jij hebt meer ruimte. Zet je toren op e1 en je loper op f4.', a: ['f1e1', 'c1f4'] },
          { t: 'Ruilt zwart op d4, dan sla je terug met de dame. Zij staat daar sterk.', a: ['d1d4'] },
        ],
      },
      {
        id: 'i-h6', title: 'Zwart speelt h6', n: 4,
        pgn: `e4 e5 Nf3 Nc6 Bc4 h6 {Bang voor Ng5, maar dit kost een zet.} d4 {Zwart verloor tijd, dus open het midden.} exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 {Ruil, zodat zwart een kapotte pionnenrij krijgt.} bxc6 O-O {Laat de pion op e4 maar staan. Pakt zwart hem, dan staat zijn koning nog in het midden.} O-O e5 {Jaag het paard op f6 weg.}`,
        plans: [
          { t: 'Zet je dame op f3 of d3 en kijk naar de koning.', a: ['d1f3', 'd1d3'] },
          { t: 'Je loper op c1 wil naar f4. Dan staan al je stukken goed.', a: ['c1f4'] },
        ],
      },
      {
        id: 'i-d6', title: 'Zwart dekt met d6 (Philidor)', n: 5,
        pgn: `e4 e5 Nf3 d6 {Dekt e5, maar sluit de loper op f8 op.} d4 {Val e5 nog een keer aan.} exd4 Nxd4 Nf6 Nc3 Be7 Bf4 {De loper komt naar buiten voordat je dame naar d2 gaat.} O-O Qd2 {Maakt de weg vrij voor lang rokeren.}`,
        plans: [
          { t: 'Rokeer lang en loop met je h-pion en g-pion naar voren.', a: ['e1c1', 'h2h4', 'g2g4'] },
          { t: 'Je hebt meer ruimte. Ruil geen stukken als dat niet hoeft.', a: ['f1e2'] },
        ],
      },
      {
        id: 'i-petrov', title: 'Zwart valt terug aan met Nf6 (Russisch)', n: 4,
        pgn: `e4 e5 Nf3 Nf6 {Zwart dekt niet, maar valt jouw pion aan.} Nxe5 {Pak de pion.} d6 {Zwart jaagt je paard eerst weg. Dat is de goede volgorde.} Nf3 Nxe4 d4 {Pak ruimte in het midden.} d5 Bd3 {Valt het paard op e4 aan.} Nc6 O-O Be7 c4 {Haal de steun onder het paard weg.}`,
        plans: [
          { t: 'Zet je toren op e1 en val het paard op e4 nog een keer aan.', a: ['f1e1', 'e1e4'] },
          { t: 'Met Nc3 vraag je zwart om te ruilen. Daarna sla je terug met de b-pion.', a: ['b1c3', 'c3e4'] },
        ],
      },
    ],
  },
  {
    id: 'spaans', color: 'w', title: 'Spaans', en: 'Ruy Lopez', key: 'e4 e5 Nf3 Nc6 Bb5', traps: ['t-petrov', 't-f6'], sub: 'Met wit: e4, Nf3 en Bb5', icon: '♗', level: 3, style: 'Rustig',
    intro: 'Je drukt op het paard dat de pion op e5 dekt. Daarna bouw je langzaam een sterk midden op.',
    good: ['De klassieke opening van de wereldtop. Je leert er veel van.', 'Je houdt lang druk, zonder risico.'],
    mind: 'Je wint hier zelden snel. De druk zie je pas na een zet of vijftien.',
    basics: { e4: 'Pakt het midden en opent lijnen voor je loper en dame.', Nf3: 'Valt e5 aan en ontwikkelt je paard.', Bb5: 'Drukt op het paard dat e5 dekt.', 'O-O': 'Eerst de koning veilig. De pion op e4 kan wel even wachten.', Re1: 'Dekt e4 met je toren.', c3: 'Maakt d4 klaar en geeft je loper een vluchtveld.', d4: 'Het midden is van jou.', Nc3: 'Ontwikkelt je paard en dekt e4.', Nxd4: 'Sla terug. Je paard staat sterk in het midden.', Rxe5: 'Sla terug met je toren.' },
    plans: [
      { t: 'Speel d4 zodra je stukken klaarstaan.', a: ['d2d4'] },
      { t: 'Is de d-pion weg, dan gaat je paard via d2 en f1 naar g3. Dat heet de Spaanse route.', a: ['b1d2', 'd2f1', 'f1g3'] },
    ],
    lines: [
      {
        id: 's-dicht', title: 'De hoofdlijn met a6', n: 5,
        pgn: `e4 e5 Nf3 Nc6 Bb5 a6 {Zwart vraagt meteen wat de loper wil.} Ba4 {Houd de druk. Slaan op c6 en dan op e5 levert niets op door Qd4.} Nf6 O-O Be7 Re1 {Nu is e4 gedekt en dreig je wel echt op c6 en e5.} b5 Bb3 {De loper staat hier ook mooi: hij kijkt naar f7.} d6 c3 {Bereidt d4 voor. Na Na5 kan je loper naar c2.} O-O h3 {Houdt Bg4 tegen voordat je d4 speelt.}`,
      },
      {
        id: 's-berlijn', title: 'Zwart speelt Nf6 (Berlijns)', n: 3,
        pgn: `e4 e5 Nf3 Nc6 Bb5 Nf6 {Zwart valt e4 aan.} O-O Nxe4 {Zwart pakt de pion. Je krijgt hem terug.} Re1 {Valt het paard aan.} Nd6 Nxe5 {Je hebt je pion terug. Zwart kan je loper pakken, maar let op de e-lijn.} Be7 Bf1 {De loper is veilig en staat straks goed op g2 of d3.} Nxe5 Rxe5 O-O d4 {Je pakt het midden en je loper op c1 is vrij.}`,
        plans: [
          { t: 'Zet je loper op f4 en je paard op c3. Je staat iets vrijer.', a: ['c1f4', 'b1c3'] },
          { t: 'De e-lijn is van jou. Ga eventueel terug met je toren als hij wordt aangevallen.', a: ['e5e1'] },
        ],
      },
      {
        id: 's-d6', title: 'Zwart dekt met d6', n: 4,
        pgn: `e4 e5 Nf3 Nc6 Bb5 d6 {Het paard staat nu vast voor de koning.} d4 {Val e5 aan. Het paard mag niet meer helpen.} Bd7 {Haalt de penning weg.} Nc3 Nf6 O-O Be7 Re1 {Nu dreig je echt: ruilen op c6 en dan op e5 pakken.} exd4 Nxd4 O-O Bf1 {Een veilig plekje. Zo houd je veel stukken op het bord, en zwart staat krap.}`,
        plans: [
          { t: 'Jij hebt meer ruimte. Zet je loper op f4 of g5.', a: ['c1f4', 'c1g5'] },
          { t: 'Je paard op d4 kan naar f5, vlak bij de koning.', a: ['d4f5'] },
        ],
      },
      {
        id: 's-bc5', title: 'Zwart speelt Bc5', n: 3,
        pgn: `e4 e5 Nf3 Nc6 Bb5 Bc5 c3 {Je wilt d4 spelen en wint dan tijd op de loper.} Nf6 d4 {Doe het meteen.} exd4 e5 {Jaag het paard weg in plaats van terug te slaan.} Ne4 O-O {Rokeren kan rustig. Je krijgt de pion op d4 terug.} d5 exd6 {Sla in het voorbijgaan. Zo gaat de e-lijn open.} O-O dxc7 {Pak nog een pion.}`,
        plans: [
          { t: 'Pak d4 terug en zet je toren op e1.', a: ['c3d4', 'f1e1'] },
          { t: 'Je hebt een pion meer, dus ruilen is goed voor jou.', a: ['b5c6'] },
        ],
      },
      {
        id: 's-nd4', title: 'Zwart springt naar d4', n: 2,
        pgn: `e4 e5 Nf3 Nc6 Bb5 Nd4 {Zwart valt je loper en je paard aan.} Nxd4 exd4 O-O c6 Ba4 {Weg uit de aanval. De loper blijft op de diagonaal.} Nf6 Re1 {Dekt e4 en kijkt naar de koning.} d6 c3 {De pion op d4 staat ver naar voren. Val hem aan.}`,
        plans: [
          { t: 'Sla op d4 en je hebt een pion meer.', a: ['c3d4'] },
          { t: 'Speel d3 en ontwikkel rustig verder.', a: ['d2d3', 'c1g5'] },
        ],
      },
    ],
  },
  {
    id: 'schots', color: 'w', title: 'Schots', en: 'Scotch Game', key: 'e4 e5 Nf3 Nc6 d4', traps: ['t-petrov', 't-f6'], sub: 'Met wit: e4, Nf3 en d4', icon: '♙', level: 1, style: 'Aanvallend',
    intro: 'Je opent het midden al op zet 3. Alle stukken krijgen meteen ruimte.',
    good: ['Weinig theorie en meteen open spel.', 'Je paard op d4 staat sterk in het midden.'],
    mind: 'Je paard op d4 wordt vaak aangevallen. Kijk elke keer of het nog gedekt is.',
    basics: { e4: 'Pakt het midden.', Nf3: 'Valt e5 aan.', d4: 'Open het midden, nu jij als eerste klaarstaat.', Nxd4: 'Je paard staat midden op het bord.', Nc3: 'Dekt e4 en ontwikkelt je paard.', 'O-O': 'Koning veilig, toren in het spel.', exd5: 'Pak de pion.', bxc3: 'Sla terug. De b-lijn gaat open voor je toren.', Be3: 'Je laatste loper doet mee.' },
    plans: [
      { t: 'Zet je torens op d1 en e1. Het midden is open.', a: ['f1e1', 'a1d1'] },
      { t: 'Richt je lopers op de koningskant.', a: ['c1g5'] },
    ],
    lines: [
      {
        id: 'sc-nf6', title: 'Zwart speelt Nf6', n: 5,
        pgn: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 {Zwart zet je paard vast en valt daardoor e4 aan.} Nxc6 {Ruil eerst, dan kan je loper e4 dekken.} bxc6 Bd3 {Dekt e4 en kijkt naar h7.} d5 exd5 cxd5 O-O O-O Bg5 {Zet het paard op f6 vast voor de dame.}`,
        plans: [
          { t: 'Je dame gaat naar f3. Dan staat er veel druk op het paard op f6.', a: ['d1f3', 'f3f6'] },
          { t: 'Val de pion op d5 aan. Hij mist een buurman die hem dekt vanaf de b-kant.', a: ['c3d5'] },
        ],
      },
      {
        id: 'sc-bc5', title: 'Zwart speelt Bc5', n: 5,
        pgn: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 {Valt je paard aan.} Be3 {Dekt het paard. Slaat zwart, dan staat je loper op d4 geweldig.} Qf6 {Nog een aanvaller op d4, en de dame kijkt naar f2.} c3 {Dekt d4 nog een keer.} Nge7 Bc4 {Je loper kijkt naar f7.} O-O O-O`,
        plans: [
          { t: 'Speel f4 en neem ruimte bij de koning.', a: ['f2f4'] },
          { t: 'Je paard op b1 wil naar d2 en dan naar f3.', a: ['b1d2', 'd2f3'] },
        ],
      },
      {
        id: 'sc-qh4', title: 'Zwart valt aan met Qh4', n: 3,
        pgn: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 {De dame valt e4 aan, maar ze staat daar alleen.} Nc3 Bb4 Be2 {Geef de pion. Je krijgt er een aanval voor terug.} Qxe4 Nb5 {Valt c7 aan, met schaak en de toren als doel.} Bxc3+ bxc3 Kd8 {De koning moet c7 dekken en mag nooit meer rokeren.} O-O {Alles staat klaar om de koning aan te vallen.}`,
        plans: [
          { t: 'Zet een toren op e1. Dan moet de dame weer weg.', a: ['f1e1', 'e2f3'] },
          { t: 'Met Ba3 houd je de koning in het midden: d6 en e7 zijn dan van jou.', a: ['c1a3'] },
        ],
      },
      {
        id: 'sc-ruil', title: 'Zwart ruilt de paarden', n: 5,
        pgn: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 {Dit helpt jou: je dame komt gratis naar het midden.} Qxd4 {Geen zwart paard kan haar nog wegjagen.} d6 Nc3 Nf6 Bg5 {Drukt op het paard op f6.} Be7 O-O-O {Je koning is veilig en je toren staat meteen op de d-lijn.} O-O f4 {Neem ruimte en dreig met e5.}`,
        plans: [
          { t: 'Speel e5. Je toren op d1 en je dame drukken dan samen op de d-lijn.', a: ['e4e5', 'e5d6'] },
          { t: 'Loop met je h-pion en g-pion naar de zwarte koning.', a: ['h2h4', 'g2g4'] },
        ],
      },
      {
        id: 'sc-d6', title: 'Zwart slaat niet en speelt d6', n: 4,
        pgn: `e4 e5 Nf3 Nc6 d4 d6 {Zwart houdt het midden dicht.} dxe5 {Ruil de pionnen.} dxe5 Qxd8+ {Zonder dames kan zwart niet meer rokeren.} Kxd8 Bc4 {Valt f7 aan. Wie moet dat nog dekken?} f6 Nc3 {Rustig verder. De koning staat ongemakkelijk op d8.} Bd6 Be3`,
        plans: [
          { t: 'Rokeer lang. Je toren kijkt dan meteen over de d-lijn naar de koning.', a: ['e1c1', 'd1d6'] },
          { t: 'Je paard kan naar d5 of b5.', a: ['c3d5', 'c3b5'] },
        ],
      },
    ],
  },
  {
    id: 'weens', color: 'w', title: 'Weens', en: 'Vienna Game', key: 'e4 e5 Nc3', sub: 'Met wit: e4, Nc3 en vaak f4', icon: '♘', level: 2, style: 'Aanvallend',
    intro: 'Je speelt eerst Nc3 en daarna f4. Zo krijg je een snelle aanval met minder risico dan het koningsgambiet.',
    good: ['Veel tegenstanders kennen het niet.', 'Pakt zwart je pion op f4, dan staat hij vaak al slecht.'],
    mind: 'Door f4 staat je eigen koning iets opener. Rokeer op tijd.',
    basics: { e4: 'Pakt het midden.', Nc3: 'Dekt e4, zodat je straks f4 kunt spelen.', f4: 'Val e5 aan en open de f-lijn.', Nf3: 'Ontwikkelt je paard en houdt Qh4+ tegen.', Bc4: 'De loper kijkt naar f7.', d4: 'Pak het hele midden.', d3: 'Dekt e4 en opent de weg voor je loper.', 'O-O': 'Koning veilig, en je toren staat op de f-lijn.', fxe5: 'Pak de pion.', Nxd4: 'Sla terug naar het midden.' },
    plans: [
      { t: 'Rokeer kort. Je toren kijkt dan over de f-lijn naar f7.', a: ['e1g1'] },
      { t: 'Zet je dame op e1 en daarna op h4 of g3.', a: ['d1e1', 'e1h4'] },
    ],
    lines: [
      {
        id: 'w-d5', title: 'Zwart antwoordt goed met d5', n: 4,
        pgn: `e4 e5 Nc3 Nf6 f4 d5 {De beste reactie: zwart vecht terug in het midden.} fxe5 Nxe4 Nf3 {Houdt Qh4+ tegen. Dat is de belangrijkste dreiging.} Be7 d4 {Je pion op e5 is nu gedekt.} O-O Bd3 {Valt het paard op e4 aan en kijkt naar h7.} f5 exf6 {Sla in het voorbijgaan. Anders blijft het paard op e4 staan.} Bxf6 O-O`,
        plans: [
          { t: 'Ruil op e4, dan verdwijnt het sterke paard van zwart.', a: ['c3e4', 'd3e4'] },
          { t: 'Je dame kan via e1 naar h4.', a: ['d1e1', 'e1h4'] },
        ],
      },
      {
        id: 'w-exf4', title: 'Zwart pakt de pion op f4', n: 5,
        pgn: `e4 e5 Nc3 Nf6 f4 exf4 {Dit is een fout. Je kunt meteen toeslaan.} e5 {Jaag het paard weg.} Ng8 {Het paard moet helemaal terug.} Nf3 {Houdt Qh4+ tegen.} d6 d4 dxe5 Qe2 {Je zet de pion op e5 vast voor de koning.} Be7 Qxe5 {Je hebt de pion terug en valt g7 aan.}`,
        plans: [
          { t: 'Pak f4 met je loper. Dan staan al je stukken beter.', a: ['c1f4'] },
          { t: 'Rokeer lang en zet je toren op de d-lijn.', a: ['e1c1'] },
        ],
      },
      {
        id: 'w-d6', title: 'Zwart dekt met d6', n: 4,
        pgn: `e4 e5 Nc3 Nf6 f4 d6 {Rustig, maar zwart geeft je veel ruimte.} Nf3 Nc6 Bb5 {Zet het paard vast. Nu dreig je echt iets op e5.} Bd7 d3 {Dekt e4.} Be7 O-O O-O`,
        plans: [
          { t: 'Speel f5 en val de koning aan met je pionnen en stukken.', a: ['f4f5'] },
          { t: 'Zet je dame via e1 op g3.', a: ['d1e1', 'e1g3'] },
        ],
      },
      {
        id: 'w-nc6', title: 'Zwart speelt Nc6', n: 5,
        pgn: `e4 e5 Nc3 Nc6 Bc4 {Hier is de loper sterker dan meteen f4.} Nf6 d3 {Dekt e4 en houdt f4 achter de hand.} Bc5 f4 {Nu komt de aanval wel.} d6 Nf3 {Dreigt straks met f5 ruimte te pakken.} O-O Na4 {Ruil de sterke loper op c5. Daarna kun je veilig rokeren.}`,
        plans: [
          { t: 'Pak de loper op c5 en rokeer daarna.', a: ['a4c5', 'e1g1'] },
          { t: 'Speel f5 en zet je loper op g5.', a: ['f4f5', 'c1g5'] },
        ],
      },
      {
        id: 'w-bc5', title: 'Zwart speelt Bc5', n: 3,
        pgn: `e4 e5 Nc3 Bc5 Nf3 {Valt e5 aan.} d6 {Dekt de pion.} d4 {Zo win je tijd op de loper.} exd4 Nxd4 Nf6 Bg5 {Zet het paard vast voor de dame.} h6 Bh4 {Houd de penning.} O-O Nb3 {Je paard gaat uit de weg van de loper op c5 en jaagt hem op.}`,
        plans: [
          { t: 'Zet je dame op d3 of f3 en rokeer lang.', a: ['d1d3', 'e1c1'] },
          { t: 'Met Nd5 val je het vastgezette paard op f6 nog een keer aan.', a: ['c3d5', 'd5f6'] },
        ],
      },
    ],
  },
  {
    id: 'kg', color: 'w', title: 'Koningsgambiet', en: "King's Gambit", key: 'e4 e5 f4', sub: 'Met wit: e4 en meteen f4', icon: '♔', level: 3, style: 'Aanvallend',
    intro: 'Je geeft op zet 2 een pion om de f-lijn te openen en het midden te pakken. Wild en leuk.',
    good: ['Elke partij wordt een gevecht.', 'Tegenstanders raken snel de weg kwijt.'],
    mind: 'Verdedigt zwart goed, dan staat hij beter. Je eigen koning staat ook open, dus let op Qh4+.',
    basics: { e4: 'Pakt het midden.', f4: 'Lokt de pion van e5 weg uit het midden.', Nf3: 'Houdt Qh4+ tegen. Dat is altijd je eerste zorg.', Bc4: 'De loper kijkt naar f7, precies op de lijn die je opende.', d4: 'Pak het midden en val f4 aan met je loper.', 'O-O': 'Je toren staat meteen op de open f-lijn.', Nc3: 'Nog een stuk erbij.', exd5: 'Pak de pion.', cxd4: 'Sla terug naar het midden.', Bxd5: 'Ruil je loper voor het paard dat f4 dekt.' },
    plans: [
      { t: 'Pak de pion op f4 terug en gebruik de f-lijn.', a: ['c1f4'] },
      { t: 'Alles richting f7: loper, toren en paard.', a: ['c4f7'] },
    ],
    lines: [
      {
        id: 'k-g5', title: 'Zwart houdt de pion vast met g5', n: 4,
        pgn: `e4 e5 f4 exf4 Nf3 g5 {Dekt f4, maar maakt de koningskant zwak.} h4 {Breek de pionnen meteen af.} g4 Ne5 {Het paard kijkt naar g4 en f7.} Nf6 {Zwart ontwikkelt en valt e4 aan.} Bc4 {Dreigt op f7.} d5 exd5 Bd6 d4 {Dekt je paard en opent de weg voor je loper naar f4.}`,
        plans: [
          { t: 'Pak f4 met je loper. Dat kan nu bijna altijd.', a: ['c1f4'] },
          { t: 'Rokeer kort. Je toren doet dan meteen mee op de f-lijn.', a: ['e1g1'] },
        ],
      },
      {
        id: 'k-d5', title: 'Zwart geeft de pion terug met d5', n: 3,
        pgn: `e4 e5 f4 exf4 Nf3 d5 {De rustigste manier voor zwart.} exd5 Nf6 Bc4 {Dekt d5 en kijkt naar f7.} Nxd5 O-O Be7 d4 {Pak het midden en val f4 aan met je loper.} Be6 {Dekt het paard.} Bxd5 Bxd5 {Nu dekt niets de pion op f4 nog.} Bxf4 {Je hebt je pion terug.} O-O Nc3`,
        plans: [
          { t: 'Pak de loper op d5. Daarna is het midden van jou.', a: ['c3d5'] },
          { t: 'Zet je dame op d3 en je toren op e1.', a: ['d1d3', 'a1e1'] },
        ],
      },
      {
        id: 'k-falk', title: 'Zwart speelt zelf d5', n: 2,
        pgn: `e4 e5 f4 d5 {Zwart pakt niet, maar valt aan.} exd5 {Sla de goede pion. Na fxe5 komt Qh4+ en dat is ellende.} exf4 Nf3 Nf6 Bc4 Nxd5 O-O Be6 {Dekt het paard.} Bb3 {De loper gaat veilig staan en blijft op d5 gericht.}`,
        plans: [
          { t: 'Met c4 jaag je het paard weg uit het midden.', a: ['c2c4', 'c4d5'] },
          { t: 'Speel d4 en pak daarna f4 terug.', a: ['d2d4', 'c1f4'] },
        ],
      },
      {
        id: 'k-bc5', title: 'Zwart pakt niet en speelt Bc5', n: 4,
        pgn: `e4 e5 f4 Bc5 {De loper houdt je tegen met rokeren. Pak nooit op e5, want dan komt Qh4+.} Nf3 {Houdt Qh4+ tegen en valt e5 aan.} d6 c3 {Bereidt d4 voor, zodat de loper weg moet.} Nf6 d4 exd4 cxd4 Bb4+ Bd2 {Blokkeer het schaak en ontwikkel tegelijk.}`,
        plans: [
          { t: 'Je hebt het hele midden. Speel Nc3 en Bd3 en rokeer.', a: ['b1c3', 'f1d3'] },
          { t: 'Met e5 zet je de stukken van zwart klem.', a: ['e4e5'] },
        ],
      },
    ],
  },
  {
    id: 'e4rest', color: 'w', title: 'e4 als zwart geen e5 speelt', en: 'Sicilian, French, Caro-Kann …', key: 'e4 c5 c3', sub: 'Met wit: antwoorden op c5, e6, c6, d5 en meer', icon: '♙', level: 2, style: 'Stevig',
    intro: 'Hoort bij het Italiaans, Spaans, Schots, Weens en het koningsgambiet. Bij elk ander antwoord op e4 heb je hier één vaste, makkelijke opzet.',
    good: ['Je hoeft per antwoord maar één opzet te kennen.', 'Bijna overal pak je veel ruimte in het midden.'],
    mind: 'Je pion op d4 of e5 is vaak het doelwit. Dek hem op tijd.',
    basics: { e4: 'Pakt het midden.', d4: 'Twee pionnen in het midden.', Nf3: 'Ontwikkelt je paard en dekt d4.', Nc3: 'Ontwikkelt je paard en dekt e4.', Be2: 'Bescheiden, maar het houdt een penning tegen en je kunt rokeren.', 'O-O': 'Koning veilig.', Bd3: 'De loper kijkt naar h7.', c3: 'Dekt d4 nog een keer.', e5: 'Pak ruimte en neem veld f6 af van het paard.', exd5: 'Sla, dan moet zwart met een stuk terugslaan.', cxd4: 'Sla terug naar het midden.', exd6: 'Sla in het voorbijgaan.' },
    plans: [
      { t: 'Rokeer en zet je torens in het midden.', a: ['e1g1'] },
      { t: 'Val aan waar je pionnen naartoe wijzen.', a: ['f1d3'] },
    ],
    lines: [
      {
        id: 'x-sic-d5', title: 'Siciliaans (c5), zwart speelt d5', n: 4,
        pgn: `e4 c5 {Het Siciliaans, het populairste antwoord op hoog niveau.} c3 {Je wilt d4 spelen en met een pion terugslaan.} d5 {Zwart gebruikt dat je paard niet naar c3 kan.} exd5 Qxd5 d4 Nc6 Nf3 Bg4 Be2 {Haalt je paard uit de penning.} cxd4 cxd4 e6 Nc3 {Win tijd op de dame.} Qa5 O-O`,
        plans: [
          { t: 'Speel d5 en open het midden zolang de zwarte koning er nog staat.', a: ['d4d5'] },
          { t: 'Met h3 vraag je de loper om te kiezen.', a: ['h2h3', 'h3g4'] },
        ],
      },
      {
        id: 'x-sic-nf6', title: 'Siciliaans (c5), zwart speelt Nf6', n: 3,
        pgn: `e4 c5 c3 Nf6 {Valt e4 aan.} e5 {Jaag het paard weg.} Nd5 d4 cxd4 Nf3 {Rustig. Je pakt d4 straks terug.} Nc6 Bc4 {Valt het paard op d5 aan.} Nb6 Bb3 {De loper blijft op f7 gericht.} d5 exd6 Qxd6 O-O`,
        plans: [
          { t: 'Pak d4 terug met je pion of met je paard.', a: ['c3d4', 'f3d4'] },
          { t: 'Met Na3 en Nb5 val je de dame op d6 aan.', a: ['b1a3', 'a3b5'] },
        ],
      },
      {
        id: 'x-sic-d6', title: 'Siciliaans (c5), zwart speelt d6', n: 4,
        pgn: `e4 c5 c3 d6 d4 {Precies wat je wilde.} Nf6 Bd3 {Dekt e4.} cxd4 cxd4 g6 Nc3 {Nu heeft je paard zijn goede veld terug.} Bg7 Nge2 {Hier staat het paard niet in de weg van je f-pion, en Bg4 doet minder pijn.} O-O O-O`,
        plans: [
          { t: 'Speel h3 en Be3. Je midden staat dan stevig.', a: ['h2h3', 'c1e3'] },
          { t: 'Later loop je met f4 naar voren.', a: ['f2f4'] },
        ],
      },
      {
        id: 'x-frans', title: 'Frans (e6)', n: 5,
        pgn: `e4 e6 {Zwart wil d5 spelen.} d4 d5 e5 {Pak ruimte. De loper op c8 zit nu opgesloten.} c5 {Zwart valt je midden aan.} c3 {Houd de ketting bij elkaar.} Nc6 Nf3 Qb6 {Drukt op d4 en b2.} a3 {Je wilt b4 spelen. Dat pakt ruimte en haalt de druk van d4.} c4 Nbd2 {Je paard valt de pion op c4 aan.}`,
        plans: [
          { t: 'Val de ketting van zwart aan met b3.', a: ['b2b3', 'b3c4'] },
          { t: 'Je hebt ruimte op de koningskant. Speel Be2, rokeer en denk aan h4.', a: ['f1e2', 'h2h4'] },
        ],
      },
      {
        id: 'x-caro', title: 'Caro-Kann (c6)', n: 5,
        pgn: `e4 c6 {Zwart wil d5 spelen zonder zijn loper op te sluiten.} d4 d5 e5 Bf5 {Dat is het verschil met het Frans: deze loper staat buiten.} Nf3 e6 Be2 c5 Be3 {Dekt d4.} Nd7 O-O Ne7 c4 {Open de stelling, want jij bent al klaar en zwart nog niet.}`,
        plans: [
          { t: 'Je paard gaat naar c3 en je torens naar het midden.', a: ['b1c3', 'a1c1'] },
          { t: 'Ruil op c5 of d5 als zwart nog niet gerokeerd heeft.', a: ['d4c5', 'c4d5'] },
        ],
      },
      {
        id: 'x-scand', title: 'Scandinavisch (d5)', n: 5,
        pgn: `e4 d5 exd5 Qxd5 {De dame komt vroeg naar buiten.} Nc3 {Win tijd: de dame moet weg.} Qa5 d4 Nf6 Nf3 Bf5 Bc4 {Ontwikkel snel. Dat is je voordeel.} e6 Bd2 {Straks springt je paard weg en dan valt je loper de dame aan.} c6 Nd5 {Doe het meteen: de dame staat ineens aangevallen.} Qd8 Nxf6+ {Ruil, dan krijgt zwart een zwakke pionnenrij of een dame die weer moet zetten.}`,
        plans: [
          { t: 'Zet je dame op e2 en rokeer lang of kort.', a: ['d1e2'] },
          { t: 'Jaag de loper op met Nh4.', a: ['f3h4', 'h4f5'] },
        ],
      },
      {
        id: 'x-scand-nf6', title: 'Scandinavisch met Nf6', n: 3,
        pgn: `e4 d5 exd5 Nf6 {Zwart wil met het paard terugslaan.} d4 {Laat de pion maar terugpakken. Jij krijgt het midden.} Nxd5 Nf3 Bg4 Be2 e6 O-O Nc6 c4 {Jaag het paard weg.} Nb6 Nc3`,
        plans: [
          { t: 'Speel d5 als het kan. Dan staat zwart krap.', a: ['d4d5'] },
          { t: 'Met h3 en Be3 maak je alles stevig.', a: ['h2h3', 'c1e3'] },
        ],
      },
      {
        id: 'x-pirc', title: 'Zwart speelt d6 en g6 (Pirc)', n: 4,
        pgn: `e4 d6 d4 Nf6 Nc3 g6 {Zwart laat jou het midden en wil het later aanvallen.} Be3 {Maakt plaats voor je dame op d2.} Bg7 Qd2 {Dame en loper wijzen samen naar h6.} O-O O-O-O {De koningen staan aan andere kanten. Nu gaat het om wie het eerst komt.} c6 f3 {Dekt e4 en houdt Ng4 tegen.}`,
        plans: [
          { t: 'Loop met g4 en h4 naar de zwarte koning.', a: ['g2g4', 'h2h4', 'h4h5'] },
          { t: 'Ruil de loper op g7 met Bh6. Dan is de koning zijn beste bewaker kwijt.', a: ['e3h6', 'h6g7'] },
        ],
      },
      {
        id: 'x-aljechin', title: 'Zwart speelt Nf6 (Aljechin)', n: 2,
        pgn: `e4 Nf6 {Zwart lokt je pion naar voren.} e5 Nd5 d4 d6 Nf3 {Ontwikkel. Je hoeft het paard niet verder op te jagen.} Bg4 Be2 e6 O-O Be7 c4 {Nu wel: het paard moet weg en jij pakt nog meer ruimte.} Nb6 Nc3`,
        plans: [
          { t: 'Speel h3 en Be3. Je midden blijft staan.', a: ['h2h3', 'c1e3'] },
          { t: 'Ruil op d6 als je pion op e5 te zwaar onder druk komt.', a: ['e5d6'] },
        ],
      },
    ],
  },
  {
    id: 'dg', color: 'w', title: 'Damegambiet', en: "Queen's Gambit", key: 'd4 d5 c4', traps: ['t-englund'], sub: 'Met wit: d4 en c4', icon: '♕', level: 2, style: 'Stevig',
    intro: 'Je biedt met c4 een pion aan om zwart uit het midden te lokken. Pakt hij, dan krijg je de pion bijna altijd terug.',
    good: ['Je krijgt het midden en vrij spel voor je stukken.', 'Een echte klassieker die je je hele leven kunt spelen.'],
    mind: 'Zwart kan van alles antwoorden. Leer eerst de lijnen met e6 en dxc4.',
    basics: { d4: 'Pakt het midden, gedekt door je dame.', c4: 'Val d5 aan van opzij.', Nc3: 'Drukt op d5 en ontwikkelt je paard.', Nf3: 'Ontwikkelt je paard en dekt d4.', e3: 'Dekt d4 en opent de weg voor je loper.', 'O-O': 'Koning veilig, toren in het spel.', Bd3: 'De loper kijkt naar h7.', Bxc4: 'Je hebt de pion terug en je loper staat goed.', cxd5: 'Ruil, zodat zwart zijn midden moet kiezen.', axb5: 'Pak de pion.', dxe5: 'Pak de pion.', Bg2: 'De loper kijkt dwars door het midden.' },
    plans: [
      { t: 'Speel e4 zodra het kan. Dan is het midden van jou.', a: ['e3e4'] },
      { t: 'Zet je toren op de c-lijn.', a: ['a1c1'] },
    ],
    lines: [
      {
        id: 'q-e6', title: 'Zwart dekt met e6', n: 5,
        pgn: `d4 d5 c4 e6 {De loper op c8 zit nu opgesloten.} Nc3 Nf6 cxd5 {Ruil op dit moment. Zo weet je precies welke stelling je krijgt.} exd5 Bg5 {Zet het paard op f6 vast.} Be7 e3 {Je loper is al buiten, dus nu kan dit rustig.} O-O Bd3 Nbd7 Qc2 {Dame en loper wijzen samen naar h7.}`,
        plans: [
          { t: 'Zet je paard op f3 en rokeer kort.', a: ['g1f3'] },
          { t: 'Loop met je b-pion naar b5. Zo maak je een zwakke pion bij zwart op c6.', a: ['b2b4', 'b4b5'] },
          { t: 'Ruil op f6 en val h7 aan.', a: ['g5f6', 'd3h7'] },
        ],
      },
      {
        id: 'q-dxc4', title: 'Zwart pakt de pion', n: 5,
        pgn: `d4 d5 c4 dxc4 {Zwart neemt het gambiet aan.} e3 {Je loper valt nu c4 aan.} Nf6 Bxc4 e6 Nf3 c5 {Zwart valt je midden aan.} O-O a6 Qe2 {Maakt d1 vrij voor je toren en helpt bij e4.}`,
        plans: [
          { t: 'Zet je toren op d1 en speel e4.', a: ['f1d1', 'e3e4'] },
          { t: 'Komt b5? Dan gaat je loper naar b3 en blijft hij gevaarlijk.', a: ['c4b3'] },
        ],
      },
      {
        id: 'q-b5', title: 'Zwart wil de pion houden met b5', n: 4,
        pgn: `d4 d5 c4 dxc4 e3 b5 {Zwart wil zijn pion houden. Dat lukt niet.} a4 {Breek de ketting af.} c6 axb5 cxb5 Qf3 {Je dame valt de toren op a8 aan, en die kan nergens heen.} Nc6 Qxc6+ {Je wint een paard.} Bd7 Qa6 {Je dame is veilig. Je staat een stuk voor.}`,
        plans: [
          { t: 'Je hebt een stuk meer. Ontwikkel rustig en ruil waar het kan.', a: ['g1f3', 'b1c3'] },
          { t: 'De pion op b5 is zwak. Val hem aan met je paard.', a: ['b1c3', 'c3b5'] },
        ],
      },
      {
        id: 'q-slav', title: 'Zwart dekt met c6 (Slavisch)', n: 4,
        pgn: `d4 d5 c4 c6 {Dekt d5 en houdt de loper op c8 vrij.} Nf3 Nf6 Nc3 dxc4 a4 {Houdt b5 tegen. Nu krijg je de pion gewoon terug.} Bf5 e3 e6 Bxc4 Bb4 O-O O-O`,
        plans: [
          { t: 'Werk toe naar e4, bijvoorbeeld met Qe2.', a: ['d1e2', 'e3e4'] },
          { t: 'Met Nh4 jaag je op de loper op f5.', a: ['f3h4', 'h4f5'] },
        ],
      },
      {
        id: 'q-nf6', title: 'Zwart speelt Nf6', n: 5,
        pgn: `d4 d5 c4 Nf6 {Zwart laat zich het midden afpakken.} cxd5 {Sla meteen.} Nxd5 Nf3 {Eerst dit, dan kan zwart straks niet terugslaan met e5.} Bf5 Nbd2 {Je paard maakt e4 mogelijk.} Nf6 Qb3 {Valt b7 aan. De loper dekt die pion niet meer.}`,
        plans: [
          { t: 'Speel e3 en Bc4 en val f7 en b7 tegelijk aan.', a: ['e2e3', 'f1c4'] },
          { t: 'Zet je paard op e5. Daar kijkt het naar f7.', a: ['f3e5'] },
        ],
      },
      {
        id: 'q-albin', title: 'Zwart geeft een pion met e5 (Albin)', n: 2,
        pgn: `d4 d5 c4 e5 {Een tegengambiet.} dxe5 d4 {Deze pion is vervelend. Speel nooit meteen e3, want dan komt Bb4+ met een bekende val.} Nf3 {Val d4 aan.} Nc6 g3 {Je loper gaat naar g2 en drukt dan op het paard op c6.} Bg4 Bg2 Qd7 O-O O-O-O Qb3 {Alles wijst naar de zwarte koning.}`,
        plans: [
          { t: 'Zet je toren op d1 en val d4 nog een keer aan.', a: ['f1d1', 'd1d4'] },
          { t: 'Loop met a4 of b4 naar de zwarte koning.', a: ['a2a4', 'c4c5'] },
        ],
      },
      {
        id: 'q-nc6', title: 'Zwart speelt Nc6', n: 4,
        pgn: `d4 d5 c4 Nc6 {Het paard staat de c-pion in de weg.} cxd5 Qxd5 e3 {Dekt d4. De dame kun je straks opjagen.} e5 Nc3 {Win tijd op de dame.} Bb4 Bd2 {Haalt de penning weg, zodat de dame weer weg moet.} Bxc3 Bxc3 {Sla met de loper. Hij kijkt nu dwars door het bord naar g7.} exd4 Ne2 {Je pakt d4 straks met een paard. Zo blijft je loper sterk.}`,
        plans: [
          { t: 'Pak d4 terug met je paard.', a: ['e2d4'] },
          { t: 'Daarna is je andere loper vrij. Twee lopers zijn in een open stelling samen sterk.', a: ['e2d4', 'f1c4'] },
        ],
      },
      {
        id: 'q-ki', title: 'Zwart speelt Koningsindisch', n: 4,
        pgn: `d4 Nf6 c4 g6 Nc3 Bg7 e4 {Zwart laat het toe, dus pak alles.} d6 Nf3 O-O Be2 {Klaar om te rokeren.} e5 O-O Nc6 d5 {Sluit het midden en jaag het paard weg.} Ne7 b4 {Jouw ruimte ligt op de damekant. Daar val je aan.}`,
        plans: [
          { t: 'Speel c5 en open de c-lijn.', a: ['c4c5', 'c5d6'] },
          { t: 'Zwart komt met f5 naar jouw koning. Zorg dat jij eerder bent.', a: ['f3d2'] },
        ],
      },
      {
        id: 'q-nimzo', title: 'Zwart speelt Bb4 (Nimzo-Indisch)', n: 3,
        pgn: `d4 Nf6 c4 e6 Nc3 Bb4 {Zwart zet je paard vast, zodat e4 lastig wordt.} e3 {Rustig en stevig.} O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 {Vraag de loper wat hij wil.} Bxc3 bxc3 {Je pionnen staan dubbel, maar je hebt twee lopers en een breed midden.}`,
        plans: [
          { t: 'Werk toe naar e4 met Qc2 of Re1.', a: ['d1c2', 'e3e4'] },
          { t: 'Ruil op d5, dan verdwijnt je dubbele pion.', a: ['c4d5'] },
        ],
      },
    ],
  },
  {
    id: 'engels', color: 'w', title: 'Engels', en: 'English Opening', key: 'c4', sub: 'Met wit: c4, g3 en Bg2', icon: '♙', level: 2, style: 'Rustig',
    intro: 'Je begint aan de zijkant en zet je loper op g2. Die drukt de hele partij op het midden.',
    good: ['Steeds dezelfde opzet, wat zwart ook doet.', 'Je tegenstander kan niet zijn vaste e4- of d4-kennis gebruiken.'],
    mind: 'Het gaat langzaam. Je wint door druk, niet door een snelle aanval.',
    basics: { c4: 'Controleert d5 van opzij.', Nc3: 'Nog meer druk op d5.', g3: 'Maakt plaats voor je loper op g2.', Bg2: 'De loper kijkt dwars door het midden.', Nf3: 'Ontwikkelt je paard.', 'O-O': 'Je koning staat hier heel veilig.', d3: 'Houdt e4 tegen en opent de weg voor je loper.', cxd5: 'Ruil je zijpion tegen een middenpion.', Nxd4: 'Sla terug naar het midden.', Qxc4: 'Je hebt je pion terug.' },
    plans: [
      { t: 'Loop met je b-pion naar voren. Je loper op g2 helpt mee.', a: ['a1b1', 'b2b4'] },
      { t: 'Zet je toren op de c-lijn.', a: ['c1d2', 'a1c1'] },
    ],
    lines: [
      {
        id: 'g-e5', title: 'Zwart speelt e5', n: 5,
        pgn: `c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 {Valt het paard op d5 aan.} Nb6 Nf3 Nc6 O-O Be7 d3 O-O a3 {Bereidt b4 voor.}`,
        plans: [
          { t: 'Speel b4 en jaag de stukken van zwart op.', a: ['b2b4', 'b4b5'] },
          { t: 'Je paard gaat naar e4 of a4, en dan naar c5.', a: ['c3e4', 'e4c5'] },
        ],
      },
      {
        id: 'g-c5', title: 'Zwart doet je na met c5', n: 3,
        pgn: `c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 Nf6 O-O O-O d4 {Jij bent aan zet, dus jij opent het midden als eerste.} cxd4 Nxd4 Nxd4 Qxd4 {Je dame staat sterk en zwart staat iets krapper.} d6 Qd3 {Ga weg voordat het paard op f6 springt en de loper op g7 je dame aanvalt.}`,
        plans: [
          { t: 'Zet je loper op d2 of e3 en je torens op c1 en d1.', a: ['c1d2', 'a1c1'] },
          { t: 'Loop met b3 of b4 naar voren op de damekant.', a: ['b2b4'] },
        ],
      },
      {
        id: 'g-e6', title: 'Zwart speelt e6 en d5', n: 4,
        pgn: `c4 e6 Nf3 d5 g3 Nf6 Bg2 Be7 O-O O-O d4 {Nu komt het midden erbij. Dit heet het Catalaans.} dxc4 Qc2 {Je dame pakt de pion op c4 straks terug.} a6 Qxc4 b5 Qc2 {Houdt de c-lijn in de gaten.}`,
        plans: [
          { t: 'De pion op c7 blijft achter. Druk erop met je dame en je loper.', a: ['c1f4', 'c2c7'] },
          { t: 'Je loper op g2 kijkt naar b7 en a8.', a: ['f3e5', 'g2a8'] },
        ],
      },
      {
        id: 'g-g6', title: 'Zwart speelt Nf6 en g6', n: 3,
        pgn: `c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nf3 d6 O-O e5 d3 {Houdt e4 tegen. Je opzet staat.} Nc6 Rb1 {Bereidt b4 voor.} a5 a3 {Zo kan b4 straks echt.}`,
        plans: [
          { t: 'Speel b4 en open de b-lijn voor je toren.', a: ['b2b4', 'b4a5'] },
          { t: 'Je paard springt naar d5.', a: ['c3d5'] },
        ],
      },
    ],
  },
];
