// Le regole della valutazione: qui si fanno solo i conti, non si disegna e non si salva niente.
// Nessuna intelligenza artificiale: ogni voto nasce da una regola scritta qui sotto.
//
// DA DOVE VENGONO I NUMERI
// - LARN (SINU), adulti: carboidrati 45-60% e grassi 20-35% delle calorie, fibre almeno 25 g
//   e 12,6-16,7 g ogni 1000 kcal, proteine 0,9 g per kg di peso.
// - Porzioni e frequenze (tabella Smartfood-IEO da LARN e linee guida CREA): verdura 200 g a porzione,
//   frutta 150 g, 2-3 porzioni al giorno; legumi e pesce 3-4 volte a settimana, uova 2-4,
//   carne rossa al massimo 1, salumi il meno possibile, dolci ogni tanto.
// - OMS: almeno 400 g al giorno tra frutta e verdura, zuccheri aggiunti sotto il 10% delle calorie.
// Le curve dei voti e i pesi di ogni voce sono una scelta di questa app.

// ---------- Aiutanti ----------

// Trasforma una misura in un voto da 0 a 100, seguendo una linea spezzata: [[misura, voto], ...]
function scala(x, punti) {
  if (x <= punti[0][0]) return punti[0][1];
  for (let i = 1; i < punti.length; i++) {
    const [[x0, y0], [x1, y1]] = [punti[i - 1], punti[i]];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return punti[punti.length - 1][1];
}

const mediaDi = (numeri) => (numeri.length ? numeri.reduce((somma, n) => somma + n, 0) / numeri.length : null);
function mediana(numeri) {
  const ordinati = [...numeri].sort((a, b) => a - b);
  const meta = ordinati.length >> 1;
  return ordinati.length % 2 ? ordinati[meta] : (ordinati[meta - 1] + ordinati[meta]) / 2;
}
const piuUsati = (conta) => Object.entries(conta).sort((a, b) => b[1] - a[1]).map(([nome]) => nome);

// ---------- Che cosa c'è in un pasto ----------

// I nomi sono quelli degli elenchi di parser.js
const PESCE = ["Salmone", "Tonno", "Orata e branzino", "Platessa, merluzzo e sogliola", "Altro pesce", "Gamberi e molluschi"];
const CARNE_BIANCA = ["Pollo", "Tacchino"];
const CARNE_ROSSA = ["Manzo e carne rossa", "Vitello", "Maiale", "Polpette e ragù", "Altra carne"];
const SALUMI = ["Prosciutto", "Bresaola", "Altri salumi"];
const LEGUMI = ["Legumi", "Tofu e simili"];
const LATTICINI = ["Yogurt", "Fiocchi di latte", "Ricotta", "Mozzarella e burrata", "Grana e pecorino", "Altri formaggi", "Latte", "Cappuccino"];
const GRASSI_BUONI = ["Burro d'arachidi", "Olio d'oliva", "Avocado", "Mandorle", "Noci", "Noci pecan", "Nocciole, pistacchi e anacardi", "Semi", "Olive e pesto"];
const FRUTTA_A_GUSCIO = ["Mandorle", "Noci", "Noci pecan", "Nocciole, pistacchi e anacardi", "Semi"];
const GRASSI_DA_LIMITARE = ["Burro", "Panna e besciamella", "Maionese"];
const CEREALI = ["Pasta", "Riso", "Pane", "Avena", "Granola e cereali", "Fette biscottate", "Cracker e grissini", "Piadina", "Farro, orzo e simili"];

const INTEGRALE = /integral|\bfarro\b|\borzo\b|\bavena\b|porridge|weetabix|quinoa|segale|grano saraceno|bulgur/;
const CARNE_LAVORATA = /salsicc|wurstel|salame|mortadell|pancett|\bspeck\b/;
const RICCO = /pizz|focacc|sfincion|tort[ae] salat|quiche|vulvan|vol.?au.?vent|\bfritt[oiae]\b|impanat|patatin|kebab|noodles|insalata russa|mc ?donald|besciamell|\bpanna\b(?! cotta)|^[\d\s]*(fett[ae] )?margherita\b/;
const UN_ASSAGGIO = /\bmorso\b|\bassaggi\w*/;
const BIBITA_DOLCE = /\bsucco\b(?! di limone)|aranciat|\bte freddo|(coca|pepsi|\bcola\b)(?!.*(zero|\b0\b))/;
const PROTEINE_DENTRO = /pizz|lasagn|cannellon|tortellin|ravioli|cappellett|parmigiana|torta salata|quiche|fonduta/; // ripieni e condimenti con carne o formaggio
const NON_FATTO = /non fatt|saltat[oa]\b/i;

// Divide "pollo con spinaci (150g)" nei suoi cibi
const pezziVoce = (voce) => voce.split(/(?:,(?!\d)| con | e )(?![^()]*\))/).map((pezzo) => pezzo.trim()).filter(Boolean);
const rigaAlimento = (pezzo) => {
  const solo = pezzo.replace(/\([^)]*\)/g, " ").trim();
  return PIATTI.find(([parole]) => parole.test(solo)) || ALIMENTI.find(([parole]) => parole.test(solo));
};

// Quanti grammi di quel cibo ci sono nella voce, anche quando i grammi sono scritti in fondo
function grammiIn(voce, pezzi, posto, normale) {
  if (/\d/.test(pezzi[posto])) return quantiGrammi(pezzi[posto], normale);
  if (posto === 0 && /\d/.test(voce)) return quantiGrammi(voce, normale);
  return quantiGrammi(pezzi[posto], normale);
}

// Somma i grammi dei cibi trovati. "Mirtilli e uva (200g)" sono 200 grammi in tutto, non 200 a testa
function sommaGrammi(voce, pezzi, posti, quanti) {
  const numeri = posti.filter((posto) => /\d/.test(pezzi[posto])).length;
  if (posti.length > 1 && numeri === 1 && (voce.match(/\d+ ?g\b/g) || []).length === 1) return quanti(posti.find((posto) => /\d/.test(pezzi[posto])));
  return posti.reduce((somma, posto) => somma + quanti(posto), 0);
}

const pastiGuardati = new Map(); // ogni pasto si studia una volta sola: è il lavoro più lungo
function guardaCibi(cibi) {
  if (!pastiGuardati.has(cibi)) pastiGuardati.set(cibi, studiaCibi(cibi));
  return pastiGuardati.get(cibi);
}

