// ---------- Importazione dello storico ----------
// Legge un file di testo con tanti giorni. Usa alcuni strumenti di parser.js.
// Niente viene salvato finché non confermi l'anteprima.

const ANNO_STORICO = 2026; // le date delle vecchie note sono senza anno
const MESI_BREVI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const INIZIO_DATA = new RegExp(
  "^(?:(?:luned[ìi]|marted[ìi]|mercoled[ìi]|gioved[ìi]|venerd[ìi]|sabato|domenica|lun|mar|mer|gio|ven|sab|dom)\\.?[\\s,]+)?" +
  "(\\d{1,2})[°º]?(?:\\s*/\\s*(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?=\\s*$|\\s*[:\\-–—|(])" +
  `|\\s+(${MESI.join("|")}|${MESI_BREVI.join("|")})(?![a-zà-ù])\\.?(?:\\s+(\\d{4}))?)`, "i");

const NUMERO = "\\d+(?:[.,]\\d+)*";
const QUANTO = `~?\\s*(${NUMERO}(?:\\s*g?\\s*[-–—]\\s*~?\\s*${NUMERO})?)`;
// Per le calorie niente "g" nell'intervallo: "pasta 100g - 800 kcal" sono grammi e poi calorie
const QUANTE_KCAL = `~?\\s*(${NUMERO}(?:\\s*[-–—]\\s*~?\\s*${NUMERO})?)`;
const CERCA_VALORI = {
  kcal: `${QUANTE_KCAL}\\s*kcal|(?:kcal|calorie)(?:\\s+totali)?\\s*:?\\s*${QUANTO}`,
  proteine: `🥩\\s*${QUANTO}\\s*g?(?:\\s*(?:di\\s+)?(?:proteine|pro\\b))?` +
    `|proteine(?:\\s+totali)?\\s*:?\\s*${QUANTO}(?:\\s*g\\b)?|${QUANTO}\\s*g?\\s*(?:di\\s+)?(?:proteine|pro\\b)`,
  fibre: `🌾\\s*${QUANTO}\\s*g?(?:\\s*(?:di\\s+)?fibre)?` +
    `|fibre(?:\\s+totali)?\\s*:?\\s*${QUANTO}(?:\\s*g\\b)?|${QUANTO}\\s*g?\\s*(?:di\\s+)?fibre`,
  grassi: `🥑\\s*${QUANTO}\\s*g?(?:\\s*(?:di\\s+)?grassi)?` +
    `|grassi(?:\\s+totali)?\\s*:?\\s*${QUANTO}(?:\\s*g\\b)?|${QUANTO}\\s*g?\\s*(?:di\\s+)?grassi`,
  carboidrati: `🍞\\s*${QUANTO}\\s*g?(?:\\s*(?:di\\s+)?carbo(?:idrati)?)?` +
    `|carbo(?:idrati)?(?:\\s+totali)?\\s*:?\\s*${QUANTO}(?:\\s*g\\b)?|${QUANTO}\\s*g?\\s*(?:di\\s+)?carbo(?:idrati)?`,
};

// Toglie dal testo calorie, proteine e gli altri valori, e li mette al loro posto
function estraiValori(testo, destinazione, dove, avvisi) {
  let resto = testo;
  for (const campo in CERCA_VALORI) {
    let trovati = [...resto.matchAll(new RegExp(CERCA_VALORI[campo], "giu"))];
    if (!trovati.length) continue;
    // Se c'è l'emoji vale quella: "30g proteine in polvere" è un cibo, non il valore del pasto
    const conEmoji = trovati.filter((trovato) => /^(🥩|🌾|🥑|🍞)/u.test(trovato[0]));
    if (conEmoji.length) trovati = conEmoji;
    // "torta (400 kcal) | 900 kcal": vale il numero che sta da solo tra le stanghette
    if (campo === "kcal" && trovati.length > 1) {
      const soli = trovati.filter((trovato) => /\|\s*$/.test(resto.slice(0, trovato.index)) &&
        /^\s*(\||$)/.test(resto.slice(trovato.index + trovato[0].length)));
      if (soli.length === 1) trovati = soli;
    }
    for (const { index, 0: pezzo } of [...trovati].reverse()) {
      resto = resto.slice(0, index) + " " + resto.slice(index + pezzo.length);
    }
    const scritto = trovati[0].slice(1).find(Boolean);
    const numero = leggiNumero(scritto);
    if (trovati.length > 1 || destinazione[campo] !== null) {
      avvisi.push(`${dove}: più valori di ${campo}, controlla ("${testo}").`);
      destinazione[campo] = null;
    } else if (Number.isNaN(numero)) {
      avvisi.push(`${dove}: ${campo} "${scritto}" non è un numero solo (intervallo?). Lasciato vuoto.`);
    } else {
      destinazione[campo] = numero;
    }
  }
  return resto.replace(/\s*\|\s*(?=\||$)/g, "").replace(/\s{2,}/g, " ")
    .replace(/^[\s|,;:–—-]+|[\s|,;:–—-]+$/g, "");
}

