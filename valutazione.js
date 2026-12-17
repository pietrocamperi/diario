// La pagina "Valutazione": mostra i voti calcolati in regole.js. Qui si disegna soltanto.
// Legge il diario ma non lo cambia mai, e non manda niente da nessuna parte.

let periodoVoto = "giorno"; // giorno, settimana, mese o tutto
let ancoraVoto = null;      // un giorno dentro il periodo mostrato. null = l'ultima giornata compilata

const numeriCompilati = (giorni) => Object.keys(giorni).filter((data) => giaCompilato(giorni[data])).sort().map(numeroGiorno);

// Il primo e l'ultimo giorno da valutare, e il loro titolo
function trattoVoto(compilati) {
  const adesso = numeroGiorno(oggi());
  const n = ancoraVoto ?? compilati.filter((altro) => altro <= adesso).pop() ?? adesso;
  if (periodoVoto === "giorno") return { inizio: n, fine: n, titolo: titoloData(dataDaNumero(n)) };
  if (periodoVoto === "settimana") {
    const inizio = lunediDi(n);
    return { inizio, fine: inizio + 6, titolo: inizio === lunediDi(adesso) ? "Questa settimana" : `${dataBreve(inizio)} – ${dataBreve(inizio + 6)}` };
  }
  if (periodoVoto === "mese") {
    const [anno, mese] = dataDaNumero(n).split("-").map(Number);
    const inizio = Date.UTC(anno, mese - 1, 1) / 86400000;
    return { inizio, fine: Date.UTC(anno, mese, 1) / 86400000 - 1, titolo: maiuscola(scriviData(inizio, { month: "long", year: "numeric" })) };
  }
  const inizio = Math.min(compilati[0] ?? adesso, adesso);
  return { inizio, fine: adesso, titolo: `Dal ${scriviData(inizio, { day: "numeric", month: "long", year: "numeric" })}` };
}

// Dove portano le frecce: di giorno in giorno si saltano quelli vuoti
function prossimoVoto(compilati, { inizio, fine }, verso) {
  if (periodoVoto === "tutto") return null;
  return (verso > 0 ? compilati.find((n) => n > fine && n <= numeroGiorno(oggi())) : compilati.filter((n) => n < inizio).pop()) ?? null;
}

function spostaVoto(verso) {
  const compilati = numeriCompilati(leggiCassetto(CHIAVE_GIORNI));
  const prossimo = prossimoVoto(compilati, trattoVoto(compilati), verso);
  if (prossimo === null) return;
  ancoraVoto = prossimo;
  mostraValutazione(verso);
  scivola(trova("titolo-voto"), verso);
  if (scrollY > 0) scrollTo(0, 0);
}

// Apre un giorno, o un mese, toccato nella pagina
function apriVoto(quale, n) {
  periodoVoto = quale;
  ancoraVoto = n;
  mostraValutazione(quale === "giorno" ? 0 : 1);
  scrollTo(0, 0);
}

function mostraValutazione(verso = 0, ritardo = 0) {
  if (occhio) occhio.disconnect();
  const dove = trova("contenuto-valutazione");
  daCheParte(dove, verso, ritardo);
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  const compilati = numeriCompilati(giorni);
  const tratto = trattoVoto(compilati);

  [...trova("periodi-voto").children].forEach((bottone, i) => {
    bottone.setAttribute("aria-pressed", bottone.dataset.periodo === periodoVoto);
    if (bottone.dataset.periodo === periodoVoto) trova("periodi-voto").style.setProperty("--posto", i);
  });
  trova("titolo-voto").textContent = tratto.titolo;
  for (const [id, passo] of [["voto-prima", -1], ["voto-dopo", 1]]) {
    trova(id).style.visibility = periodoVoto === "tutto" ? "hidden" : "";
    trova(id).disabled = prossimoVoto(compilati, tratto, passo) === null;
  }

  const base = preparaContesto(giorni, leggiObiettivi());
  const esito = valuta(base, tratto.inizio, tratto.fine);
  if (!esito.tutti.length) return aPezzi(dove, [() => votoVuoto(compilati)]);
  aPezzi(dove, [
    () => schedaVoto(esito, votoPrima(base, tratto), ritardo),
    () => ({ giorno: () => schedaPastiVoto(esito.tutti[0]), settimana: () => schedaGiorniVoto(base, tratto),
      mese: () => schedaGiorniVoto(base, tratto), tutto: () => schedeTutto(base, tratto) })[periodoVoto](),
    () => esito.voto !== null && schedaConsigli(esito),
    () => esito.voto !== null && schedaMotivi(esito),
    () => comeFunziona(),
  ]);
}