function studiaCibi(cibi) {
  const p = {
    noti: 0, verdura: 0, frutta: 0, verdure: [], frutti: [], vegetali: [], proteici: [], cereali: [],
    pesce: false, legumi: false, bianca: false, rossa: false, salumi: false, uova: 0, latticini: false, guscio: false,
    carboidrati: false, ricco: false, proteine: false, integrali: 0, raffinati: {}, buoni: false, limitare: false, dolci: {}, kcalDolci: 0,
  };
  const riconosciuti = cibiDi(cibi);
  vociPasto(cibi).forEach((scritta, i) => {
    const { dolci, frutta, gruppi } = riconosciuti[i];
    const voce = perStima(scritta);
    const pezzi = pezziVoce(voce);
    const ricco = RICCO.test(voce) && !dolci.length;
    const ha = (elenco, dove) => dove.some((nome) => elenco.includes(nome));
    if (dolci.length || frutta.length || ricco || Object.values(gruppi).some((nomi) => nomi.length)) p.noti++;

    if (ha(PESCE, gruppi.proteici)) p.pesce = true;
    if (ha(LEGUMI, gruppi.proteici)) p.legumi = true;
    if (ha(CARNE_BIANCA, gruppi.proteici)) p.bianca = true;
    if (ha(SALUMI, gruppi.proteici) || CARNE_LAVORATA.test(voce)) p.salumi = true;
    else if (ha(CARNE_ROSSA, gruppi.proteici)) p.rossa = true;
    if (gruppi.proteici.includes("Uova")) {
      const quante = voce.match(/(\d+) uov/) || voce.match(/uov[ao][^(]*\((\d)\b(?! ?g)/);
      p.uova += quante ? Math.min(Number(quante[1]), 6) : /\buova\b/.test(voce) ? 2 : 1;
    }
    if (ha(LATTICINI, gruppi.proteici) || ha(LATTICINI, gruppi.altri)) p.latticini = true;
    p.proteici.push(...gruppi.proteici);
    if (PROTEINE_DENTRO.test(voce)) p.proteine = true;

    if (gruppi.carboidrati.length) p.carboidrati = true;
    if (ricco && !UN_ASSAGGIO.test(voce)) p.ricco = true;
    const cereali = gruppi.carboidrati.filter((nome) => CEREALI.includes(nome));
    p.cereali.push(...cereali);
    if (cereali.length && !ricco) {
      if (INTEGRALE.test(voce)) p.integrali++;
      else p.raffinati[cereali[0]] = (p.raffinati[cereali[0]] || 0) + 1;
    }
    if (ha(GRASSI_BUONI, gruppi.grassi)) p.buoni = true;
    if (ha(FRUTTA_A_GUSCIO, gruppi.grassi)) p.guscio = true;
    if (ha(GRASSI_DA_LIMITARE, gruppi.grassi)) p.limitare = true;
    p.vegetali.push(...gruppi.verdure, ...frutta.filter((nome) => nome !== "Fruttini"),
      ...gruppi.grassi.filter((nome) => FRUTTA_A_GUSCIO.includes(nome) || nome === "Avocado"), ...gruppi.proteici.filter((nome) => LEGUMI.includes(nome)),
      ...gruppi.carboidrati.filter((nome) => ["Avena", "Farro, orzo e simili", "Patate", "Mais e popcorn"].includes(nome)));

    // Grammi di verdura. Dentro un piatto (sugo, pizza, torta salata) è un condimento: conta poco
    if (gruppi.verdure.length) {
      const eUnPiatto = ricco || FONTI_CARBO.some(([, parole]) => parole.test(pezzi[0])) || PIATTI.some(([parole]) => parole.test(pezzi[0]));
      const posti = new Set(VERDURE.filter(([nome]) => gruppi.verdure.includes(nome)).map(([, parole]) => pezzi.findIndex((pezzo) => parole.test(pezzo))));
      p.verdura += sommaGrammi(voce, pezzi, [...posti].filter((posto) => posto >= 0), (posto) => {
        const carne = PROTEICI.some(([, parole]) => parole.test(pezzi[posto])); // "pollo in sugo (150g)": i grammi sono del pollo
        return eUnPiatto ? Math.min(posto > 0 && /\d/.test(pezzi[posto]) ? quantiGrammi(pezzi[posto], 60) : 60, ricco ? 40 : 100)
          : carne ? 60 : Math.min(grammiIn(voce, pezzi, posto, 160), / ?g\b/.test(voce) ? 500 : 300);
      });
      p.verdure.push(...gruppi.verdure);
    }
    if (frutta.length) {
      const elenco = [...FRUTTA, ...FRUTTA_GENERICA, ["Fruttini", /fruttin|frullat/]].filter(([nome]) => frutta.includes(nome));
      const posti = new Set(elenco.map(([, parole]) => pezzi.findIndex((pezzo) => parole.test(pezzo))));
      p.frutta += sommaGrammi(voce, pezzi, [...posti].filter((posto) => posto >= 0), (posto) => {
        const riga = rigaAlimento(pezzi[posto]);
        const normale = riga && riga[3] >= 30 ? riga[3] : 130;
        let grammi = grammiIn(voce, pezzi, posto, normale);
        if (grammi < 30 && normale > 70) grammi = normale; // "banana e miele (7g)": i grammi sono del miele
        return Math.min(grammi, 500) * (frutta[0] === "Fruttini" ? 0.6 : 1); // la frutta frullata vale un po' meno
      });
      p.frutti.push(...frutta);
    }

    // Calorie di dolci e zuccheri aggiunti. Il fondente molto amaro ha poco zucchero: conta un quarto
    const zuccheri = [];
    if (dolci.length) zuccheri.push([dolci[0].startsWith("Marmellata") ? "Marmellata" : dolci[0], DOLCI.find(([nome]) => nome === dolci[0])[1]]);
    if (/\bmiele\b/.test(voce)) zuccheri.push(["Miele", /\bmiele\b/]);
    if (/\bzucchero\b/.test(voce)) zuccheri.push(["Zucchero", /\bzucchero\b/]);
    for (const [nome, parole] of zuccheri) {
      const posto = Math.max(pezzi.findIndex((pezzo) => parole.test(pezzo)), 0);
      const riga = rigaAlimento(pezzi[posto]) || [null, 15, 55, 40];
      const grammi = Math.min(grammiIn(voce, pezzi, posto, riga[3]), 300);
      const amaro = nome !== "Cioccolato" ? 1 : /(100|9\d|8\d) ?%/.test(voce) ? 0.25 : /fondent/.test(voce) ? 0.6 : 1;
      const kcal = ((9 * riga[1] + 4 * riga[2]) * grammi * amaro) / 100;
      p.kcalDolci += kcal;
      if (amaro > 0.25) p.dolci[nome] = (p.dolci[nome] || 0) + kcal;
    }
    if (BIBITA_DOLCE.test(voce)) {
      p.kcalDolci += 80;
      p.dolci["Bibite e succhi"] = (p.dolci["Bibite e succhi"] || 0) + 80;
    }
  });
  return p;
}

// ---------- Il voto di un pasto ----------

// La faccina e la parola per ogni fascia di voto
const FASCE_PASTO = [[85, "😋", "Ottimo"], [70, "👍", "Buono"], [50, "🔧", "Migliorabile"], [0, "🧩", "Da rivedere"]];
const fascia = (voto, fasce) => fasce.find(([minimo]) => voto >= minimo);

// Colazione e spuntini hanno regole diverse da pranzo e cena
function tipoPasto(nome) {
  const chiave = chiavePasto(nome);
  if (chiave === "colazione") return "colazione";
  return /^(merenda|spuntino|dopo|pre|post)/.test(chiave) ? "spuntino" : "principale";
}

// Restituisce { voto, emoji, parola, frase, bilanciato, sano, cibi }. Senza voto se non si può giudicare: non si inventa.
// "bilanciato" e "sano" valgono 2 (sì), 1 (quasi) o 0 (no).
function valutaPasto(pasto) {
  if (pasto.kcal === 0 || NON_FATTO.test(pasto.cibi)) return { voto: null, emoji: "➖", parola: "Non fatto", frase: "Niente da valutare." };
  if (!pasto.cibi) return { voto: null, emoji: "❔", parola: "Senza voto", frase: "I cibi non sono scritti." };
  const p = guardaCibi(pasto.cibi);
  if (!p.noti) return { voto: null, emoji: "❔", parola: "Senza voto", frase: "Non riconosco i cibi scritti." };

  const tipo = tipoPasto(pasto.nome);
  const bene = [];
  const meglio = [];
  let voto = 100;
  let [sbilancio, rischio] = [0, 0];
  // Il primo numero toglie punti a "bilanciato", il secondo a "sano"
  const togli = (equilibrio, salute, frase) => {
    sbilancio += equilibrio;
    rischio += salute;
    voto -= equilibrio + salute;
    meglio.push([equilibrio + salute, frase]);
  };
  const livello = (punti) => (punti < 10 ? 2 : punti < 22 ? 1 : 0);
  const quotaDolci = pasto.kcal ? p.kcalDolci / pasto.kcal : 0;
  const proteine = p.proteici.length > 0 || p.latticini || p.proteine;
  const dolce = piuUsati(p.dolci)[0];
  const nomeDolce = dolce ? dolce.toLowerCase() : "dolci";

  if (tipo === "principale") {
    if (p.verdura >= 80) bene.push("verdura");
    else if (p.verdura >= 40) togli(8, 8, "poca verdura");
    else togli(18, 12, "manca la verdura");
    if (proteine) bene.push(p.pesce ? "pesce" : p.legumi ? "legumi" : "proteine");
    else togli(24, 0, "manca una fonte di proteine");
    if (p.carboidrati || p.ricco) bene.push("carboidrati");
    else togli(12, 0, "mancano pane, pasta o riso");
    if (p.ricco) togli(6, 12, "piatto ricco, da alternare");
    if (p.salumi) togli(0, 10, "ci sono carni lavorate");
    if (quotaDolci > 0.15) togli(0, 12, `${nomeDolce}: porzione abbondante`);
    if (p.integrali || p.legumi || p.pesce) voto += 5;
  } else if (tipo === "colazione") {
    if (p.carboidrati) bene.push(p.integrali ? "cereali integrali" : "carboidrati");
    else togli(18, 0, "manca pane o cereali");
    if (proteine || p.buoni) bene.push(proteine ? "proteine" : "grassi buoni");
    else togli(20, 0, "manca una fonte di proteine");
    if (p.frutta >= 50) bene.push("frutta");
    if (p.frutta < 50 && !p.integrali) togli(6, 10, "meglio con un frutto o pane integrale");
    if (quotaDolci > 0.28) togli(4, 24, `${nomeDolce}: tanta parte della colazione`);
    else if (quotaDolci > 0.16) togli(0, 12, `un po’ troppo dolce (${nomeDolce})`);
    if (p.salumi) togli(0, 10, "ci sono carni lavorate");
    if (p.integrali && p.frutta >= 50) voto += 5;
  } else {
    if (p.frutta >= 50) bene.push("frutta");
    if (p.guscio || p.buoni) bene.push("grassi buoni");
    if (proteine) bene.push(p.latticini ? "latte o yogurt" : "proteine");
    if (p.frutta < 50 && !p.guscio) togli(8, 10, "meglio con un frutto o frutta secca");
    if (!bene.length) togli(14, 0, "poco nutriente");
    if (quotaDolci > 0.45) togli(10, 24, `${nomeDolce}: quasi tutto lo spuntino`);
    else if (quotaDolci > 0.22) togli(0, 14, `un po’ troppo dolce (${nomeDolce})`);
    if (p.ricco || p.salumi) togli(0, 20, "ricco di sale e grassi");
  }
  voto = Math.round(Math.max(20, Math.min(100, voto)));
  const [, emoji, parola] = fascia(voto, FASCE_PASTO);
  meglio.sort((a, b) => b[0] - a[0]);
  const problemi = meglio.slice(0, 2).map(([, frase]) => frase);
  const frase = problemi.length ? problemi.join(", ") : `c’è quello che serve: ${elenca(bene.slice(0, 3))}`;
  return { voto, emoji, parola, frase: maiuscola(frase) + ".", problemi: problemi.length, bilanciato: livello(sbilancio), sano: livello(rischio), cibi: p };
}

// ---------- I fatti di un giorno ----------

const stimeAlVolo = new Map();
function conMacro(giorno) {
  if (giorno.totali.grassi != null && giorno.totali.carboidrati != null) return giorno.totali;
  const chiave = JSON.stringify([giorno.totali, giorno.pasti]);
  if (!stimeAlVolo.has(chiave)) stimeAlVolo.set(chiave, (stimaGiorno(giorno) || giorno).totali);
  return stimeAlVolo.get(chiave);
}

// Riassume un giorno. "leggibile" vuol dire che i cibi scritti bastano per un giudizio
function fattiGiorno(giorno) {
  const pasti = giorno.pasti.map((pasto) => ({ pasto, esito: valutaPasto(pasto) }));
  const visti = pasti.filter(({ esito }) => esito.cibi);
  const kcal = giorno.totali.kcal ?? sommaPasti(giorno.pasti, "kcal");
  const kcalViste = visti.reduce((somma, { pasto }) => somma + (pasto.kcal || 0), 0);
  const leggibile = !giorno.parziale && visti.length >= 2 &&
    (kcal && kcalViste ? kcalViste >= kcal * 0.7 : visti.length >= 3 || visti.length === giorno.pasti.length);
  const totali = conMacro(giorno);
  const energia = { proteine: 4 * (totali.proteine ?? NaN), grassi: 9 * (totali.grassi ?? NaN), carboidrati: 4 * (totali.carboidrati ?? NaN) };
  const tutta = energia.proteine + energia.grassi + energia.carboidrati;
  return {
    n: numeroGiorno(giorno.data), giorno, pasti, cibi: visti.map(({ esito }) => esito.cibi), leggibile, kcal,
    proteine: giorno.totali.proteine, fibre: giorno.totali.fibre,
    quote: tutta > 0 ? { c: (energia.carboidrati / tutta) * 100, g: (energia.grassi / tutta) * 100, p: (energia.proteine / tutta) * 100 } : null,
    quotaDolci: kcal ? (visti.reduce((somma, { esito }) => somma + esito.cibi.kcalDolci, 0) / kcal) * 100 : null,
  };
}

// ---------- Le voci del giudizio ----------

// Quante calorie mangiavi di solito in quei giorni: la via di mezzo dei 10 giorni prima e dopo.
// Così ogni periodo si confronta con se stesso, anche se nel tempo l'obiettivo è cambiato.
function calorieDiSolito(n, calorie) {
  const vicini = calorie.filter(([altro]) => altro !== n && Math.abs(altro - n) <= 10).map(([, kcal]) => kcal);
  return vicini.length >= 4 ? mediana(vicini) : null;
}

const perCento = (numero) => Math.round(numero) + "%";
const circaIl = (numero) => ([8, 11].includes(Math.round(numero)) ? "Circa l\u2019" : "Circa il ") + perCento(numero);

// Su più giorni contano due cose: la media e quanto spesso ci arrivi. Un giorno ottimo non ne cancella uno scarso
const mediaCostante = (valori, voto) => 0.5 * voto(mediaDi(valori)) + 0.5 * mediaDi(valori.map(voto));
const aSettimana = (volte) => (volte === 0 ? "mai" : volte < 0.75 ? "meno di 1 volta" : quanti(Math.round(volte), "volta", "volte"));
const inMedia = (volte) => (volte === 0 ? "In questo periodo non ce n\u2019è." : `In media ${aSettimana(volte)} a settimana.`);

// Le voci con il loro voto. "equilibrio" risponde a "è bilanciata?", "salute" a "è sana?".
// Una voce senza dati ha voto null e non conta: il suo peso si divide tra le altre.
function vociDelGiudizio(fatti, contesto) {
  const giorni = fatti.length;
  const lungo = giorni >= 4; // con pochi giorni le frequenze settimanali non avrebbero senso
  const cibi = fatti.flatMap((f) => f.cibi);
  const giorniCon = (prova) => fatti.filter((f) => f.cibi.some(prova)).length;
  const settimanale = (volte) => (volte / giorni) * 7;
  const uniti = (campo) => fatti.map((f) => f.cibi.reduce((somma, p) => somma + p[campo], 0));
  const voci = [];
  const voce = (id, gruppo, peso, emoji, nome, voto, frase) =>
    voci.push({ id, gruppo, peso, emoji, nome, voto: voto == null || Number.isNaN(voto) ? null : Math.round(Math.max(0, Math.min(100, voto))), frase });
  const alGiorno = lungo || giorni > 1 ? " al giorno in media" : "";

  // ----- È bilanciata? -----
  const quote = fatti.map((f) => f.quote).filter(Boolean);
  if (quote.length) {
    const [c, g, p] = ["c", "g", "p"].map((campo) => mediaDi(quote.map((q) => q[campo])));
    const votoQuote = ({ c, g, p }) => 0.4 * scala(c, [[25, 0], [35, 45], [42, 88], [45, 100], [60, 100], [68, 60], [80, 20]]) +
      0.4 * scala(g, [[8, 20], [15, 65], [20, 100], [35, 100], [39, 85], [45, 50], [55, 10]]) +
      0.2 * scala(p, [[6, 20], [10, 85], [12, 100], [22, 100], [28, 75], [40, 35]]);
    const fuori = [c < 45 && "pochi carboidrati", c > 60 && "tanti carboidrati", g < 20 && "pochi grassi", g > 35 && "tanti grassi"].filter(Boolean);
    voce("nutrienti", "equilibrio", 18, "⚖️", "Divisione dei nutrienti", 0.5 * votoQuote({ c, g, p }) + 0.5 * mediaDi(quote.map(votoQuote)),
      `${perCento(c)} carboidrati, ${perCento(g)} grassi, ${perCento(p)} proteine. ` +
      (fuori.length ? `${maiuscola(elenca(fuori))}: di solito si sta tra 45-60% e 20-35%.` : "Sono nelle proporzioni consigliate."));
    voci[voci.length - 1].quote = { c, g, p };
  } else voce("nutrienti", "equilibrio", 18, "⚖️", "Divisione dei nutrienti", null, "Mancano grassi e carboidrati.");

  if (!lungo) {
    const GRUPPI_CIBO = { "i cereali": (p) => p.carboidrati, "la verdura": (p) => p.verdura >= 40, "la frutta": (p) => p.frutta >= 50,
      "una fonte di proteine": (p) => p.proteici.length > 0 || p.proteine, "latte o yogurt": (p) => p.latticini, "i grassi buoni": (p) => p.buoni };
    const mancano = Object.keys(GRUPPI_CIBO).filter((nome) => !cibi.some(GRUPPI_CIBO[nome]));
    voce("varieta", "equilibrio", 9, "🌈", "Varietà", scala(6 - mancano.length, [[1, 10], [3, 45], [4, 70], [5, 90], [6, 100]]),
      mancano.length ? `${6 - mancano.length} gruppi di alimenti su 6. Fuori: ${elenca(mancano)}.` : "Ci sono tutti e 6 i gruppi di alimenti.");
  } else {
    // Vegetali diversi in una settimana, in media sulle settimane con abbastanza giorni
    const settimane = {};
    for (const f of fatti) (settimane[lunediDi(f.n)] ||= []).push(f);
    const piene = Object.values(settimane).filter((s) => s.length >= 4);
    const diversi = mediaDi((piene.length ? piene : [fatti]).map((s) =>
      new Set(s.flatMap((f) => f.cibi.flatMap((p) => p.vegetali))).size / Math.sqrt(Math.min(s.length, 7) / 7)));
    voce("varieta", "equilibrio", 9, "🌈", "Varietà", scala(diversi, [[2, 10], [5, 45], [8, 72], [11, 90], [14, 100]]),
      `Circa ${Math.round(diversi)} vegetali diversi a settimana tra verdura, frutta, legumi e frutta secca. ` + (Math.round(diversi) >= 11 ? "Bella varietà." : "Meglio arrivare sopra 11."));
  }

  const scarti = fatti.filter((f) => f.kcal).map((f) => [f.kcal, calorieDiSolito(f.n, contesto.calorie)]).filter(([, solito]) => solito);
  if (scarti.length) {
    const voto = mediaDi(scarti.map(([kcal, solito]) => scala(kcal / solito, [[0.45, 10], [0.7, 55], [0.85, 95], [0.92, 100], [1.1, 100], [1.2, 88], [1.4, 50], [1.8, 15]])));
    const [kcal, solito] = [mediaDi(scarti.map(([k]) => k)), mediaDi(scarti.map(([, s]) => s))];
    voce("calorie", "equilibrio", 6, "🔥", "Calorie", voto, giorni === 1
      ? `${bello(Math.round(kcal))} kcal: ${kcal < solito * 0.85 ? "meno del" : kcal > solito * 1.2 ? "più del" : "in linea con il"} tuo solito di quel periodo (circa ${bello(Math.round(solito / 50) * 50)}).`
      : `${bello(Math.round(kcal))} kcal in media. ${voto >= 85 ? "Giorni regolari, senza grandi sbalzi." : "Ci sono giorni molto diversi tra loro."}`);
  } else voce("calorie", "equilibrio", 6, "🔥", "Calorie", null, "Servono più giorni vicini per un confronto.");

  const conProteine = fatti.filter((f) => f.proteine != null);
  if (conProteine.length && contesto.kg) {
    const perKg = mediaDi(conProteine.map((f) => f.proteine)) / contesto.kg;
    voce("proteine", "equilibrio", 3, "💪", "Quantità di proteine", scala(perKg, [[0.4, 15], [0.7, 60], [0.9, 100], [2.2, 100], [3, 75]]),
      `${bello(Math.round(perKg * 10) / 10)} g per kg di peso. ${perKg < 0.9 ? "Il minimo consigliato è 0,9." : "Il minimo consigliato è 0,9: ci sei."}`);
  }
  if (contesto.peso) voce("peso", "equilibrio", 5, "🎯", "Peso", contesto.peso.voto, contesto.peso.frase);

  // ----- È sana? -----
  const verdura = mediaDi(uniti("verdura"));
  voce("verdura", "salute", 14, "🥦", "Verdura", mediaCostante(uniti("verdura"), (g) => scala(g, [[0, 0], [80, 30], [200, 66], [300, 86], [400, 100]])),
    `Circa ${bello(Math.round(verdura / 10) * 10)} g${alGiorno}. ${verdura >= 380 ? "Ottimo: sono due porzioni piene." : "L’ideale è due porzioni da 200 g."}`);
  const frutta = mediaDi(uniti("frutta"));
  voce("frutta", "salute", 9, "🍎", "Frutta", mediaCostante(uniti("frutta"), (g) => scala(g, [[0, 0], [80, 40], [150, 68], [250, 92], [300, 100]])),
    `Circa ${bello(Math.round(frutta / 10) * 10)} g${alGiorno}. ${frutta >= 280 ? "Ottimo: almeno due porzioni." : "L’ideale è due o tre frutti."}`);

  const conFibre = fatti.filter((f) => f.fibre != null);
  if (conFibre.length >= giorni / 3) {
    const fibre = mediaDi(conFibre.map((f) => f.fibre));
    const kcalFibre = mediaDi(conFibre.filter((f) => f.kcal).map((f) => f.kcal)) || 2000;
    const meta = Math.min(Math.max((12.6 * kcalFibre) / 1000, 25), 38);
    voce("fibre", "salute", 10, "🌾", "Fibre", mediaCostante(conFibre.map((f) => f.fibre / meta), (x) => scala(x, [[0, 0], [0.4, 25], [0.65, 62], [0.85, 88], [1, 100]])),
      `${bello(Math.round(fibre))} g${alGiorno}. ${fibre >= meta ? "Sei nella zona consigliata." : fibre >= 25 ? `Sopra il minimo di 25 g; con le tue calorie l’ideale è circa ${Math.round(meta)} g.` : "Il minimo consigliato è 25 g."}` +
      (conFibre.length < giorni ? ` (Scritte in ${conFibre.length} giorni su ${giorni}.)` : ""));
  } else voce("fibre", "salute", 10, "🌾", "Fibre", null, conFibre.length ? "Sono scritte in troppi pochi giorni." : "Non sono scritte.");

  const integrali = cibi.reduce((somma, p) => somma + p.integrali, 0);
  const raffinati = cibi.reduce((somma, p) => somma + Object.values(p.raffinati).reduce((s, n) => s + n, 0), 0);
  if (integrali + raffinati) {
    const quota = (integrali / (integrali + raffinati)) * 100;
    voce("integrali", "salute", 5, "🍞", "Cereali integrali", scala(quota, [[0, 25], [20, 60], [35, 85], [50, 100]]),
      integrali ? `${perCento(quota)} di pane, pasta, riso e cereali è integrale. ${quota >= 45 ? "Bene così." : "L’ideale è almeno la metà."}` : "Pane, pasta e riso sono tutti raffinati. L’ideale è metà e metà.");
  }

  const quoteDolci = fatti.map((f) => f.quotaDolci).filter((quota) => quota != null);
  const dolci = mediaDi(quoteDolci);
  if (dolci != null) voce("dolci", "salute", 10, "🍪", "Dolci e zuccheri", mediaCostante(quoteDolci, (x) => scala(x, [[0, 100], [7, 100], [10, 88], [15, 62], [22, 35], [35, 5]])),
    dolci < 1 ? "Quasi niente: ottimo." : `${circaIl(dolci)} delle calorie. ${Math.round(dolci) <= 10 ? "Sotto il 10%: va bene." : "Sarebbe meglio restare sotto il 10%."}`);

  if (lungo) {
    const volte = {
      pesce: settimanale(giorniCon((p) => p.pesce)), legumi: settimanale(giorniCon((p) => p.legumi)),
      rossa: settimanale(giorniCon((p) => p.rossa)), salumi: settimanale(giorniCon((p) => p.salumi)),
      uova: settimanale(cibi.reduce((somma, p) => somma + p.uova, 0)),
    };
    const voti = {
      pesce: scala(volte.pesce, [[0, 10], [1, 50], [2, 88], [3, 100]]), legumi: scala(volte.legumi, [[0, 10], [1, 50], [2, 80], [3, 100]]),
      rossa: scala(volte.rossa, [[1, 100], [2, 85], [3, 65], [5, 30], [7, 10]]), salumi: scala(volte.salumi, [[0.5, 100], [1, 88], [2, 60], [4, 25], [7, 0]]),
      uova: scala(volte.uova, [[4, 100], [7, 88], [10, 70], [14, 50], [21, 20]]),
    };
    const quanto = { pesce: 0.27, legumi: 0.27, rossa: 0.18, salumi: 0.18, uova: 0.1 };
    voce("fonti", "salute", 13, "🐟", "Fonti di proteine", Object.keys(quanto).reduce((somma, nome) => somma + voti[nome] * quanto[nome], 0),
      `A settimana: pesce ${aSettimana(volte.pesce)}, legumi ${aSettimana(volte.legumi)}, carne rossa ${aSettimana(volte.rossa)}, salumi ${aSettimana(volte.salumi)}.`);
    Object.assign(voci[voci.length - 1], { volte, voti, quanto });
  } else {
    const voti = fatti.map((f) => {
      const c = (campo) => f.cibi.some((p) => p[campo]);
      const buone = c("pesce") || c("legumi") || c("bianca") || c("uova") || c("latticini");
      return Math.max(20, (buone ? 100 : c("rossa") ? 80 : 45) - (c("rossa") && buone ? 10 : 0) - (c("salumi") ? 30 : 0) + (c("pesce") || c("legumi") ? 10 : 0));
    });
    const trovate = [["pesce", "pesce"], ["legumi", "legumi"], ["bianca", "carne bianca"], ["uova", "uova"], ["latticini", "latticini"], ["rossa", "carne rossa"], ["salumi", "salumi"]]
      .filter(([campo]) => cibi.some((p) => p[campo])).map(([, nome]) => nome);
    voce("fonti", "salute", 13, "🐟", "Fonti di proteine", mediaDi(voti),
      trovate.length ? `${maiuscola(elenca(trovate))}. ${trovate.includes("salumi") ? "I salumi meglio solo ogni tanto." : "Buone fonti."}` : "Non ne riconosco nessuna.");
  }

  const ricchi = cibi.filter((p) => p.ricco).length;
  voce("ricchi", "salute", 6, "🍕", "Piatti ricchi",
    lungo ? scala(settimanale(ricchi), [[1, 100], [2, 86], [3, 68], [5, 35], [7, 10]]) : scala(ricchi / giorni, [[0, 100], [1, 60], [2, 25], [3, 10]]),
    !ricchi ? "Niente pizza, fritti o simili: bene." : lungo ? `Pizza, fritti e simili: ${aSettimana(settimanale(ricchi))} a settimana. ${settimanale(ricchi) <= 2 ? "Va benissimo." : "Una o due vanno benissimo."}` : `Pizza, fritti o simili in ${quanti(ricchi, "pasto", "pasti")}. Ogni tanto va benissimo.`);

  const votoGrassi = mediaDi(fatti.map((f) => Math.max(0, (f.cibi.some((p) => p.buoni || p.pesce) ? 100 : 35) - (f.cibi.some((p) => p.limitare) ? 25 : 0))));
  voce("grassi", "salute", 4, "🫒", "Grassi buoni", votoGrassi, giorni === 1
    ? (votoGrassi >= 75 ? "Ci sono: olio d\u2019oliva, frutta secca, arachidi o pesce." : "Ne trovo pochi: olio d\u2019oliva, frutta secca e pesce sono i migliori.")
    : votoGrassi >= 85 ? "Olio d’oliva, frutta secca, arachidi o pesce ci sono spesso." : votoGrassi >= 60 ? "Ci sono, ma non sempre." : "Olio d’oliva, frutta secca e pesce sono pochi.");
  return voci;
}

// ---------- Il peso ----------

// Guarda la direzione delle ultime pesate (una retta in mezzo ai punti) e la confronta con il peso che vuoi.
function andamentoPeso(pesate, inizio, fine, obiettivi, adesso) {
  const durata = Math.min(Math.max(fine - inizio + 1, 28), 42);
  const viste = pesate.filter(([n]) => n <= fine && n > fine - durata);
  if (viste.length < 3 || viste[viste.length - 1][0] - viste[0][0] < 10) return null;
  const mx = mediaDi(viste.map(([n]) => n));
  const my = mediaDi(viste.map(([, kg]) => kg));
  const sotto = viste.reduce((s, [n]) => s + (n - mx) ** 2, 0);
  const ritmo = (viste.reduce((s, [n, kg]) => s + (n - mx) * (kg - my), 0) / sotto) * 7; // kg a settimana
  const kg = mediaDi(viste.slice(-3).map(([, peso]) => peso));
  const passo = Math.abs(ritmo);
  const fermo = passo < 0.1;
  const quanto = `${bello(Math.round(passo * 10) / 10)} kg a settimana`;
  const mossa = fermo ? "stabile" : `${ritmo > 0 ? "in salita" : "in discesa"} di ${quanto}`;
  let voto = scala(passo, [[0.5, 100], [0.8, 75], [1.2, 35], [2, 10]]);

  // Il peso che vuoi vale adesso: per i periodi lontani guardo solo se i cambiamenti erano graduali
  const min = obiettivi["peso-min"] ?? obiettivi["peso-max"];
  const max = obiettivi["peso-max"] ?? obiettivi["peso-min"];
  let verso = null;
  let frase = `Nelle ultime settimane è ${mossa}. ${passo > 0.8 ? "Meglio cambiare con più calma." : fermo ? "" : "È un ritmo tranquillo."}`;
  if (min != null && adesso - fine <= 45) {
    if (kg >= min && kg <= max) {
      frase = `Sei nel peso che vuoi ed è ${mossa}.`;
    } else {
      verso = kg < min ? 1 : -1;
      const bene = !fermo && Math.sign(ritmo) === verso;
      const distanza = bello(Math.round((verso > 0 ? min - kg : kg - max) * 10) / 10);
      if (!bene) voto = Math.min(voto, fermo ? 62 : 35);
      frase = `Mancano ${distanza} kg al peso che vuoi ed è ${mossa}. ${bene ? (passo > 0.8 ? "La direzione è giusta, ma meglio con più calma." : "La direzione e il ritmo sono giusti.") : fermo ? "Per ora è fermo." : "Sta andando dall’altra parte."}`;
      if (bene) verso = null;
    }
  }
  return { voto, frase: frase.trim(), kg, ritmo, verso };
}

// ---------- Che cosa cambiare ----------

// Per ogni dolce, con che cosa scambiarlo. Pensati per restare su calorie simili
const SCAMBI_DOLCI = {
  "Biscotti": "Yogurt con frutta secca, oppure pane e burro d’arachidi",
  "Marmellata": "Frutta fresca a fettine sul pane",
  "Miele": "Banana matura o frutti di bosco per addolcire",
  "Crema al cacao o nocciole": "Burro d’arachidi 100% e banana",
  "Cioccolato": "Fondente almeno 85%, un paio di quadretti",
  "Gelato": "Yogurt freddo con frutta, qualche volta",
  "Bibite e succhi": "Acqua e un frutto intero",
  "Zucchero": "Un po’ meno ogni settimana: il gusto si abitua",
};
const ALTRO_DOLCE = "Yogurt con granola, frutta e frutta secca, qualche volta";
const SCAMBI_CEREALI = { "Pane": "Pane integrale o di segale", "Pasta": "Pasta integrale, oppure pasta e legumi", "Riso": "Riso integrale, farro o orzo",
  "Piadina": "Piadina integrale", "Cracker e grissini": "Pane integrale o frutta secca", "Granola e cereali": "Avena o muesli senza zucchero", "Fette biscottate": "Fette integrali" };
const NOMI_GENERICI = ["Verdura mista", "Macedonia e frutta mista", "Fruttini", "Minestrone e zuppe"];

// Ogni consiglio: { emoji, togli, metti, perche, punti }. "punti" è quanto può salire il voto totale
function consigliPer(voci, fatti, contesto) {
  const conVoto = voci.filter((v) => v.voto != null);
  const pesoTotale = conVoto.reduce((somma, v) => somma + v.peso, 0);
  const giorni = fatti.length;
  const lungo = giorni >= 4;
  const conVoce = Object.fromEntries(conVoto.map((v) => [v.id, v]));
  const idee = [];
  const idea = (voce, emoji, togli, metti, perche, quota = 1, voto = voce.voto) => {
    const punti = ((100 - voto) * voce.peso * quota) / pesoTotale;
    if (voto < 88 && punti >= 0.4) idee.push({ emoji, togli, metti, perche, punti });
  };
  const conta = (prendi) => {
    const totale = {};
    for (const f of fatti) for (const p of f.cibi) for (const nome of prendi(p)) totale[nome] = (totale[nome] || 0) + 1;
    return totale;
  };
  const preferiti = (conteggio, riserva) => {
    const nomi = piuUsati(conteggio).filter((nome) => !NOMI_GENERICI.includes(nome)).slice(0, 2).map((nome) => nome.toLowerCase());
    return nomi.length === 2 ? `${nomi[0]} o ${nomi[1]}` : nomi[0] || riserva;
  };
  const volte = (n) => (giorni === 1 ? "" : `${quanti(n, "volta", "volte")} in ${giorni} giorni. `);

  if (conVoce.verdura) {
    const buchi = {};
    const fatte = {};
    for (const f of fatti) for (const { pasto, esito } of f.pasti) {
      if (!esito.cibi || tipoPasto(pasto.nome) !== "principale") continue;
      const chiave = chiavePasto(pasto.nome);
      fatte[chiave] = (fatte[chiave] || 0) + 1;
      if (esito.cibi.verdura < 80) buchi[chiave] = (buchi[chiave] || 0) + 1;
    }
    const peggiore = piuUsati(buchi)[0];
    idea(conVoce.verdura, "🥦", null, `Una porzione di verdura${peggiore ? ` a ${peggiore}` : " in più"}`,
      (peggiore ? (giorni === 1 ? "Qui era poca o mancava. " : `A ${peggiore} era poca o mancava ${buchi[peggiore]} volte su ${fatte[peggiore]}. `) : "") +
      `Bastano 200 g di ${preferiti(conta((p) => p.verdure), "zucchine o insalata")}.`);
  }
  if (conVoce.frutta) idea(conVoce.frutta, "🍎", null, "Un frutto in più",
    `${fatti.some((f) => f.cibi.some((p) => p.frutta)) ? "Una porzione è 150 g. " : "Non ne trovo. "}Per esempio ${preferiti(conta((p) => p.frutti), "una mela o una banana")}, a colazione o a merenda.`);

  const raffinati = conta((p) => Object.keys(p.raffinati));
  const bianco = piuUsati(raffinati).find((nome) => SCAMBI_CEREALI[nome]);
  if (bianco && conVoce.integrali) {
    const conFibre = conVoce.fibre && conVoce.fibre.voto < 88;
    idea({ ...conVoce.integrali, peso: conVoce.integrali.peso + (conFibre ? (conVoce.fibre.peso * (100 - conVoce.fibre.voto)) / Math.max(100 - conVoce.integrali.voto, 1) : 0) }, "🍞",
      `${bianco === "Pane" ? "Pane bianco" : bianco}${bianco === "Pasta" || bianco === "Riso" ? " raffinat" + (bianco === "Pasta" ? "a" : "o") : ""}`, SCAMBI_CEREALI[bianco],
      `${volte(raffinati[bianco])}${giorni === 1 ? "Più fibre" : "Cambiane una su due: più fibre"}, con le stesse calorie.`);
  } else if (conVoce.fibre) idea(conVoce.fibre, "🌾", null, "Più legumi, verdura e cereali integrali", "Sono i cibi che portano più fibre.");

  if (conVoce.dolci) {
    const kcal = {};
    const numero = {};
    for (const f of fatti) for (const p of f.cibi) for (const nome in p.dolci) {
      kcal[nome] = (kcal[nome] || 0) + p.dolci[nome];
      numero[nome] = (numero[nome] || 0) + 1;
    }
    const tutte = Object.values(kcal).reduce((s, n) => s + n, 0);
    piuUsati(kcal).slice(0, 2).forEach((nome) => idea(conVoce.dolci, "🍪", nome, SCAMBI_DOLCI[nome] || ALTRO_DOLCE,
      `${volte(numero[nome])}${giorni > 1 && numero[nome] / giorni > 0.5 ? "Cambiali tre o quattro volte a settimana, non sempre." : "Non serve toglierli: basta alternare."}`, kcal[nome] / tutte));
  }

  const fonti = conVoce.fonti;
  if (fonti && lungo) {
    const proteici = conta((p) => new Set(p.proteici));
    const carne = piuUsati(proteici).find((nome) => [...CARNE_BIANCA, ...CARNE_ROSSA].includes(nome)) || "Carne";
    const { volte: v, voti, quanto } = fonti;
    const parte = (nome, emoji, togli, metti, perche) => idea(fonti, emoji, togli, metti, perche, quanto[nome], voti[nome]);
    parte("legumi", "🫘", carne, "Ceci, lenticchie o fagioli (150 g)", `${inMedia(v.legumi)} L\u2019ideale è 3 volte. Stanno bene con pasta o riso.`);
    parte("pesce", "🐟", carne, "Pesce (150 g), meglio se azzurro o salmone", `${inMedia(v.pesce)} L\u2019ideale è 3 volte.`);
    parte("rossa", "🥩", "Carne rossa", "Pollo, pesce o legumi", `${inMedia(v.rossa)} Meglio restare a 1 o 2.`);
    parte("salumi", "🥓", "Salumi e salsiccia", "Uova, tonno, hummus o pollo", `${inMedia(v.salumi)} Meglio solo ogni tanto.`);
    parte("uova", "🥚", "Uova, qualche mattina", "Yogurt greco, oppure burro d’arachidi", `In media circa ${Math.round(v.uova)} a settimana. Sono un buon cibo: serve solo alternarle.`);
  } else if (fonti && fatti.some((f) => f.cibi.some((p) => p.salumi))) {
    idea(fonti, "🥓", "Salumi e salsiccia", "Uova, tonno, hummus o pollo", "Le carni lavorate meglio solo ogni tanto.");
  }
  if (conVoce.ricchi) idea(conVoce.ricchi, "🍕", "Pizza, focaccia e fritti", "Pasta o riso con verdura e una fonte di proteine",
    giorni === 1 ? "Va benissimo ogni tanto. La prossima volta aggiungi un contorno di verdura." : "Tieni le volte che ti piacciono di più, una o due a settimana, con un contorno di verdura.");

  if (conVoce.nutrienti && conVoce.nutrienti.quote) {
    const { c, g, p } = conVoce.nutrienti.quote;
    if (g > 35) idea(conVoce.nutrienti, "⚖️", "Un po’ di grassi in più del solito", "Più pane, pasta, riso, patate o frutta", "I grassi superano il 35% delle calorie. Spesso basta misurare olio, formaggi e dolci.");
    else if (c < 45) idea(conVoce.nutrienti, "⚖️", null, "Più pane, pasta, riso o frutta", "I carboidrati sono sotto il 45% delle calorie.");
    else if (g < 20) idea(conVoce.nutrienti, "⚖️", null, "Olio d’oliva, frutta secca o avocado", "I grassi sono sotto il 20% delle calorie.");
    else if (p < 10) idea(conVoce.nutrienti, "⚖️", null, "Yogurt greco, uova, pesce o legumi", "Le proteine sono sotto il 10% delle calorie.");
  }
  if (conVoce.varieta) idea(conVoce.varieta, "🌈", null, "Un vegetale diverso dal solito", lungo ? `Ti servi spesso di ${preferiti(conta((p) => p.verdure), "poche verdure")}. Prova broccoli, peperoni, zucca o finocchi.` : "Più gruppi di alimenti nello stesso giorno, anche in piccole quantità.");
  if (conVoce.grassi) idea(conVoce.grassi, "🫒", null, "30 g di frutta secca o un cucchiaio d’olio d’oliva", "Sono i grassi da preferire.");
  if (conVoce.proteine) idea(conVoce.proteine, "💪", null, "Una fonte di proteine in più", "Yogurt greco, uova, pesce o legumi.");
  if (conVoce.calorie && giorni === 1 && fatti[0].kcal < (calorieDiSolito(fatti[0].n, contesto.calorie) || 0) * 0.8) {
    idea(conVoce.calorie, "🔥", null, "Uno spuntino in più", "Hai mangiato meno del tuo solito: pane e burro d’arachidi, o yogurt e frutta secca.");
  }
  if (conVoce.peso && contesto.peso.verso === 1) idea(conVoce.peso, "🎯", null, "Calorie in più, ma buone", "Frutta secca, olio d’oliva, avocado o 30 g di pasta in più: poco volume, tanta energia.");
  if (conVoce.peso && contesto.peso.verso === -1) idea(conVoce.peso, "🎯", null, "Piatti che saziano di più", "Più verdura e legumi nello stesso piatto, senza saltare i pasti.");
  return idee.sort((a, b) => b.punti - a.punti).slice(0, 8); // di più sarebbe solo confusione
}

// ---------- Il giudizio ----------

const FASCE = [
  [80, "🌟", "bilanciata", "Sì"], [68, "😊", "abbastanza bilanciata", "Quasi"], [55, "😐", "bilanciata a metà", "A metà"], [0, "🧭", "da riequilibrare", "Non ancora"],
];

// Quello che serve a tutte le valutazioni, calcolato una volta sola
function preparaContesto(giorni, obiettivi) {
  const elenco = Object.values(giorni).sort((a, b) => a.data.localeCompare(b.data));
  return {
    elenco, obiettivi,
    calorie: elenco.filter((g) => !g.parziale && g.totali.kcal).map((g) => [numeroGiorno(g.data), g.totali.kcal]),
    pesate: elenco.filter((g) => g.peso != null).map((g) => [numeroGiorno(g.data), g.peso]),
  };
}

// Valuta i giorni tra "inizio" e "fine". Se non ci sono abbastanza cibi scritti, voto resta null
function valuta(base, inizio, fine) {
  const compilati = base.elenco.filter((g) => {
    const n = numeroGiorno(g.data);
    return n >= inizio && n <= fine && giaCompilato(g);
  });
  const tutti = compilati.map(fattiGiorno);
  const fatti = tutti.filter((f) => f.leggibile);
  const esito = { tutti, fatti, voto: null, voci: [], consigli: [], fuori: tutti.length - fatti.length };
  if (!fatti.length) return esito;

  const unGiorno = inizio === fine;
  const vicina = base.pesate.reduce((a, b) => (!a || Math.abs(b[0] - fine) < Math.abs(a[0] - fine) ? b : a), null);
  const contesto = {
    ...base, kg: vicina && vicina[1],
    peso: unGiorno ? null : andamentoPeso(base.pesate, inizio, fine, base.obiettivi, numeroGiorno(oggi())),
  };
  const voci = vociDelGiudizio(fatti, contesto);
  const media = (elenco) => {
    const conVoto = elenco.filter((v) => v.voto != null);
    const peso = conVoto.reduce((s, v) => s + v.peso, 0);
    return peso ? Math.round(conVoto.reduce((s, v) => s + v.voto * v.peso, 0) / peso) : null;
  };
  return {
    ...esito, voci, voto: media(voci),
    equilibrio: media(voci.filter((v) => v.gruppo === "equilibrio")), salute: media(voci.filter((v) => v.gruppo === "salute")),
    consigli: consigliPer(voci, fatti, contesto),
  };
}