// Aggiunge "(stimato)" ai cibi scritti senza grammi
function segnaStimati(cibi) {
  // Divido su "+", ";" e virgole, ma non dentro le parentesi né in numeri come 1,5
  return cibi.split(/(?:\+|;|,(?!\d))(?![^()]*\))/)
    .map((voce) => voce.trim()).filter(Boolean)
    .map((voce) => /\d\s*(g|gr|grammi|ml)\b/i.test(voce) ? voce : voce + " (stimato)")
    .join(" + ");
}

function leggiDataStorico(riga) {
  const trovata = riga.match(INIZIO_DATA);
  if (!trovata) return null;
  const [intero, g, mese, annoCifre, nomeMese, annoNome] = trovata;
  const m = mese ? Number(mese) : MESI_BREVI.indexOf(nomeMese.slice(0, 3).toLowerCase()) + 1;
  let a = annoCifre || annoNome || ANNO_STORICO;
  if (String(a).length === 2) a = "20" + a;
  const data = componiData({ g: Number(g), m, a });
  return data ? { data, resto: riga.slice(intero.length) } : null;
}

// Trasforma l'intero file in un elenco di giorni, ognuno con i suoi avvisi
function leggiStorico(testo) {
  const giorni = {};
  const fuori = []; // righe prima della prima data
  let giorno = null;
  let pasto = null;

  const nota = (frase) => { giorno.nota += (giorno.nota ? " / " : "") + frase; };

  // Una riga che non è un pasto: totali, peso o altro
  function altraRiga(riga, senzaSimboli, puntata) {
    const peso = senzaSimboli.match(/^peso[^\d]*(\d+(?:[.,]\d+)?)/i);
    if (peso) {
      giorno.peso = leggiNumero(peso[1]);
    } else if (/^totale/i.test(senzaSimboli) || /^(🥩|🌾|🥑|🍞|proteine|fibre|grassi|carbo|kcal|calorie)/iu.test(riga) ||
               /^~?\s*[\d.,\s–—-]+(kcal|g\s*(di\s+)?(pro\b|proteine|fibre|grassi|carbo))/i.test(senzaSimboli)) {
      // Solo numeri, senza "totale", sotto un pasto ancora senza valori: sono i suoi
      if (pasto && /^~?\s*\d/.test(senzaSimboli) && !/total/i.test(riga) &&
          pasto.kcal === null && pasto.proteine === null && pasto.fibre === null) {
        estraiValori(senzaSimboli, pasto, pasto.nome, giorno.avvisi);
        giorno.avvisi.push(`"${riga}" non dice se è il totale: l'ho assegnata a ${pasto.nome}, controlla.`);
        return;
      }
      pasto = null;
      const resto = estraiValori(riga.replace(/^.*?totale(\s+giorno)?\s*:?/i, ""), giorno.totali, "Totale", giorno.avvisi);
      if (/\d/.test(resto)) giorno.avvisi.push(`Totale: non capisco "${resto}".`);
    } else if (pasto && (puntata || !pasto.cibi)) {
      const cibo = estraiValori(senzaSimboli, pasto, pasto.nome, giorno.avvisi);
      if (cibo) pasto.cibi += (pasto.cibi ? " + " : "") + cibo;
    } else {
      nota(riga);
      giorno.avvisi.push(`Riga messa nella nota: "${riga}"`);
    }
  }

  for (const originale of testo.replace(/[​⁠﻿­]/g, "").split("\n")) {
    const puntata = /^\s*[-•·*]\s/.test(originale);
    const riga = pulisciRiga(originale);
    if (!riga) continue;
    const senzaSimboli = riga.replace(/^[^\p{L}\p{N}~]+/u, "");

    const intestazione = leggiDataStorico(senzaSimboli);
    if (intestazione) {
      const data = intestazione.data;
      if (giorni[data]) giorni[data].avvisi.push("Questa data compare più volte: controlla.");
      giorno = giorni[data] ||= {
        data, peso: null, nota: "", pasti: [], avvisi: [],
        totali: { kcal: null, proteine: null, grassi: null, carboidrati: null, fibre: null },
      };
      pasto = null;
      // Sulla riga della data può esserci altro: totali, peso o un appunto
      const resto = intestazione.resto.replace(/^[\s:|–—-]+/, "");
      if (/kcal|proteine|\bpro\b|fibre|grassi|carbo|🥩|🌾|🥑|🍞/i.test(resto)) {
        const avanzo = estraiValori(resto, giorno.totali, "Totale", giorno.avvisi);
        if (avanzo) nota(avanzo);
      } else if (/^peso/i.test(resto)) {
        altraRiga(resto, resto, false);
      } else if (resto) {
        nota(resto);
      }
      continue;
    }
    if (!giorno) {
      fuori.push(riga);
      continue;
    }

    const nome = senzaSimboli.match(NOME_PASTO);
    if (!nome) {
      altraRiga(riga, senzaSimboli, puntata);
      continue;
    }
    const parentesi = senzaSimboli.slice(nome[0].length).match(/^\s*\([^)]*\)/);
    const titolo = nome[0] + (parentesi ? parentesi[0] : "");
    pasto = { nome: titolo, cibi: "", kcal: null, proteine: null, grassi: null, carboidrati: null, fibre: null };
    giorno.pasti.push(pasto);
    const contenuto = senzaSimboli.slice(titolo.length).replace(/^[\s:|–—-]+/, "");
    pasto.cibi = estraiValori(contenuto, pasto, titolo, giorno.avvisi);
  }

  const elenco = Object.keys(giorni).sort().map((data) => giorni[data]);
  for (const g of elenco) {
    for (const p of g.pasti) p.cibi = segnaStimati(p.cibi);
    controllaSomme(g.pasti, g.totali, g.avvisi);
    if (Object.values(g.totali).every((v) => v === null)) {
      g.avvisi.push("Manca la riga dei totali: non li calcolo io.");
    }
  }
  return { elenco, fuori };
}

