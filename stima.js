// ---------- Stima di grassi e carboidrati ----------
// Per i giorni in cui non sono scritti. È una stima, e nell'app è sempre segnata con "~".
// 1. Dai cibi e dalle quantità calcolo grassi e carboidrati con valori medi.
// 2. Poi li adatto, così insieme alle proteine tornano con le calorie scritte:
//    1 g di grassi = 9 kcal, 1 g di proteine o carboidrati = 4 kcal.
// Se i cibi non sono scritti o non li riconosco, lascio vuoto.

// Ogni riga: parole cercate, grassi e carboidrati in 100 g, peso di un pezzo o di una porzione.
// Vale la prima riga che corrisponde. Pasta e riso sono pesati a crudo.

// Piatti già pronti: contano per intero, senza guardare gli ingredienti nominati dopo
const PIATTI = [
  [/torta salata|quiche|vulvan|vol.?au.?vent/, 17, 22, 130],
  [/pizz[ae] .*(salsicc|patatin|burrat|salam)/, 11, 30, 220],
  [/\bpizz[ae]\b|^(fetta )?margherita$|^(fetta |extra )?salsiccia( e patatine)?$/, 10, 32, 200],
  [/focacc\w* .*(stracchin|formagg|mozzarell|prosciutt|farcit|recco|ripien)|focaccia farcita/, 14, 31, 180],
  [/focacc|sfincion/, 9, 45, 100],
  [/lasagn/, 9, 15, 250], [/cannellon/, 9, 14, 90],
  [/tortellin\w* .*pann/, 10, 24, 300],
  [/poke/, 4, 19, 600],
  [/risott\w*/, 5, 25, 350],
  [/riso .*(salsicc|porri)/, 6, 25, 150],
  [/(pasta|penne|trofie|strozzapret|gnocchi|tagliatelle)\b.*(pann|besciamell)/, 9, 30, 250],
  [/insalata russa/, 17, 9, 100],
  [/cheesecake/, 22, 28, 110], [/tiramisu/, 18, 28, 80], [/cannolo/, 20, 35, 80],
  [/\btort[ae]\b|tarte|tortina|meringat|^dolce\b|rissole/, 16, 48, 70],
  [/crostat/, 14, 52, 80], [/sbrisolon/, 25, 57, 60],
  [/croissant|brioche|\bcornett[oi]\b/, 20, 45, 80],
  [/fritto misto/, 13, 15, 250],
  [/noodles/, 17, 60, 65],
  [/panin[oi] .*(mortadell|salam|maiones)/, 14, 28, 110],
];