function votoVuoto(compilati) {
  return gruppo("scheda vuoto", tessera("voto", "ambra"),
    crea("h2", compilati.length ? "Qui non c’è ancora niente" : "Nessuna giornata da valutare"),
    crea("p", compilati.length ? "In questo periodo non ci sono pasti scritti." : "Aggiungi il primo riassunto: il voto arriva da solo.", "tenue"),
    compilati.length ? creaBottone("Vai all’ultima giornata", "secondario", () => apriVoto("giorno", null))
      : creaBottone("Aggiungi giornata", "principale", () => aggiungiPer(null)));
}

// ---------- Il giudizio ----------

const SOGGETTI = { giorno: "Giornata", settimana: "Settimana", mese: "Mese", tutto: "La tua dieta è" };
const PUNTI_FORTI = { nutrienti: "nutrienti ben divisi", varieta: "varietà", calorie: "calorie regolari", proteine: "proteine", peso: "peso", verdura: "verdura", frutta: "frutta",
  fibre: "fibre", integrali: "cereali integrali", dolci: "pochi dolci", fonti: "buone fonti di proteine", ricchi: "pochi piatti ricchi", grassi: "grassi buoni" };
const PUNTI_DEBOLI = { ...PUNTI_FORTI, nutrienti: "divisione dei nutrienti", calorie: "calorie irregolari", dolci: "dolci", fonti: "fonti di proteine", ricchi: "piatti ricchi" };
const BUONO = 80; // da qui in su una voce "va bene"

// Il voto del periodo precedente, se ha abbastanza giorni per un confronto
function votoPrima(base, { inizio }) {
  if (periodoVoto !== "settimana" && periodoVoto !== "mese") return null;
  const [anno, mese] = dataDaNumero(inizio).split("-").map(Number);
  const prima = valuta(base, periodoVoto === "settimana" ? inizio - 7 : Date.UTC(anno, mese - 2, 1) / 86400000, inizio - 1);
  return prima.fatti.length >= (periodoVoto === "settimana" ? 4 : 10) ? prima.voto : null;
}

function schedaVoto(esito, prima, ritardo) {
  const { voto, voci, fatti, fuori, consigli } = esito;
  if (voto === null) {
    const incompleto = esito.tutti.some((f) => f.giorno.parziale);
    return gruppo("scheda vuoto", crea("p", "🤔", "faccia"), crea("h2", "Non basta per un voto"),
      crea("p", incompleto ? "La giornata non è finita. Il voto arriva quando ci sono tutti i pasti."
        : "I cibi scritti sono troppo pochi. Preferisco non inventare.", "tenue"));
  }
  const [, emoji, giudizio] = fascia(voto, FASCE);
  const [cerchio, velo] = disegnaAnello(voto / 100, ritardo);
  const cifra = crea("span", "", "cifra");
  contaFino(cifra, voto, { ritardo: ritardo + 100 });
  const numero = crea("p", undefined, "voto");
  numero.append(cifra, crea("small", "%"));
  const anello = gruppo("anello", cerchio, velo, gruppo("centro", crea("span", emoji, "faccia"), numero));
  anello.setAttribute("role", "img");
  anello.setAttribute("aria-label", `Voto ${voto} su 100`);

  const conVoto = voci.filter((v) => v.voto !== null);
  const forti = conVoto.filter((v) => v.voto >= 85).sort((a, b) => b.peso - a.peso).slice(0, 2).map((v) => PUNTI_FORTI[v.id]);
  const deboli = conVoto.filter((v) => v.voto < BUONO && v.id !== "peso").sort((a, b) => (100 - b.voto) * b.peso - (100 - a.voto) * a.peso).slice(0, 2).map((v) => PUNTI_DEBOLI[v.id]);
  const frase = [forti.length && `Punti forti: ${elenca(forti)}.`, deboli.length && `Da migliorare: ${elenca(deboli)}.`].filter(Boolean).join(" ");

  const domanda = (simbolo, testo, risposta, quanto) => gruppo("domanda", crea("span", simbolo, "simbolo"), crea("span", testo),
    crea("b", risposta), quanto != null && crea("small", quanto + "%"));
  const risposta = (n) => fascia(n, FASCE)[3];
  const differenza = prima === null ? 0 : voto - prima;
  const quale = periodoVoto === "mese" ? "del mese prima" : "della settimana prima";
  const note = [
    periodoVoto !== "giorno" && `Su ${quanti(fatti.length, "giorno", "giorni")}`,
    prima !== null && (Math.abs(differenza) < 2 ? `come ${quale.replace("del ", "il ").replace("della ", "la ")}` : `${quanti(Math.abs(differenza), "punto", "punti")} ${differenza > 0 ? "in più" : "in meno"} ${quale}`),
  ].filter(Boolean).join(", ");
  return gruppo("scheda giudizio", anello,
    crea("h2", `${SOGGETTI[periodoVoto]} ${periodoVoto === "mese" ? giudizio.replace("bilanciata", "bilanciato") : giudizio}`),
    crea("p", frase, "tenue"),
    gruppo("domande",
      domanda("⚖️", "È bilanciata?", risposta(esito.equilibrio), esito.equilibrio),
      domanda("🌿", "È sana?", risposta(esito.salute), esito.salute),
      domanda("🔧", "È migliorabile?", !consigli.length ? "Quasi per niente" : voto >= BUONO ? "Sì, un po’" : "Sì")),
    note && crea("p", note + ".", "tenue piccola"),
    fuori > 0 && crea("p", `${quanti(fuori, "giorno lasciato fuori", "giorni lasciati fuori")}: cibi non scritti o giornata incompleta.`, "tenue piccola"));
}