// ---------- Elenco dei pesi ----------
// Legge righe come "3 marzo 80.5", "4 mar80.2" o "5 mar:80.1".
// Se un giorno ha più valori, o parole accanto al numero, lo segna come da controllare.

const RIGA_PESO = new RegExp(
  "^((?:\\d{1,2}\\s*(?:,|e)\\s*)*\\d{1,2})[°º]?\\s*" +
  `(?:(${MESI.join("|")}|${MESI_BREVI.join("|")})(?![a-zà-ù])\\.?|/\\s*(\\d{1,2})(?!\\d))(?:\\s*/?\\s*(20\\d{2})(?!\\d))?(.*)$`, "i");

function leggiPesi(testo) {
  const giorni = {};
  const nonLette = [];
  for (const originale of testo.split("\n")) {
    const riga = pulisciRiga(originale);
    if (!riga) continue;
    const trovata = riga.match(RIGA_PESO);
    const resto = trovata ? trovata[5] : "";
    // "80-5" vale 80,5; invece "80.1-80.3" sono due pesi
    const valori = (resto.match(/\d{2,3}(?:[.,]\d{1,2}|-\d(?![\d.,]))?/g) || [])
      .map((valore) => leggiNumero(valore.replace("-", ",")));
    if (!valori.length || valori.some((v) => !(v >= 30 && v <= 250))) {
      nonLette.push(riga);
      continue;
    }
    const m = trovata[3] ? Number(trovata[3]) : MESI_BREVI.indexOf(trovata[2].slice(0, 3).toLowerCase()) + 1;
    for (const g of trovata[1].match(/\d+/g)) {
      const data = componiData({ g: Number(g), m, a: trovata[4] });
      if (!data) {
        nonLette.push(riga);
        continue;
      }
      const giorno = giorni[data] ||= { data, valori: [], scritto: "", parole: false };
      giorno.valori.push(...valori);
      giorno.scritto += (giorno.scritto ? " / " : "") + resto.replace(/^[\s:]+/, "").trim();
      giorno.parole ||= /\p{L}/u.test(resto.replace(/kg/gi, ""));
    }
  }
  const pesi = Object.keys(giorni).sort().map((data) => {
    const { valori, scritto, parole } = giorni[data];
    const media = Math.round((valori.reduce((s, v) => s + v, 0) / valori.length) * 100) / 100;
    return { data, peso: media, scritto, dubbio: valori.length > 1 || parole };
  });
  return { pesi, nonLette };
}