const ALIMENTI = [
  // Grassi e frutta secca
  [/tonno.*olio/, 10, 0, 56], [/olio/, 100, 0, 10], [/maiones/, 70, 3, 12],
  [/(burro|crema|pasta|spalmabil\w*)\b.*arachid/, 48, 14, 12],
  [/nutella|\bcrema\b.*(nocciol|lotus|cacao)/, 32, 52, 12],
  [/mandorl|\bnoci\b|pecan|nocciol|anacard|pistacch/, 56, 8, 20],
  [/avocad/, 18, 2, 140],
  [/cioccolat\w*.*(100|9\d|8\d) ?%/, 50, 17, 20], [/cioccolat|reese/, 38, 42, 20],
  // Pane, cereali e simili
  [/fett[ae] biscottat|cracker|grissin|tarall|gallett/, 9, 72, 10],
  [/gran ?piad|piadin/, 10, 48, 120],
  [/fett[ae] .*pan|pan bauletto|pan carr/, 3, 45, 40],
  [/rosett|pagnott|panin[oi]|baguette/, 2, 55, 70], [/bruschett/, 5, 45, 40], [/\bpane\b|\btoast\b/, 2.5, 48, 100],
  [/weetabix/, 2, 69, 19], [/granola|muesli/, 12, 64, 40], [/avena|porridge/, 7, 60, 40],
  [/gnocch/, 0.5, 35, 250], [/tortellin|raviol/, 8, 48, 125],
  [/pasta|spaghett|\bpenne\b|fusilli|farfalle|tagliatell|trofie|strozzapret|pipette|rigaton|maccheron/, 1.5, 71, 120],
  [/\briso\b|basmati/, 0.7, 78, 120], [/farro|\borzo\b|quinoa|cous ?cous/, 2.5, 66, 80], [/polenta/, 1, 16, 200],
  [/\bfarina/, 1, 73, 10], [/patatin|patate fritt/, 15, 38, 100], [/patat/, 0.1, 17, 200], [/\bmais\b/, 1.5, 17, 50],
  [/popcorn/, 20, 55, 10],
  [/ceci|\bfagioli\b|cannellin|lenticch/, 1.2, 17, 120], [/pisell/, 0.5, 11, 120],
  // Dolci e zuccheri
  [/gocciole|biscott/, 23, 64, 13], [/kinder/, 35, 53, 20],
  [/miele/, 0, 80, 7], [/marmellat|confettur/, 0, 55, 20], [/zuccher/, 0, 100, 5], [/caramell/, 0, 95, 5],
  // Latte e latticini
  [/cappuccin/, 2, 5, 170], [/latte proteic|\brtd\b/, 1, 5, 330], [/latte intero/, 3.6, 4.8, 200], [/fiocchi di latte/, 4.3, 3, 100],
  [/\blatte\b/, 1.7, 5, 200], [/yogurt.* 0 ?%/, 0.2, 4, 150], [/yogurt|skyr/, 1, 4, 150],
  [/(philadelphia|spalmabil\w*).*light/, 11, 5, 25], [/philadelphia|spalmabil/, 22, 4, 25],
  [/grana|parmigian|pecorin/, 29, 0, 10], [/burrat/, 22, 2, 120], [/mozzarell|stracchin|fontin|fondut|formagg|sottilett|ricott/, 22, 2, 50],
  [/\bpanna\b/, 30, 3, 30], [/besciamell/, 9, 9, 50], [/\bburro\b/, 83, 0, 10],
  // Carne, pesce e uova
  [/\buov[ao]\b/, 9.5, 0.5, 52],
  [/sgombr|salmon.*affumicat/, 11, 0, 80], [/salmon/, 13, 0, 120], [/tonno/, 1, 0, 112],
  [/pesce spada/, 5, 0, 150], [/orata|branzin|cefal/, 5, 0, 120],
  [/infarinat/, 4, 7, 120], [/merluzz|platess|nasell|sogliol|pesce|sashimi/, 1.5, 0, 130],
  [/impanat/, 12, 14, 120], [/salsicc|salame|salumi/, 27, 1, 50], [/mortadell/, 28, 1, 50],
  [/bresaol/, 2, 0.5, 50], [/fesa|prosciutto cotto|affettat/, 3, 1, 50], [/prosciutt/, 6, 1, 50],
  [/vitello tonnato/, 12, 1, 80], [/roladin/, 10, 3, 80], [/polpett/, 10, 8, 30],
  [/hamburger.*(pollo|tacchin)|(pollo|tacchin).*hamburger/, 6, 4, 100], [/hamburger|spezzatin/, 12, 1, 150],
  [/(coscia|arrosto).*pollo|pollo arrosto/, 9, 0, 180], [/arrost|maiale|lonz/, 8, 0, 130],
  [/pollo|tacchin/, 2, 0, 130], [/carne|manzo|bovin|bistecc/, 5, 0, 130], [/\bragu\b/, 9, 4, 80],
  // Frutta e verdura
  [/banan/, 0.3, 21, 120], [/fruttin|frullat\w* melinda/, 0.2, 14, 100], [/\buva\b/, 0.2, 16, 130],
  [/macedonia/, 0.2, 13, 150], [/mango/, 0.3, 14, 200], [/kiwi/, 0.5, 13, 90], [/\bfichi\b/, 0.3, 17, 60],
  [/mirtill|lampon|fragol|\bmore\b|frutti di bosco/, 0.3, 9, 70],
  [/\bmel[ae]\b/, 0.2, 13, 170], [/\bper[ae]\b|nash/, 0.2, 12, 160], [/\bpesc(a|he)\b/, 0.1, 9, 150],
  [/albicocc|susin|prugn/, 0.2, 10, 45], [/cilieg/, 0.2, 14, 60], [/mandarin|clementin/, 0.2, 11, 70], [/aranc/, 0.1, 9, 180],
  [/anguria|melon/, 0.1, 7, 250], [/frutta/, 0.2, 12, 180],
  [/carot/, 0.2, 8, 150], [/zucchin.*fritt|fiori di zucca/, 12, 12, 60], [/zucchin/, 0.2, 2.5, 180],
  [/pomodor|passata|sugo/, 0.2, 3.5, 180], [/fagiolin/, 0.2, 4, 160], [/spinac/, 0.4, 2, 180],
  [/verdur|insalat|carciof|peperon/, 0.3, 4, 150],
  // Salse e bevande
  [/ketchup|\bsals[ae]\b/, 0.5, 15, 10],
  [/\bzero\b|(cola|pepsi).*\b0\b|\b0\b.*(cola|pepsi)|\bte\b/, 0, 0, 100],
  // Altri cibi
  [/\bpesto\b/, 45, 5, 30], [/\bolive\b/, 15, 4, 30], [/semi di (chia|lino|zucca|girasole|sesamo)/, 42, 10, 10], [/frutta secca/, 50, 15, 20],
  [/hummus/, 12, 12, 50], [/\btofu\b|tempeh/, 6, 3, 120], [/\bfave\b|edamame/, 4, 10, 100], [/bulgur/, 1.5, 70, 80],
  [/corn ?flakes|cereali/, 2, 80, 40], [/\bwrap\b|tortilla/, 7, 50, 60], [/\bfeta\b|scamorz|provol|gorgonzol|caprin/, 25, 1, 50],
  [/speck|pancett|wurstel/, 22, 1, 50], [/agnell|conigli/, 9, 0, 130], [/gamber|calamar|polpo|seppi|cozze|vongol/, 1.5, 2, 150],
  [/album/, 0, 1, 33], [/kefir/, 2, 4, 150], [/\bgelat[oi]\b/, 11, 25, 100], [/sorbett|ghiacciol|granita/, 0, 25, 100],
  [/panetton|pandor|colomba/, 20, 50, 100], [/plumcake|muffin|merendin|ciambell|bombolon|krapfen/, 18, 50, 50], [/pancake|waffle|crepe/, 9, 35, 80],
  [/\bbudin|panna cotta|mousse/, 8, 20, 120], [/torron/, 28, 52, 30], [/wafer|oreo|cookie|snickers|\bmars\b|twix|bounty|brownie/, 25, 60, 40],
  [/ananas/, 0.1, 12, 150], [/papaya/, 0.2, 9, 150], [/melagran|melogran/, 1, 17, 100], [/\bcac(o|hi)\b/, 0.2, 17, 180],
  [/pompelm/, 0.1, 8, 200], [/datter/, 0.3, 68, 20], [/\bcocco\b/, 33, 6, 30], [/\bsucco\b/, 0.1, 11, 200],
  [/melanzan|broccol|cavol|\bverza\b|fungh|\bzucca\b|finocch|asparag|cetriol|cipoll|bietol|cicori|rucola|lattug|radicchi/, 0.3, 4, 150],
  [/minestr|vellutat/, 2, 8, 300],
];