// ---------- Pasti, giorni e mesi ----------

const TRE = (si, quasi, no) => (livello) => [no, quasi, si][livello];
const DICI_BILANCIATO = TRE("Bilanciato", "Quasi bilanciato", "Non bilanciato");
const DICI_SANO = TRE("Sano", "Abbastanza sano", "Poco sano");

function schedaPastiVoto({ pasti }) {
  if (!pasti.length) return null;
  return gruppo("scheda pasti", ...pasti.map(({ pasto, esito }) => {
    const [, nomeIcona, colore] = ICONE_PASTI.find(([regola]) => regola.test(pasto.nome)) || [null, "posate", "verde"];
    return gruppo("pasto", tessera(nomeIcona, colore),
      gruppo("capo", crea("h3", pasto.nome), crea("b", `${esito.emoji} ${esito.parola}`)),
      gruppo("testo",
        esito.voto !== null && gruppo("etichette",
          crea("span", "⚖️ " + DICI_BILANCIATO(esito.bilanciato), esito.bilanciato === 2 ? "si" : ""),
          crea("span", "🌿 " + DICI_SANO(esito.sano), esito.sano === 2 ? "si" : "")),
        crea("p", (esito.voto !== null && esito.voto < 100 && esito.problemi ? "🔧 " : "") + esito.frase, "tenue")));
  }));
}

// Una settimana o un mese: ogni giorno con la sua faccina. Toccandolo si apre
function schedaGiorniVoto(base, { inizio, fine }) {
  const griglia = gruppo("calendario");
  for (let i = 0; i < 7; i++) griglia.append(crea("small", scriviData(inizio - ((inizio + 3) % 7) + i, { weekday: "short" }).slice(0, 3), "testa"));
  for (let n = inizio; n <= fine; n++) {
    const { voto, tutti } = valuta(base, n, n);
    const data = dataDaNumero(n);
    const cella = creaBottone("", "", () => apriVoto("giorno", n));
    cella.disabled = !tutti.length;
    cella.classList.toggle("oggi", data === oggi());
    if (n === inizio) cella.style.gridColumnStart = ((n + 3) % 7) + 1;
    const giudizio = voto === null ? null : fascia(voto, FASCE);
    cella.append(crea("small", String(Number(data.slice(8)))), crea("span", giudizio ? giudizio[1] : tutti.length ? "❔" : "·"),
      crea("b", voto === null ? "" : voto + "%"));
    cella.setAttribute("aria-label", scriviData(n, { weekday: "long", day: "numeric", month: "long" }) +
      (giudizio ? `: ${voto} su 100, ${giudizio[2]}` : tutti.length ? ": senza voto" : ": vuoto"));
    griglia.append(cella);
  }
  return gruppo("scheda", crea("h2", "Giorno per giorno"), crea("p", "Tocca un giorno per vedere i suoi pasti.", "tenue piccola"), griglia);
}

