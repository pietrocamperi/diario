// Il "lettore" del riassunto: prende il testo incollato e ne ricava dati ordinati.
// Regole fisse, nessuna intelligenza artificiale.
// Se qualcosa non è chiaro, avvisa e lascia il valore vuoto: non inventa.
// Usa la funzione leggiNumero, che si trova in app.js.

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

// I pasti si riconoscono dalla parola, non dall'emoji
const NOME_PASTO = /^(colazione|pranzo|merenda|cena|dopo[\s-]?cena|pre[\s-]?workout|post[\s-]?workout|spuntino|(?:festa|aperitivo|brunch|pasto\s*\d+)(?=\s*:))(?![a-zà-ù])/i;

// Le calorie bruciate con l'attività non fanno parte del diario: le salto, ovunque siano scritte
const BRUCIATE = /\|?\s*(?:🔥\s*)?(?:~?\s*[\d.,]+\s*(?:kcal|calorie)\s+bruciate|(?:(?:calorie|kcal)\s+|🔥\s*)bruciate|bruciate\s*\(attivit)[^|\n]*/giu;

// Toglie dall'inizio della riga spazi e caratteri invisibili, e gli asterischi del grassetto
function pulisciRiga(riga) {
  return riga
    .replace(/\*/g, "")
    .replace(BRUCIATE, "")
    .replace(/^[\s­​-‏‪-‮⁠-⁤﻿️]+/, "")
    .trim();
}

// Di che valore parla questo pezzo di riga?
function tipoValore(pezzo) {
  if (/kcal/i.test(pezzo)) return "kcal";
  if (/🥩|proteine|\bpro\b|\dg?\s*pro\b/i.test(pezzo)) return "proteine";
  if (/🌾|fibre/i.test(pezzo)) return "fibre";
  if (/🥑|\bgrassi\b/i.test(pezzo)) return "grassi";
  if (/🍞|\bcarbo/i.test(pezzo)) return "carboidrati";
  return null;
}

// Estrae il numero da un pezzo come "~1.000 kcal" o "🥩 ~18g PRO"
function estraiValore(pezzo, dove, avvisi) {
  if (/\d\s*(kcal|g)?\s*[-–—]\s*~?\s*\d/i.test(pezzo)) {
    avvisi.push(`${dove}: "${pezzo}" è un intervallo. Lo lascio vuoto, scegli tu il numero con "Correggi".`);
    return null;
  }
  const numeri = pezzo.match(/\d+(?:[.,]\d+)*/g) || [];
  const numero = numeri.length === 1 ? leggiNumero(numeri[0]) : NaN;
  if (Number.isNaN(numero)) {
    avvisi.push(`${dove}: non capisco "${pezzo}". Lo lascio vuoto.`);
    return null;
  }
  return numero;
}

// Cerca una data come "13 DICEMBRE" o "13/12"
function cercaData(riga) {
  const scritta = riga.match(new RegExp(`(\\d{1,2})[°º]?\\s+(${MESI.join("|")})(?:\\s+(\\d{4}))?`, "i"));
  if (scritta) {
    return { g: Number(scritta[1]), m: MESI.indexOf(scritta[2].toLowerCase()) + 1, a: scritta[3] };
  }
  const cifre = riga.match(/^[^\p{L}\p{N}]*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*:?$/u);
  return cifre ? { g: Number(cifre[1]), m: Number(cifre[2]), a: cifre[3] } : null;
}

// Trasforma la data nella forma anno-mese-giorno.
// Senza anno uso quello in corso, o quello prima se la data sarebbe nel futuro.
function componiData({ g, m, a }) {
  const adesso = new Date();
  let anno = a ? Number(a) : adesso.getFullYear();
  if (!a && new Date(anno, m - 1, g) > adesso) anno -= 1;
  const controllo = new Date(anno, m - 1, g);
  if (controllo.getMonth() !== m - 1 || controllo.getDate() !== g) return null; // es. 31 febbraio
  return `${anno}-${String(m).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
}

function leggiPasto(riga, avvisi) {
  const duePunti = riga.indexOf(":");
  const pasto = {
    nome: riga.slice(0, duePunti).trim(),
    cibi: "", kcal: null, proteine: null, grassi: null, carboidrati: null, fibre: null,
  };
  const pezzi = riga.slice(duePunti + 1).split("|").map((p) => p.trim()).filter(Boolean);
  pezzi.forEach((pezzo, posizione) => {
    // Il primo pezzo sono i cibi, a meno che sia solo un numero con le kcal
    const soloValore = /^~?\s*[\d.,]+\s*kcal$/i.test(pezzo);
    const tipo = posizione === 0 && !soloValore ? null : tipoValore(pezzo);
    if (tipo) pasto[tipo] = estraiValore(pezzo, pasto.nome, avvisi);
    else pasto.cibi += (pasto.cibi ? " | " : "") + pezzo;
  });
  return pasto;
}

// Controlla che la somma dei pasti coincida con il totale. Non corregge nulla.
function controllaSomme(pasti, totali, avvisi) {
  const nomi = { kcal: "Calorie", proteine: "Proteine", grassi: "Grassi", carboidrati: "Carboidrati", fibre: "Fibre" };
  for (const campo in nomi) {
    // Se manca un valore non posso fare il confronto
    if (totali[campo] === null || !pasti.length || pasti.some((p) => p[campo] === null)) continue;
    const somma = Math.round(pasti.reduce((s, p) => s + p[campo], 0) * 10) / 10;
    if (Math.abs(somma - totali[campo]) > 0.5) {
      avvisi.push(`${nomi[campo]}: i pasti fanno ${somma}, il totale scritto è ${totali[campo]}.`);
    }
  }
}

// ---------- Riconoscere i cibi ----------
// Elenchi di parole: a sinistra il nome mostrato, a destra le parole cercate.
// Servono solo a contare: aggiungere un cibo qui non cambia i giorni salvati.
// Le parole si confrontano senza accenti e in minuscolo.

// Vale la prima riga che corrisponde: "torta al cioccolato" è una torta
const DOLCI = [
  ["Torte e crostate", /\btort[ae]\b|\btortin[ae]\b|\btarte\b|crostat|plumcake|muffin|pancake|sbrisolon|strudel|crepe|waffle/],
  ["Marmellata di pesche", /(marmellat|confettur|composta)(?![^+]*fragol)[^+]*pesc(a|he)\b/],
  ["Marmellata, altri gusti", /(marmellat|confettur|composta)(?![^+]*fragol)[^+]*(albicocc|mirtill|lampon|\bmore\b|aranc|agrum|limon|cilieg|amaren|prugn|susin|\bfic(o|hi)\b|frutti di bosco|castagn|\bmel[ae]\b|\bper[ae]\b)/],
  // Se il gusto non è scritto, è di fragole
  ["Marmellata di fragole", /marmellat|confettur|composta di/],
  ["Crema al cacao o nocciole", /nutella|\bcrem[ae]\b(?!.*arachid)[\w\s]{0,12}(nocciol|cioccolat|lotus|pistacch)|\bcrem[ae]\b(?!.*arachid)[\w\s]*cacao/],
  ["Biscotti", /\bbiscott(o|i|ini)\b|gocciole|pan di stelle|\boreo\b|\bwafer\b|\bcookies?\b/],
  ["Merendine e snack", /merendin|\bkinder\b|reese|\bnuts?\b|snickers|\bmars\b|\btwix\b|\bbounty\b|brownie/],
  ["Brioche e cornetti", /brioche|\bcornett[oi]\b|croissant|bombolon|krapfen|ciambell/],
  ["Dessert", /tiramisu|cheesecake|\bbudin[oi]\b|pasticcin|cannol[oi] sicilian|meringat|meringh|rissole|panna cotta|profiterol|bigne|mousse|^dolce\b/],
  ["Panettone e pandoro", /panetton|pandor|colomba/],
  ["Gelato", /\bgelat[oi]\b|sorbett|ghiacciol|granita/],
  ["Torrone e caramelle", /torron|\bcaramell[ae]\b|liquirizi|marshmallow/],
  ["Cioccolato", /cioccolat/],
];
const FRUTTA = [
  ["Mirtilli", /mirtill/], ["Lamponi", /lampon/], ["More", /\bmore\b/], ["Fragole", /fragol/], ["Frutti di bosco", /frutti di bosco/],
  ["Mela", /\bmel[ae]\b/], ["Pera", /\bper[ae]\b|\bnashi?\b/], ["Banana", /\bbanan[ae]\b/], ["Kiwi", /\bkiwi\b/],
  ["Arancia", /\baranc(ia|e)\b/], ["Mandarini e clementine", /mandarin|clementin/], ["Uva", /\buva\b/],
  ["Pesca", /\bpesc(a|he)\b/], ["Albicocche", /albicocc/], ["Prugne e susine", /prugn|susin/], ["Ciliegie", /cilieg/],
  ["Melone", /\bmelon[ei]\b/], ["Anguria", /anguria/], ["Ananas", /ananas/], ["Mango", /\bmango\b/], ["Papaya", /papaya/],
  ["Melagrana", /melagran|melogran/], ["Fichi", /\bfic(o|hi)\b/], ["Cachi", /\bcac(o|hi)\b/], ["Pompelmo", /pompelm/],
  ["Datteri", /datter/], ["Cocco", /\bcocco\b/],
];
// Solo se nella voce non c'è il nome di un frutto
const FRUTTA_GENERICA = [["Macedonia e frutta mista", /\bfrutta\b(?! secca)|macedonia/]];
const PROTEICI = [
  ["Pollo", /\bpollo\b/], ["Tacchino", /tacchin/],
  ["Manzo e carne rossa", /manzo|bovin|bistecc|carne rossa|fassona|macinat|roast ?beef|spezzatin|\bhamburger\b(?!.*(pollo|tacchin))/],
  ["Vitello", /vitell/], ["Maiale", /maiale|\blonz[ao]\b|salsicci|wurstel|porchett/],
  ["Prosciutto", /prosciutt/], ["Bresaola", /bresaol/], ["Altri salumi", /salame|\bsalumi\b|mortadell|\bspeck\b|affettat|pancett/],
  ["Polpette e ragù", /polpett|\bragu\b/], ["Altra carne", /\bcarne\b(?! (rossa|di|bovin))|agnell|conigli|(?<!pollo |tacchino |maiale )\barrosto\b(?!.*(pollo|tacchin|maiale))|fettin[ae] impanat|spiedin|roladin/],
  ["Salmone", /salmon/], ["Tonno", /\btonno\b/], ["Orata e branzino", /\borat[ae]\b|branzin/],
  ["Platessa, merluzzo e sogliola", /merluzz|platess|nasello|sogliol/],
  ["Altro pesce", /\bpesce\b|sgombr|cefal|sardin|acciug|alici|trota|fritto misto|sashimi|sushi/],
  ["Gamberi e molluschi", /gamber|calamar|polpo|cozze|vongol|seppi/],
  ["Uova", /\buov[ao]\b|album|frittata|omelette/], ["Yogurt", /yogurt|skyr|kefir/],
  ["Fiocchi di latte", /fiocchi di latte/], ["Ricotta", /ricotta/], ["Mozzarella e burrata", /mozzarell|burrat/],
  ["Grana e pecorino", /\bgrana\b|parmigian|pecorin/],
  ["Altri formaggi", /formagg|stracchin|\bfeta\b|philadelphia|spalmabil\w* (?!.*arachid)|^spalmabile$|fontin|fondut|sottilett|provol|scamorz|gorgonzol|caprin/],
  ["Legumi", /\bceci\b|lenticch|\bfagioli\b|cannellin|piselli|edamame|hummus|\bfave\b|\blegumi\b/],
  ["Tofu e simili", /\btofu\b|tempeh|seitan/],
  ["Proteine in polvere e barrette", /\bwhey\b|^proteine|proteine in polvere|barrett\w* proteic|latte proteic|\brtd\b/],
];
const FONTI_CARBO = [
  ["Pasta", /\bpasta\b|spaghett|\bpenne\b|fusilli|farfalle|rigaton|lasagn|cannellon|raviol|tortellin|maccheron|tagliatell|linguin|orecchiett|trofie|strozzapret|noodles/],
  ["Riso", /\briso\b|risott|basmati|\bpoke\b|sushi/],
  ["Pane", /\bpane\b|panin[oi]|\btoast\b|pan bauletto|pan carr|rosett|pagnott|baguette|bruschett/],
  ["Patate", /\bpatat[ae]\b|patatin|\bpure\b/], ["Gnocchi", /gnocch/], ["Avena", /\bavena\b|porridge/],
  ["Granola e cereali", /cereali|weetabix|muesli|granola|corn ?flakes/], ["Fette biscottate", /fett[ae] biscottat/],
  ["Gallette", /gallett/], ["Cracker e grissini", /cracker|grissin|tarall/],
  ["Pizza", /\bpizz[ae]\b|^[\d\s]*(fett[ae] )?(di )?margherita\b|^(fetta )?salsiccia e patatine/], ["Focaccia", /focacc|sfincion/],
  ["Piadina", /piadin|gran ?piad|tortilla|\bwrap\b/], ["Torta salata", /torta salata|quiche/],
  ["Farro, orzo e simili", /\bfarro\b|\borzo\b|cous ?cous|bulgur|quinoa|grano saraceno/],
  ["Polenta", /polenta/], ["Mais e popcorn", /\bmais\b|popcorn/],
];
const FONTI_GRASSI = [
  ["Burro d'arachidi", /(burro|crema|spalmabil\w*)\b[^+]*arachid/],
  ["Olio d'oliva", /\bolio\b(?![^+]*(arachid|semi))|\bolio (evo|extra)/], ["Olio d'arachidi o di semi", /\bolio (d'|di |d )?(arachid|semi)/],
  ["Avocado", /avocad/], ["Mandorle", /mandorl/], ["Noci", /\bnoci\b(?! pecan)/], ["Noci pecan", /pecan/],
  ["Nocciole, pistacchi e anacardi", /^[\d\s]*\w*\s?(nocciole|pistacch|anacard)|frutta secca/], ["Semi", /semi di (chia|lino|zucca|girasole|sesamo)/],
  ["Burro", /\bburro\b(?![^+]*arachid)/], ["Panna e besciamella", /\bpanna\b(?! cotta)|besciamell/],
  ["Maionese", /maiones/], ["Olive e pesto", /\bolive\b|\bpesto\b/],
];
const VERDURE = [
  ["Pomodori", /pomodor|passata|\bsugo\b/], ["Fagiolini", /fagiolin/], ["Spinaci", /spinac/], ["Zucchine", /zucchin/],
  ["Carote", /carot/], ["Insalata", /\binsalat[ae]\b(?! russa)|lattug|rucola|radicchi|valerian|scarola/], ["Peperoni", /peperon(i|e|ata)\b/],
  ["Melanzane", /melanzan/], ["Broccoli e cavoli", /broccol|cavol|\bverza\b/], ["Funghi", /fungh|champignon/], ["Zucca", /(?<!fiori di |semi di )\bzucca\b/],
  ["Carciofi", /carciof/], ["Finocchi", /finocch/], ["Asparagi", /asparag/], ["Cetrioli", /cetriol/],
  ["Porri e cipolle", /\bporr[oi]\b|cipoll/], ["Bietole e cicoria", /bietol|cicori|\bcoste\b/], ["Minestrone e zuppe", /minestr|vellutat|\bzuppa (?!.*noodles)/],
  ["Verdura mista", /\bverdur[ae]\b/],
];
const ALTRI_CIBI = [
  ["Cappuccino", /cappuccin/], ["Latte", /(?<!fiocchi di )\blatte\b(?! proteic)/], ["Miele", /\bmiele\b/], ["Caffè", /\bcaffe\b|espresso/], ["Tè e tisane", /\bte\b|tisan|camomill/],
  ["Salsa di soia", /\bsoia\b/], ["Ketchup e altre salse", /ketchup|senape|\bsals[ae]\b(?! di soia)/], ["Bibite zero", /\bzero\b|(cola|pepsi)\b.*\b0\b|pepsi 0/],
  ["Alcolici", /\bvino\b|\bbirra\b|spritz|\balcol\b|\bdrink\b|cocktail|prosecco/], ["Zucchero", /\bzucchero\b/],
];

// Espressioni che ingannano: si tolgono prima di cercare
const semplifica = (testo) => testo.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'")
  .replace(/\(stimato\)/g, "")
  .replace(/\bpasta d(?:'|i )arachid/g, "burro d'arachid")
  .replace(/\b(yogurt(?: greco)?) (?:a|al|alla|alle|ai|agli|gusto) \w+/g, "$1")
  .replace(/\b(latte|aceto|gallett[ae]|farina|bevanda) di (?:riso|avena|mais|patate|mandorla|cocco|soia|mele)\b/g, "$1")
  .replace(/all'uovo\b|\buov[ao] di (?:pasqua|cioccolato)|\bpasta (?:sfoglia|frolla)\b/g, "")
  .replace(/(tonno|sgombro|acciughe)[^+(]* (?:all'|sott'|con )olio(?: d'oliva| di semi)?/g, "$1")
  .replace(/salsa curry mango/g, "salsa curry").replace(/salsa mango/g, "salsa")
  .replace(/burro e salvia/g, "burro").replace(/\bragu di carne/g, "ragu").replace(/\bsalse \([^)]*\)/g, "salse");
const NON_FRUTTA = /marmellat|confettur|composta|salsa|\bsucco\b|sciropp|aceto|gelatin/;

// Divide i cibi di un pasto su "+", ";", "|" e virgole, ma non dentro le parentesi né in "1,5"
const vociPasto = (cibi) => cibi.split(/(?:\+|;|\||,(?!\d))(?![^()]*\))/)
  .map(semplifica).map((voce) => voce.trim()).filter(Boolean);

// I gruppi in cui si cerca il cibo più frequente
const GRUPPI = { proteici: PROTEICI, carboidrati: FONTI_CARBO, grassi: FONTI_GRASSI, verdure: VERDURE, altri: ALTRI_CIBI };

// Che cosa c'è in una voce come "pane e marmellata di fragole (20g)"
function riconosci(voce) {
  // Dolce: ne vale uno per voce. La torta salata non è un dolce
  const dolce = DOLCI.find(([, parole]) => parole.test(voce.replace(/\btort[ae] salat[ae][^+]*/g, "")));
  const tutti = (elenco) => elenco.filter(([, parole]) => parole.test(voce)).map(([nome]) => nome);
  let frutta = [];
  if (!dolce && !NON_FRUTTA.test(voce)) {
    // "fruttino mela e banana" è un fruttino solo; "mirtilli e uva" sono due frutti
    if (/fruttin[oi]|frullat[oi] melinda/.test(voce)) frutta = ["Fruttini"];
    else frutta = tutti(FRUTTA);
    if (!frutta.length) frutta = tutti(FRUTTA_GENERICA);
  }
  // "torta di ricotta" è solo un dolce; in "pane e nutella" conta anche il pane
  const insieme = !dolce || / (e|con) /.test(voce);
  const gruppi = {};
  for (const nome in GRUPPI) gruppi[nome] = insieme || (nome === "grassi" && /arachid/.test(voce)) ? tutti(GRUPPI[nome]) : [];
  return { dolci: dolce ? [dolce[0]] : [], frutta, gruppi };
}

// Riconoscere i cibi è il lavoro più lungo della pagina Andamento: ogni pasto si legge una volta sola
const giaRiconosciuti = new Map();
function cibiDi(cibi) {
  if (!giaRiconosciuti.has(cibi)) giaRiconosciuti.set(cibi, vociPasto(cibi).map(riconosci));
  return giaRiconosciuti.get(cibi);
}

// Conta i cibi dei giorni ricevuti. Guarda solo i giorni in cui i cibi sono scritti.
// Un giorno incompleto senza frutta non conta come "senza": il resto della giornata non si sa ancora.
function contaCibi(giorni) {
  const conta = { giorni: 0, pasti: 0 };
  for (const nome in GRUPPI) conta[nome] = {};
  for (const tipo of ["dolci", "frutta"]) conta[tipo] = { volte: 0, giorni: 0, senza: 0, voci: {} };
  const piuUno = (dove, nome) => { dove[nome] = (dove[nome] || 0) + 1; };

  for (const giorno of giorni) {
    const pasti = giorno.pasti.filter((pasto) => pasto.cibi);
    if (!pasti.length) continue;
    conta.giorni++;
    const oggi = { dolci: 0, frutta: 0 };
    for (const pasto of pasti) {
      conta.pasti++;
      const nelPasto = {};
      for (const nome in GRUPPI) nelPasto[nome] = new Set();
      for (const trovati of cibiDi(pasto.cibi)) {
        for (const tipo in oggi) {
          oggi[tipo] += trovati[tipo].length;
          for (const nome of trovati[tipo]) piuUno(conta[tipo].voci, nome);
        }
        for (const nome in GRUPPI) for (const cibo of trovati.gruppi[nome]) nelPasto[nome].add(cibo);
      }
      // Una volta per pasto, anche se il cibo è scritto due volte
      for (const nome in GRUPPI) for (const cibo of nelPasto[nome]) piuUno(conta[nome], cibo);
    }
    for (const tipo in oggi) {
      conta[tipo].volte += oggi[tipo];
      if (oggi[tipo]) conta[tipo].giorni++;
      else if (!giorno.parziale) conta[tipo].senza++;
    }
  }
  return conta;
}

// ---------- Lettura del riassunto ----------

function leggiRiassunto(testo) {
  const avvisi = [];
  const pasti = [];
  const totali = { kcal: null, proteine: null, grassi: null, carboidrati: null, fibre: null };
  const date = [];

  for (const originale of testo.split("\n")) {
    const riga = pulisciRiga(originale);
    if (!riga) continue;
    // La stessa riga senza emoji e simboli iniziali
    const senzaSimboli = riga.replace(/^[^\p{L}\p{N}]+/u, "");

    if (NOME_PASTO.test(senzaSimboli) && senzaSimboli.includes(":")) {
      pasti.push(leggiPasto(senzaSimboli, avvisi));
    } else if (/^totale/i.test(senzaSimboli) || /^(🥩|🌾|🥑|🍞|proteine|fibre|grassi|carbo)/iu.test(riga)) {
      // Riga dei totali: tolgo l'intestazione "Totale Giorno:" e leggo i pezzi
      const valori = riga.replace(/^.*?totale(\s+giorno)?\s*:/i, "");
      for (const pezzo of valori.split("|").map((p) => p.trim()).filter(Boolean)) {
        const tipo = tipoValore(pezzo);
        if (tipo) totali[tipo] = estraiValore(pezzo, "Totale", avvisi);
        else avvisi.push(`Totale: non capisco "${pezzo}".`);
      }
    } else if (!riga.includes("|") && cercaData(riga)) {
      date.push(cercaData(riga));
    } else {
      avvisi.push(`Riga non letta: "${riga}"`);
    }
  }

  if (date.length > 1) avvisi.push("Ci sono più date: incolla un giorno alla volta.");
  const data = date.length ? componiData(date[0]) : null;
  if (!data) avvisi.push("Data non trovata o non valida: controllala qui sopra.");
  if (!pasti.length && Object.values(totali).every((v) => v === null)) {
    avvisi.push("Non ho letto né pasti né totali: non salvare, controlla il testo.");
  }
  controllaSomme(pasti, totali, avvisi);

  return { giorno: { data, pasti, totali }, avvisi };
}