// Parole che non spostano il conto: se resta solo questo, il cibo non è "sconosciuto"
const TRASCURABILI = /^(soia.*|non fatta|integrazione|ponzu|limone|curcuma|semi|basilico|spezie|salvia|zafferano|porri|sale|aceto|caffe|acqua|alga nori|evo|spray|umido|buccia|polvere|proteine.*|frullato|smoothie)$/;

const perStima = (testo) => {
  let pulito = testo.toLowerCase();
  for (const [segno, valore] of [["½", " 0.5 "], ["¼", " 0.25 "], ["¾", " 0.75 "]]) pulito = pulito.replaceAll(segno, valore);
  return pulito.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'")
    .replace(/\(stimato\)/g, "").replace(/(\d),(\d)/g, "$1.$2").replace(/\bmezz[oa]\b/g, "0.5")
    .replace(/arachidi e (nocciole|cacao)/g, "arachidi").replace(/cacao e burro/g, "burro")
    .replace(/salsa di soia/g, "soia").replace(/\(\s+/g, "(").replace(/\s+/g, " ").trim();
};

// Quanti grammi sono "(120g)", "2 uova", "(1,5 cucchiaini)" o "(4)"?
function quantiGrammi(pezzo, pesoUno) {
  const peso = pezzo.match(/(\d+(?:\.\d+)?)(?: ?- ?(\d+(?:\.\d+)?))? ?(?:g|gr|grammi|ml)\b/);
  if (peso) return peso[2] ? (Number(peso[1]) + Number(peso[2])) / 2 : Number(peso[1]);
  const misura = pezzo.match(/(\d+(?:\.\d+)?) (cucchiain|cucchia)/);
  if (misura) return Number(misura[1]) * (misura[2] === "cucchia" ? 10 : /olio/.test(pezzo) ? 5 : 7);
  const fette = /pan/.test(pezzo) && pezzo.match(/(\d+) fett/);
  if (fette) return Number(fette[1]) * 40;
  const acini = pezzo.match(/(\d+) acin/);
  if (acini) return Number(acini[1]) * 6;
  const numero = pezzo.match(/^(\d+(?:\.\d+)?) (?!%)/) || pezzo.match(/\((\d+)(?: [a-z]+)*\)/);
  return (numero ? Math.min(Number(numero[1]), 10) : 1) * pesoUno;
}

// Grassi e carboidrati di un pasto, sommando i cibi riconosciuti
function sommaCibi(cibi) {
  const somma = { grassi: 0, carboidrati: 0, riconosciuti: 0, sconosciuti: [] };
  const senzaParentesi = (testo) => testo.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();

  function aggiungi([, grassi, carboidrati, pesoUno], pezzo) {
    let grammi = quantiGrammi(pezzo, pesoUno);
    // Tanto olio tutto insieme è quasi certamente il peso di un altro cibo
    if (grassi === 100 && grammi > 40) grammi = pesoUno;
    else if (grassi >= 20) grammi = Math.min(grammi, 130);
    somma.grassi += (grassi * grammi) / 100;
    somma.carboidrati += (carboidrati * grammi) / 100;
    somma.riconosciuti++;
  }

  const voci = perStima(cibi).split(/(?:\+|;|\|)(?![^()]*\))/).map((voce) => voce.trim()).filter(Boolean);
  for (const voce of voci) {
    const nome = senzaParentesi(voce);
    const piatto = PIATTI.find(([parole]) => parole.test(nome));
    let pezzi = [];
    if (piatto) {
      aggiungi(piatto, voce);
      const olio = voce.match(/ con (olio.*)$/);
      if (olio) pezzi.push(olio[1]);
    } else {
      // "pasta con ceci, grana e olio" sono quattro cibi
      pezzi = voce.split(/(?:,(?!\d)| con | e | in )(?![^()]*\))/).map((pezzo) => pezzo.trim());
      // In "fagiolini con olio (150g)" i grammi sono dei fagiolini, non dell'olio
      const ultimo = pezzi.length - 1;
      const peso = ultimo > 0 && !pezzi[0].includes("(") && pezzi[ultimo].match(/^((?:olio|miele|limone)[^(]*)(\(~?(\d+) ?(?:g|ml)\))$/);
      if (peso && Number(peso[3]) > 40) {
        pezzi[0] += " " + peso[2];
        pezzi[ultimo] = peso[1].trim();
      }
    }
    // Dentro le parentesi può esserci dell'olio: "(200g + 10g olio)"
    if (!/olio/.test(nome)) {
      for (const [, dentro] of voce.matchAll(/\(([^)]*)\)/g)) {
        pezzi.push(...dentro.split("+").map((parte) => parte.trim()).filter((parte) => /\d.*olio/.test(parte)));
      }
    }
    for (const pezzo of pezzi.filter(Boolean)) {
      const solo = senzaParentesi(pezzo);
      const alimento = ALIMENTI.find(([parole]) => parole.test(solo));
      if (alimento) aggiungi(alimento, pezzo);
      else if (/\p{L}{3}/u.test(solo) && !TRASCURABILI.test(solo)) somma.sconosciuti.push(solo);
      // "conditi" e "ripassati" vuol dire con un po' d'olio
      if (/condit|ripassat|spadellat/.test(solo)) somma.grassi += 8;
    }
  }
  return somma;
}