// Tutto il diario: settimana per settimana nel grafico, e l'elenco dei mesi
function schedeTutto(base, { inizio, fine }) {
  const punti = [];
  for (let n = lunediDi(inizio); n <= fine; n += 7) {
    const { voto, fatti } = valuta(base, n, n + 6);
    if (voto !== null && fatti.length >= 3) punti.push({ giorno: n + 3, valore: voto, nome: `Settimana dal ${dataBreve(n)}` });
  }
  const lettura = crea("p", "Ogni barra è il voto di una settimana", "lettura");
  const settimane = punti.length > 1 && gruppo("scheda", crea("h2", "Settimana per settimana"), lettura,
    grafico({ titolo: "Voto di ogni settimana", barre: true, inizio: lunediDi(inizio), fine: lunediDi(fine) + 6, punti, max: BUONO, unita: "%", colore: "#1f7a54", lettura, larghezza: 7 }),
    legendaVoto());

  const mesi = [];
  for (let data = dataDaNumero(inizio).slice(0, 7); data <= oggi().slice(0, 7);) {
    const [anno, mese] = data.split("-").map(Number);
    const primo = Date.UTC(anno, mese - 1, 1) / 86400000;
    const dopo = Date.UTC(anno, mese, 1) / 86400000;
    const { voto, fatti } = valuta(base, primo, dopo - 1);
    if (voto !== null) {
      const riga = creaBottone("", "mese", () => apriVoto("mese", primo + 14 > fine ? fine : primo + 14));
      const barra = crea("i");
      barra.style.width = voto + "%";
      riga.append(crea("span", fascia(voto, FASCE)[1], "simbolo"),
        gruppo("", gruppo("capo", crea("b", maiuscola(scriviData(primo, { month: "long", year: "numeric" }))), crea("small", quanti(fatti.length, "giorno", "giorni"))), gruppo("pista", barra)),
        crea("b", voto + "%"), icona("destra"));
      mesi.unshift(riga);
    }
    data = dataDaNumero(dopo).slice(0, 7);
  }
  return [settimane, mesi.length > 0 && gruppo("scheda mesi", crea("h2", "Mese per mese"), ...mesi)];
}

function legendaVoto() {
  const legenda = crea("p", undefined, "legenda");
  legenda.append(crea("i"), `Da ${BUONO}% in su: bilanciata`);
  return legenda;
}

// ---------- Motivi e consigli ----------

function schedaConsigli({ consigli }) {
  if (!consigli.length) {
    return gruppo("scheda", crea("h2", "Cosa cambiare"), crea("p", "💚 Niente di importante: continua così.", "tenue"));
  }
  const riga = ({ emoji, togli, metti, perche }) => gruppo("consiglio", crea("span", emoji, "simbolo"),
    gruppo("", togli ? crea("p", "Al posto di: " + togli, "togli") : crea("p", "Aggiungi", "togli"), crea("h3", metti), crea("p", perche, "tenue piccola")));
  const scheda = gruppo("scheda consigli", crea("h2", "Cosa cambiare"),
    crea("p", "Dal consiglio che conta di più. Basta cominciare dal primo.", "tenue piccola"), ...consigli.slice(0, 3).map(riga));
  if (consigli.length > 3) {
    const altri = crea("details");
    altri.append(crea("summary", consigli.length === 4 ? "Vedi un altro consiglio" : `Vedi altri ${consigli.length - 3} consigli`), ...consigli.slice(3).map(riga));
    scheda.append(altri);
  }
  return scheda;
}

function schedaMotivi({ voci }) {
  const conVoto = voci.filter((v) => v.voto !== null);
  const senza = voci.filter((v) => v.voto === null);
  const riga = (v) => {
    const barra = crea("i");
    barra.style.width = Math.max(v.voto, 3) + "%";
    if (v.voto < BUONO) barra.className = v.voto < 55 ? "basso" : "medio";
    return gruppo("motivo", crea("span", v.emoji, "simbolo"),
      gruppo("", gruppo("capo", crea("h3", v.nome), crea("b", String(v.voto))), gruppo("pista", barra), crea("p", v.frase, "tenue piccola")));
  };
  const blocco = (titolo, elenco) => elenco.length > 0 && gruppo("motivi", crea("h3", titolo, "sopratitolo"), ...elenco.map(riga));
  return quandoSiVede(gruppo("scheda", crea("h2", "Perché questo voto"),
    crea("p", "Ogni voce ha un voto da 0 a 100.", "tenue piccola"),
    blocco("🔧 Da migliorare", conVoto.filter((v) => v.voto < BUONO).sort((a, b) => a.voto - b.voto)),
    blocco("✅ Va bene", conVoto.filter((v) => v.voto >= BUONO).sort((a, b) => b.voto - a.voto)),
    senza.length > 0 && crea("p", `Senza voto: ${senza.map((v) => `${v.nome.toLowerCase()} (${v.frase.toLowerCase().replace(/\.$/, "")})`).join("; ")}.`, "tenue piccola")));
}

const FONTI = [
  ["Porzioni e frequenze, Smartfood-IEO", "https://www.smartfood.ieo.it/media/p02bkul0/smartfood-tab-porzioni-e-frequenze-completa.pdf"],
  ["Linee guida CREA, Istituto Superiore di Sanità", "https://www.epicentro.iss.it/alimentazione/linee-guida-sana-alimentazione-crea-2018"],
  ["Dieta sana, OMS", "https://www.who.int/news-room/fact-sheets/detail/healthy-diet"],
];

function comeFunziona() {
  const scheda = crea("details", undefined, "scheda strumento");
  const titolo = crea("summary", undefined, "con-icona");
  titolo.append(tessera("nota", "blu"), crea("span", "Come funziona il voto", "titolo"));
  const fonti = crea("p", "Fonti: ", "tenue fonti");
  FONTI.forEach(([nome, indirizzo], i) => {
    const collegamento = crea("a", nome);
    Object.assign(collegamento, { href: indirizzo, target: "_blank", rel: "noopener noreferrer" });
    fonti.append(i ? "; " : "", collegamento);
  });
  fonti.append(".");
  scheda.append(titolo,
    crea("p", "È un calcolo con regole fisse, fatto sul telefono. Legge i cibi che hai scritto e li confronta con le linee guida italiane e dell’OMS.", "tenue"),
    crea("p", "Contano di più verdura, nutrienti, fonti di proteine, fibre e dolci. Contano poco la quantità di calorie e proteine, e il peso.", "tenue"),
    crea("p", "Le calorie non si confrontano con il tuo obiettivo, ma con quelle che mangiavi di solito in quei giorni.", "tenue"),
    crea("p", "Nei periodi lunghi conta la media, ma anche quanto sei costante.", "tenue"),
    crea("p", "Se mancano i grammi uso una porzione normale, quindi il voto è indicativo. Non vede sale, cottura e acqua, e non sostituisce un medico o un dietista.", "tenue"),
    fonti);
  return scheda;
}

// ---------- Avvio ----------

// Nei momenti liberi prepara le emoji (la prima volta il telefono ci mette un po') e studia i pasti già scritti:
// così, quando apri la pagina, è quasi tutto pronto
function preparaVoti() {
  const coda = Object.values(leggiCassetto(CHIAVE_GIORNI)).filter(giaCompilato);
  const faccine = ["🌟", "😊😐🧭", "⚖️🌿🔧", "🥦🍎🌾🍞", "🍪🐟🍕🫒", "🌈🔥💪🎯", "😋👍🧩✅", "🥩🥓🥚🫘"];
  const prova = crea("div", undefined, "prova-emoji"); // c'è ma non si vede
  prova.setAttribute("aria-hidden", "true");
  document.body.append(prova);
  const quandoLibero = window.requestIdleCallback || ((fare) => setTimeout(() => fare({ timeRemaining: () => 5 }), 60));
  quandoLibero(function studia(tempo) {
    if (faccine.length) {
      const pezzo = faccine.shift();
      prova.replaceChildren(crea("span", pezzo, "faccia"), crea("span", pezzo, "simbolo"), crea("b", pezzo));
      return quandoLibero(studia);
    }
    prova.remove();
    while (coda.length && tempo.timeRemaining() > 4) fattiGiorno(coda.pop());
    if (coda.length) quandoLibero(studia);
  });
}
// Collega i pulsanti. La chiama app.js, quando il resto è pronto
function avviaValutazione() {
  const bottoni = [...trova("periodi-voto").children];
  for (const bottone of bottoni) {
    bottone.addEventListener("click", () => {
      const prima = bottoni.findIndex((altro) => altro.dataset.periodo === periodoVoto);
      periodoVoto = bottone.dataset.periodo;
      mostraValutazione(Math.sign(bottoni.indexOf(bottone) - prima));
      if (scrollY > 0) scrollTo(0, 0);
    });
  }
  trova("voto-prima").addEventListener("click", () => spostaVoto(-1));
  trova("voto-dopo").addEventListener("click", () => spostaVoto(1));
  sfogliaCol(trova("contenuto-valutazione"), spostaVoto);
  setTimeout(preparaVoti, 1200);
}