// Adatta la somma alle calorie e proteine scritte
function adatta(somma, kcal, proteine, sconosciuti) {
  const daCibi = 9 * somma.grassi + 4 * somma.carboidrati;
  if (kcal == null || proteine == null || !daCibi) return somma;
  const daCoprire = Math.max(kcal - 4 * proteine, 0);
  // C'è un cibo che non conosco: quello che manca lo divido a metà tra grassi e carboidrati
  if (sconosciuti && daCoprire > daCibi) {
    const resto = daCoprire - daCibi;
    return { grassi: somma.grassi + resto / 18, carboidrati: somma.carboidrati + resto / 8 };
  }
  const quanto = daCoprire / daCibi;
  return { grassi: somma.grassi * quanto, carboidrati: somma.carboidrati * quanto };
}

function stimaPasto(pasto) {
  if (!pasto.stimati && pasto.grassi != null && pasto.carboidrati != null) return pasto;
  if (pasto.kcal === 0) return { grassi: 0, carboidrati: 0 };
  const somma = sommaCibi(pasto.cibi || "");
  if (!somma.riconosciuti) return null;
  return adatta(somma, pasto.kcal, pasto.proteine, somma.sconosciuti.length > 0);
}

// Restituisce una copia del giorno con le stime, oppure null se non si può stimare.
// I valori scritti da te non cambiano.
function stimaGiorno(giorno) {
  const { totali, pasti } = giorno;
  const scritti = !totali.stimati && (totali.grassi != null || totali.carboidrati != null);
  if (!pasti.length || scritti) return null;

  const stime = pasti.map(stimaPasto);
  const somma = (campo, elenco) => elenco.reduce((s, x) => s + ((x && x[campo]) || 0), 0);
  // Un pasto senza cibi va bene solo se gli altri coprono quasi tutta la giornata
  if (stime.includes(null) && !(totali.kcal && somma("kcal", pasti.filter((p, i) => stime[i])) >= totali.kcal * 0.8)) return null;

  // Senza il totale delle calorie non so se i pasti scritti sono tutti
  if (!totali.kcal && pasti.length < 3) return null;

  let totale = { grassi: somma("grassi", stime), carboidrati: somma("carboidrati", stime) };
  if (totali.kcal) {
    const complete = pasti.every((p) => p.kcal != null);
    const deiPasti = somma("kcal", pasti);
    if (complete && deiPasti < totali.kcal * 0.8) return null; // manca un pezzo di giornata
    // I pasti non arrivano proprio al totale scritto: mi regolo sul totale
    if (!complete || Math.abs(deiPasti - totali.kcal) > totali.kcal * 0.03) {
      totale = adatta(totale, totali.kcal, totali.proteine, false);
    }
  }
  const scrivi = (dove, stima) => ({
    ...dove, grassi: Math.round(stima.grassi), carboidrati: Math.round(stima.carboidrati), stimati: true,
  });
  return {
    ...giorno,
    pasti: pasti.map((p, i) => (!stime[i] || stime[i] === p ? p : scrivi(p, stime[i]))),
    totali: scrivi(totali, totale),
  };
}
