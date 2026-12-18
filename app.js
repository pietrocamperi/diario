// ╔══════════════════════════════════════════════════════════════════════╗
// ║  REGOLA PERMANENTE                                                   ║
// ║  Non mostrare mai l'email dell'utente nell'interfaccia              ║
// ║  Né schermate, né menu, saluti, titoli, caricamenti o errori.        ║
// ║  Se un giorno servisse per un accesso, resta nel codice, mai a video.║
// ╚══════════════════════════════════════════════════════════════════════╝

// Il funzionamento del diario: schermate, salvataggio, grafici.
// I dati restano nel "localStorage", il cassetto del browser: niente viene spedito.
// parser.js legge il riassunto del giorno, giornata.js unisce i pasti di una giornata fatta a pezzi,
// storico.js legge il file delle vecchie note, animazioni.js fa muovere le cose,
// regole.js calcola i voti della dieta e valutazione.js li mostra; corpo.js calcola la corporatura.

const CHIAVE_GIORNI = "diario.giorni";
const CHIAVE_OBIETTIVI = "diario.obiettivi";
const CHIAVE_COPIA = "diario.ultima-copia"; // solo la data dell'ultima copia esportata

// ---------- Piccoli aiutanti ----------

// Trova un pezzo della pagina grazie al suo "id" (il suo nome)
const trova = (id) => document.getElementById(id);

// Crea un pezzo di pagina con un testo dentro
function crea(tipo, testo, classe) {
  const elemento = document.createElement(tipo);
  if (testo !== undefined) elemento.textContent = testo;
  if (classe) elemento.className = classe;
  return elemento;
}

// Crea un contenitore con altri pezzi dentro
function gruppo(classe, ...dentro) {
  const elemento = crea("div", undefined, classe);
  elemento.append(...dentro.filter(Boolean));
  return elemento;
}

function creaBottone(testo, classe, azione) {
  const bottone = crea("button", testo, classe);
  bottone.type = "button";
  bottone.addEventListener("click", azione);
  return bottone;
}

// Crea un pezzo di disegno SVG con le sue misure
function disegna(tipo, misure, testo) {
  const elemento = document.createElementNS("http://www.w3.org/2000/svg", tipo);
  for (const nome in misure) elemento.setAttribute(nome, misure[nome]);
  if (testo !== undefined) elemento.textContent = testo;
  return elemento;
}

// Messaggio breve che sparisce da solo. "riuscito" aggiunge la spunta
let orologioMessaggio;
function segnala(testo, riuscito = false) {
  const riquadro = trova("messaggio");
  riquadro.lastElementChild.textContent = testo;
  riquadro.classList.toggle("riuscito", riuscito);
  riquadro.classList.add("visibile");
  clearTimeout(orologioMessaggio);
  orologioMessaggio = setTimeout(() => riquadro.classList.remove("visibile"), 2600);
}

// Finestra con una domanda. Risponde vero solo se tocchi il pulsante di conferma,
// falso con l'altro pulsante, null se la chiudi col tasto "indietro"
function chiedi(testo, conferma, pericolo, rifiuta = "Annulla") {
  const finestra = trova("finestra");
  trova("finestra-testo").textContent = testo;
  trova("finestra-si").textContent = conferma;
  trova("finestra-si").className = pericolo ? "principale pericolo" : "principale";
  trova("finestra-no").hidden = false;
  trova("finestra-no").textContent = rifiuta;
  trova("finestra-no").parentElement.classList.remove("solo");
  finestra.returnValue = "";
  finestra.showModal();
  return new Promise((fatto) => {
    finestra.addEventListener("close", () => fatto(finestra.returnValue ? finestra.returnValue === "si" : null), { once: true });
  });
}

// Finestra che spiega un problema, con il solo pulsante "Ho capito"
function avvisa(testo) {
  const risposta = chiedi(testo, "Ho capito");
  trova("finestra-no").hidden = true;
  trova("finestra-no").parentElement.classList.add("solo");
  return risposta;
}

// ---------- Cassetto ----------

function leggiCassetto(chiave) {
  const testo = localStorage.getItem(chiave);
  return testo ? JSON.parse(testo) : {};
}

function scriviCassetto(chiave, valore) {
  localStorage.setItem(chiave, JSON.stringify(valore));
}

// ---------- Numeri e date ----------

// "1.000" e "1000" valgono mille; "123,0" vale 123.
// Casella vuota = null (manca). Testo che non è un numero = NaN (errore).
function leggiNumero(testo) {
  let t = String(testo).trim();
  if (t === "") return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

// Per le caselle da modificare: 70.5 diventa "70,5"
const scriviNumero = (numero) => (numero == null ? "" : String(numero).replace(".", ","));

// Per leggere comodamente: 2730 diventa "2.730"
const bello = (numero) =>
  numero.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" });

// Ogni data diventa un numero progressivo: così contare i giorni è facile
const numeroGiorno = (data) => Date.parse(data) / 86400000;
const dataDaNumero = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const lunediDi = (n) => n - ((n + 3) % 7); // il giorno numero 0 era un giovedì
const scriviData = (n, come) =>
  new Date(n * 86400000).toLocaleDateString("it-IT", { timeZone: "UTC", ...come });
const dataBreve = (n) => scriviData(n, { day: "numeric", month: "short" });

function oggi() {
  const d = new Date();
  const mese = String(d.getMonth() + 1).padStart(2, "0");
  const giorno = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mese}-${giorno}`;
}

function titoloData(data) {
  const distanza = numeroGiorno(oggi()) - numeroGiorno(data);
  if (distanza === 0) return "Oggi";
  if (distanza === 1) return "Ieri";
  const come = { weekday: "short", day: "numeric", month: "long" };
  if (data.slice(0, 4) !== oggi().slice(0, 4)) come.year = "numeric";
  const testo = scriviData(numeroGiorno(data), come);
  return testo[0].toUpperCase() + testo.slice(1);
}

// ---------- Obiettivi ----------

const CASELLE_OBIETTIVI = ["kcal-min", "kcal-max", "proteine-min", "proteine-max", "fibre-min", "fibre-max", "peso-min", "peso-max"];

// Prima le proteine avevano un solo numero: diventa il minimo del nuovo intervallo
function aggiornaObiettivi(obiettivi) {
  if ("proteine-obiettivo" in obiettivi && !("proteine-min" in obiettivi)) {
    return { ...obiettivi, "proteine-min": obiettivi["proteine-obiettivo"] };
  }
  return obiettivi;
}

const leggiObiettivi = () => aggiornaObiettivi(leggiCassetto(CHIAVE_OBIETTIVI));

function mostraObiettivi() {
  const obiettivi = leggiObiettivi();
  for (const id of CASELLE_OBIETTIVI) trova(id).value = scriviNumero(obiettivi[id]);
}

// La pagina "Altro": obiettivi e da quanto tempo non esporti una copia
function mostraAltro(verso, ritardo) {
  daCheParte(trova("contenuto-altro"), 0, ritardo);
  mostraObiettivi();
  mostraUltimaCopia();
}

function mostraUltimaCopia() {
  const data = localStorage.getItem(CHIAVE_COPIA);
  trova("ultima-copia").hidden = !data;
  if (!data) return;
  const giorni = numeroGiorno(oggi()) - numeroGiorno(data);
  trova("ultima-copia").textContent = "Ultima copia: " +
    (giorni <= 0 ? "oggi" : giorni === 1 ? "ieri" : `${bello(giorni)} giorni fa`);
}

function salvaObiettivi() {
  const obiettivi = {};
  for (const id of CASELLE_OBIETTIVI) {
    const numero = leggiNumero(trova(id).value);
    if (Number.isNaN(numero)) return avvisa("Negli obiettivi scrivi solo numeri.");
    obiettivi[id] = numero;
  }
  for (const id of ["peso-min", "peso-max"]) if (problemaPeso(obiettivi[id])) return avvisa(problemaPeso(obiettivi[id]));
  for (const nome of ["kcal", "proteine", "fibre", "peso"]) {
    const [min, max] = [obiettivi[nome + "-min"], obiettivi[nome + "-max"]];
    if (min !== null && max !== null && min > max) return avvisa(`Negli obiettivi (${nome}) il primo numero deve essere il più piccolo.`);
  }
  scriviCassetto(CHIAVE_OBIETTIVI, obiettivi);
  rispondi(trova("bottone-impostazioni"), "Obiettivi salvati");
}

// "sopra", "sotto" o "in linea". Senza obiettivo non dice niente.
function confronta(valore, minimo, massimo) {
  if (valore == null || (minimo == null && massimo == null)) return "";
  if (minimo != null && valore < minimo) return "sotto";
  if (massimo != null && valore > massimo) return "sopra";
  return "in linea";
}

// La frase completa, per esempio "sotto di 870 kcal"
function fraseEsito(valore, minimo, massimo, unita) {
  const esito = confronta(valore, minimo, massimo);
  if (esito === "sotto") return `↓ sotto di ${bello(minimo - valore)} ${unita}`;
  if (esito === "sopra") return `↑ sopra di ${bello(valore - massimo)} ${unita}`;
  return esito && "✓ in linea";
}

// ---------- Schede usate in più schermate ----------

// Per ogni pasto la sua icona e il suo colore
const ICONE_PASTI = [
  ...Object.entries(PASTI).map(([chiave, { icona, colore }]) => [new RegExp("^" + chiave, "i"), icona, colore]),
  [/^spuntino/i, "mela", "rosa"], [/^dopo/i, "foglia", "verde"], [/workout/i, "manubrio", "blu"],
];

const tessera = (nome, colore) => {
  const quadratino = crea("span", undefined, "tessera " + colore);
  quadratino.append(icona(nome));
  return quadratino;
};

// "Pane (100g) + Miele (10g)" si legge meglio così: "Pane 100g · Miele 10g", con i grammi in grigio
function testoCibi(cibi) {
  const riga = crea("p", undefined, "cibi");
  cibi.split(/\s\+\s(?![^()]*\))/).forEach((voce, i) => {
    // Lo spazio speciale \u00A0 non va a capo: il puntino e i grammi restano attaccati al loro cibo
    if (i) riga.append("\u00A0", crea("i", "·"), " ");
    const [, nome, quanto] = voce.trim().match(/^([^()]+?)((?:\s*\([^()]+\))+)$/) || [null, voce.trim(), ""];
    riga.append(nome);
    if (quanto) riga.append("\u00A0", crea("small", quanto.replace(/[()]/g, " ").replace(/\s+/g, " ").trim()));
  });
  return riga;
}

function schedaPasto(pasto) {
  const [, nomeIcona, colore] = ICONE_PASTI.find(([regola]) => regola.test(pasto.nome)) || [null, "posate", "verde"];
  const valori = [];
  for (const campo of ["proteine", "grassi", "carboidrati", "fibre"]) {
    if (pasto[campo] == null) continue;
    const circa = pasto.stimati && MACRO[campo].stimabile ? "~" : ""; // stimati dai cibi, non scritti nel riassunto
    const valore = crea("span", `${circa}${bello(pasto[campo])} g ${campo}`);
    valore.style.setProperty("--colore", MACRO[campo].colore);
    valori.push(valore);
  }
  let calorie = null;
  if (pasto.kcal != null) {
    calorie = crea("b", bello(pasto.kcal));
    calorie.append(crea("small", " kcal"));
  }
  return gruppo("pasto",
    tessera(nomeIcona, colore),
    gruppo("capo", crea("h3", pasto.nome), calorie),
    gruppo("testo",
      pasto.cibi && testoCibi(pasto.cibi),
      valori.length > 0 && gruppo("valori", ...valori)));
}

// L'anello verde, pieno da 0 a 1. Restituisce il disegno e il velo che lo scopre
let anelli = 0; // ogni anello ha la sua sfumatura, con un nome diverso
function disegnaAnello(pieno, ritardo) {
  const giro = 2 * Math.PI * 84;
  const cerchio = { cx: 94, cy: 94, r: 84, fill: "none", "stroke-width": 15 };
  const anello = disegna("svg", { viewBox: "0 0 188 188", width: 188, height: 188, "aria-hidden": true });
  anello.append(disegna("circle", { ...cerchio, stroke: "#e8f0ea" }));
  if (pieno <= 0) return [anello, null];
  const nome = "sfumatura-" + ++anelli;
  const sfumatura = disegna("linearGradient", { id: nome, x1: 0, y1: 0, x2: 1, y2: 1 });
  sfumatura.append(disegna("stop", { offset: 0, "stop-color": "#175c40" }), disegna("stop", { offset: 1, "stop-color": "#36a274" }));
  anello.append(sfumatura, disegna("circle", {
    ...cerchio, class: "pieno", stroke: `url(#${nome})`, "stroke-linecap": "round",
    "stroke-dasharray": `${giro * pieno} ${giro}`, transform: "rotate(-90 94 94)",
  }));
  const velo = calma.matches || document.hidden ? null : scopriAnello(pieno, ["#1f6e4d", pieno > 0.85 ? "#1f6e4d" : "#29835d"], ritardo);
  return [anello, velo];
}

// I totali del giorno, sempre in rosso, con accanto "sopra", "sotto" o "in linea".
// In una giornata incompleta il confronto con gli obiettivi non c'è: i numeri sono solo "finora"
function schedaTotali(totali, ritardo = 0, parziale = false) {
  const obiettivi = leggiObiettivi();
  const parte = (valore, traguardo) =>
    valore == null || !traguardo ? 0 : Math.min(valore / traguardo, 1);

  const minimo = obiettivi["kcal-min"] ?? obiettivi["kcal-max"];
  const [anello, velo] = disegnaAnello(parte(totali.kcal, minimo), ritardo);
  const esitoKcal = parziale ? "Totale fin qui" : fraseEsito(totali.kcal, obiettivi["kcal-min"], obiettivi["kcal-max"], "kcal");
  const numero = crea("span", "—", "totale");
  if (totali.kcal != null) contaFino(numero, totali.kcal, { ritardo: ritardo + 100 });
  const calorie = gruppo("anello", anello, velo,
    gruppo("centro", numero, crea("small", minimo ? `di ${bello(minimo)} kcal` : "kcal")),
    esitoKcal && crea("p", esitoKcal, "esito"));

  function misura(campo) {
    const { nome, colore, min, max, stimabile } = MACRO[campo];
    const valore = totali[campo];
    const traguardo = obiettivi[min] ?? obiettivi[max];
    const barra = crea("i");
    barra.style.width = parte(valore, traguardo) * 100 + "%";
    barra.style.background = colore;
    const esito = !parziale && fraseEsito(valore, obiettivi[min], obiettivi[max], "g");
    const circa = stimabile && totali.stimati ? "~" : "";
    const elemento = gruppo("misura", crea("span", nome, "nome"),
      crea("span", valore == null ? "—" : `${circa}${bello(valore)} g`, "totale"),
      traguardo && gruppo("pista", barra),
      esito && crea("p", esito, "esito"));
    elemento.style.setProperty("--colore", colore);
    return elemento;
  }

  const altri = totali.grassi != null || totali.carboidrati != null;
  return gruppo("scheda totali", calorie,
    gruppo("misure", ...["proteine", "fibre", ...(altri ? ["grassi", "carboidrati"] : [])].map(misura)),
    altri && totali.stimati && crea("p", "~ stima fatta dai cibi", "tenue piccola nota-stima"));
}

// Peso e nota, solo se ci sono
function schedaAltro(giorno) {
  const righe = [];
  if (giorno.peso != null) {
    const valore = crea("b", bello(giorno.peso));
    valore.append(crea("small", " kg"));
    righe.push(gruppo("voce", tessera("bilancia", "verde"), gruppo("", crea("p", "Peso", "nome")), valore));
  }
  if (giorno.nota) {
    righe.push(gruppo("voce", tessera("nota", "ambra"),
      gruppo("", crea("p", "Nota", "nome"), crea("p", giorno.nota, "scritto"))));
  }
  return righe.length ? gruppo("scheda voci", ...righe) : null;
}

function schedaAvvisi(avvisi, titolo, aperta) {
  if (!avvisi || !avvisi.length) return null;
  const scheda = crea("details", undefined, "scheda avvisi");
  scheda.open = aperta;
  scheda.append(crea("summary", titolo || `⚠️ Da controllare (${avvisi.length})`));
  for (const avviso of avvisi) scheda.append(crea("p", avviso));
  return scheda;
}

// ---------- Giornate fatte a pezzi (i conti sono in giornata.js) ----------

// I quattro pasti: quelli che ci sono e quelli che mancano.
// "tocca" riceve il pasto mancante che hai toccato; senza, i riquadri si guardano soltanto
function quattroPasti(giorno, tocca) {
  const mancanti = pastiMancanti(giorno);
  return gruppo("quattro", ...Object.entries(PASTI).map(([chiave, { icona: disegno, colore }]) => {
    const manca = mancanti.includes(chiave);
    const riquadro = manca && tocca ? creaBottone("", "", () => tocca(chiave)) : crea("div");
    riquadro.className = manca ? "manca" : "presente";
    const segno = tessera(manca && tocca ? "piu" : disegno, colore);
    riquadro.append(segno, crea("b", maiuscola(chiave)), crea("small", manca ? "manca" : "c\u2019è"));
    if (manca && tocca) riquadro.setAttribute("aria-label", `${maiuscola(chiave)}: manca. Aggiungi`);
    return riquadro;
  }));
}

// In cima a una giornata incompleta: cosa c'è, cosa manca e come finirla
function schedaParziale(giorno) {
  const mancanti = pastiMancanti(giorno);
  const eOggi = giorno.data === oggi();
  return gruppo("scheda parziale",
    gruppo("con-conto", crea("h2", eOggi ? "Giornata in corso" : "Giornata incompleta"),
      crea("span", `${4 - mancanti.length} su 4`, "conto")),
    crea("p", mancanti.length ? `Manca${mancanti.length > 1 ? "no" : ""} ${elenca(mancanti)}. I totali contano solo quello che c\u2019è.`
      : "Ci sono tutti i pasti.", "tenue piccola"),
    quattroPasti(giorno, (chiave) => aggiungiPer(giorno.data, [chiave])),
    mancanti.length > 0 && creaBottone(mancanti.length > 1 ? "Aggiungi quello che manca" : `Aggiungi ${mancanti[0]}`, "principale",
      () => aggiungiPer(giorno.data, mancanti)),
    creaBottone("È completa così", "secondario leggero", () => segnaCompleta(giorno.data)));
}

function segnaCompleta(data) {
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  delete giorni[data].parziale;
  scriviCassetto(CHIAVE_GIORNI, giorni);
  mostraDiario();
  scrollTo(0, 0);
  segnala("Giornata completa", true);
}

const pezziDelGiorno = (giorno, avvisiAperti, ritardo) => [
  schedaTotali(giorno.totali, ritardo, giorno.parziale),
  schedaAvvisi(giorno.avvisi, "", avvisiAperti),
  giorno.pasti.length > 0 && gruppo("scheda pasti", ...giorno.pasti.map(schedaPasto)),
  schedaAltro(giorno),
].filter(Boolean);

// ---------- Schermate ----------

let scelto = oggi();          // il giorno aperto nel diario
let periodo = "settimana";    // nell'andamento: settimana, mese o tutto
let ancora = numeroGiorno(oggi()); // un giorno dentro il periodo mostrato
let macroScelto = "proteine"; // il macronutriente nel grafico
let bozza = null;             // giornata in attesa di conferma
let dataProposta = null;      // giorno da cui hai toccato "Aggiungi"
let parte = null;             // i pasti da aggiungere, per esempio ["colazione"]. null = tutta la giornata
let inCorrezione = null;
let daImportare = null;

const VISTE = {
  diario: mostraDiario,
  aggiungi: mostraModulo,
  andamento: mostraAndamento,
  valutazione: mostraValutazione, // è in valutazione.js
  altro: mostraAltro,
  correggi: mostraCorrezione,
};

// Lo sfondo verde è alto quanto la testata della pagina aperta
let altezzaTestata = 190;
function misuraTestata() {
  const testata = document.querySelector(".vista:not([hidden], .esce) > .testata");
  if (!testata || testata.offsetHeight === altezzaTestata) return;
  altezzaTestata = testata.offsetHeight;
  trova("telo").style.transform = `translateY(${altezzaTestata - trova("telo").offsetHeight}px)`;
}

// "subito" salta il passaggio animato: serve quando la pagina è coperta dalla festa
let vistaAperta = null;
function mostraVista(subito = false, ritardo = 0) {
  let nome = location.hash.slice(1);
  if (!VISTE[nome] || (nome === "correggi" && !inCorrezione)) nome = "diario";
  const ordine = Object.keys(VISTE);
  const prima = vistaAperta;
  vistaAperta = nome;

  function mostra() {
    for (const altra in VISTE) {
      const vista = trova("vista-" + altra);
      if (!vista.matches(".esce")) vista.hidden = altra !== nome;
    }
    const voci = [...document.querySelectorAll(".barra a")];
    for (const voce of voci) {
      if (voce.hash === "#" + nome) voce.setAttribute("aria-current", "page");
      else voce.removeAttribute("aria-current");
    }
    const posto = voci.findIndex((voce) => voce.hash === "#" + nome);
    document.querySelector(".barra").classList.toggle("nessuna", posto < 0);
    if (posto >= 0) document.querySelector(".barra").style.setProperty("--posto", posto);
    VISTE[nome](0, ritardo);
    misuraTestata();
    scrollTo(0, 0);
  }
  if (subito || !prima || prima === nome) cambia(null, mostra);
  // "Correggi" è dentro il diario: si entra in avanti e si torna indietro
  else cambia(trova("vista-" + prima), mostra, Math.sign(ordine.indexOf(nome) - ordine.indexOf(prima)));
}

function vai(nome) {
  if (location.hash === "#" + nome) mostraVista();
  else location.hash = nome;
}

// Come "vai", ma senza passaggio animato
function vaiSubito(nome, ritardo) {
  if (location.hash !== "#" + nome) history.pushState(null, "", "#" + nome);
  mostraVista(true, ritardo);
}

// ---------- Diario ----------

function scegliGiorno(data) {
  if (data === scelto) return;
  const verso = Math.sign(numeroGiorno(data) - numeroGiorno(scelto));
  scelto = data;
  mostraDiario(verso);
  scivola(trova("titolo-data"), verso);
  if (scrollY > 0) scrollTo(0, 0);
}

// I sette giorni in alto. I pulsanti restano gli stessi: così la pastiglia bianca può scivolare
let lunediMostrato = null;
function mostraStriscia(giorni) {
  const striscia = trova("striscia");
  const lunedi = lunediDi(numeroGiorno(scelto));
  while (striscia.children.length < 7) {
    const bottone = creaBottone("", "", () => scegliGiorno(bottone.dataset.data));
    bottone.append(crea("small"), crea("span"), crea("i"));
    striscia.append(bottone);
  }
  [...striscia.children].forEach((bottone, i) => {
    const n = lunedi + i;
    const data = dataDaNumero(n);
    const compilato = giaCompilato(giorni[data]);
    bottone.dataset.data = data;
    bottone.classList.toggle("compilato", compilato);
    const aMeta = compilato && Boolean(giorni[data].parziale);
    bottone.classList.toggle("a-meta", aMeta);
    bottone.classList.toggle("solo-altro", Boolean(giorni[data]) && !compilato); // solo peso o nota
    bottone.classList.toggle("oggi", data === oggi());
    bottone.classList.toggle("domani", data > oggi());
    bottone.setAttribute("aria-pressed", data === scelto);
    bottone.setAttribute("aria-label",
      scriviData(n, { weekday: "long", day: "numeric", month: "long" }) + (aMeta ? ", incompleto" : compilato ? ", compilato" : ""));
    bottone.children[0].textContent = scriviData(n, { weekday: "short" }).slice(0, 3);
    bottone.children[1].textContent = String(Number(data.slice(8)));
    if (lunediMostrato !== null && lunediMostrato !== lunedi) scivola(bottone, Math.sign(lunedi - lunediMostrato), 340);
  });
  striscia.style.setProperty("--posto", numeroGiorno(scelto) - lunedi);
  lunediMostrato = lunedi;
}

function mostraDiario(verso = 0, ritardo = 0) {
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  const eOggi = scelto === oggi();
  trova("titolo-data").firstElementChild.textContent = titoloData(scelto);
  trova("sopra-data").textContent = scriviData(numeroGiorno(scelto), { weekday: "long", day: "numeric", month: "long" });
  trova("sopra-data").hidden = !eOggi;
  trova("torna-oggi").hidden = eOggi;
  trova("data-scelta").value = scelto;
  mostraStriscia(giorni);

  const dove = trova("contenuto-diario");
  const giorno = giorni[scelto];
  daCheParte(dove, verso, ritardo);
  if (giaCompilato(giorno)) {
    const pezzi = pezziDelGiorno(giorno, false, ritardo);
    if (giorno.parziale) pezzi.unshift(schedaParziale(giorno));
    if (giorno.parziale && eOggi && giorno.peso == null) pezzi.push(schedaPesoVeloce());
    dove.replaceChildren(...pezzi, azioniGiorno(giorno));
    return;
  }
  // Niente pasti né totali: se c'è solo il peso o una nota, li mostro sotto l'invito
  const invito = eOggi ? schedeOggi(giorni) : [schedaVuota()];
  dove.replaceChildren(...invito, ...(giorno ? [schedaAltro(giorno), azioniGiorno(giorno)] : []).filter(Boolean));
}

function azioniGiorno(giorno) {
  const cancella = creaBottone("", "secondario leggero", () => cancellaGiorno(giorno.data));
  cancella.append(icona("cestino"), "Cancella");
  const correggi = creaBottone("", "secondario", () => {
    inCorrezione = JSON.parse(JSON.stringify(giorno)); // una copia: se annulli, l'originale non cambia
    vai("correggi");
  });
  correggi.append(icona("matita"), "Correggi");
  return gruppo("azioni", cancella, correggi);
}

// Apre "Aggiungi" già pronto per quel giorno, e se serve solo per alcuni pasti
function aggiungiPer(data, pasti = null) {
  dataProposta = data;
  parte = pasti;
  vai("aggiungi");
}

// Un giorno senza niente, diverso da oggi
function schedaVuota() {
  if (scelto > oggi()) {
    return gruppo("scheda vuoto", tessera("calendario", "verde"),
      crea("h2", "Questo giorno deve arrivare"),
      crea("p", "Quando sarà il momento, lo troverai qui ad aspettarti.", "tenue"),
      creaBottone("Torna a oggi", "secondario", () => scegliGiorno(oggi())));
  }
  const data = scelto;
  return gruppo("scheda vuoto", tessera("nota", "ambra"),
    crea("h2", "Pagina ancora bianca"),
    crea("p", "Se hai il riassunto di questo giorno, incollalo: i numeri si compilano da soli.", "tenue"),
    creaBottone("Aggiungi giornata", "principale", () => aggiungiPer(data)));
}

// ---------- Oggi ancora da scrivere ----------

const SALUTI = {
  notte: ["Buonanotte", "È passata mezzanotte e la pagina è già quella nuova. Scrivila con calma, quando vuoi."],
  mattina: ["Buongiorno", "La pagina di oggi è ancora bianca. Puoi compilarla stasera, oppure domani."],
  pomeriggio: ["Buon pomeriggio", "La giornata è ancora in corso. Quando avrai il riassunto, bastano pochi secondi."],
  sera: ["Buonasera", "Com'è andata oggi? Incolla il riassunto e la pagina si compila da sola."],
};

function momento() {
  const ora = new Date().getHours();
  return ora < 5 ? "notte" : ora < 12 ? "mattina" : ora < 18 ? "pomeriggio" : "sera";
}

// Al posto di una pagina vuota: un saluto, il pulsante giusto, il peso al volo e i giorni rimasti indietro.
// Sparisce da solo appena la giornata di oggi ha pasti o totali.
let momentoMostrato = null;
function schedeOggi(giorni) {
  const adesso = numeroGiorno(oggi());
  const primo = Object.keys(giorni).filter((data) => giaCompilato(giorni[data])).sort()[0];
  const indietro = [];
  for (let n = adesso - 1; n >= adesso - 7; n--) {
    const giorno = giorni[dataDaNumero(n)];
    if (primo && n >= numeroGiorno(primo) && (!giaCompilato(giorno) || giorno.parziale)) indietro.push(n);
  }
  momentoMostrato = momento();
  // Di solito la giornata si compila il giorno dopo: fino a sera, se manca ieri, propongo prima ieri
  const primaIeri = indietro[0] === adesso - 1 && momentoMostrato !== "sera";
  const [saluto, frase] = SALUTI[momentoMostrato];
  const ieri = giorni[dataDaNumero(adesso - 1)];
  const mancaIeri = primaIeri && ieri && ieri.parziale ? pastiMancanti(ieri) : [];

  const scena = trova("disegno-oggi").content.firstElementChild.cloneNode(true);
  scena.classList.add(momentoMostrato === "notte" ? "sera" : momentoMostrato);
  scena.classList.toggle("con-ieri", giaCompilato(giorni[dataDaNumero(adesso - 1)])); // la pagina di sinistra è ieri

  const scheda = gruppo("scheda oggi-vuoto", scena,
    gruppo("parole", crea("h2", saluto),
      crea("p", mancaIeri.length ? `La giornata di ieri è a metà: manca${mancaIeri.length > 1 ? "no" : ""} ${elenca(mancaIeri)}. Puoi finirla adesso.`
        : primaIeri ? "Manca ancora la giornata di ieri. Se hai il riassunto mettila adesso: oggi può aspettare." : frase)),
    gruppo("scelte",
      primaIeri && creaBottone(mancaIeri.length ? "Completa ieri" : "Compila ieri", "principale",
        () => aggiungiPer(dataDaNumero(adesso - 1), mancaIeri.length ? mancaIeri : null)),
      creaBottone(primaIeri ? "Aggiungi oggi" : "Aggiungi la giornata di oggi", primaIeri ? "secondario" : "principale", () => aggiungiPer(oggi())),
      creaBottone("Aggiungi solo una parte", "secondario leggero", () => aggiungiPer(oggi(), parteDelMomento(oggi())))));

  const altri = primaIeri ? indietro.slice(1) : indietro;
  const recupero = altri.length > 0 && gruppo("scheda",
    crea("h2", "Giorni da recuperare"),
    crea("p", "Se hai i riassunti, tocca un giorno per aggiungerlo.", "tenue piccola"),
    gruppo("giorni-indietro", ...altri.reverse().map((n) => {
      const aMeta = giorni[dataDaNumero(n)]?.parziale; // incompleto: prima si guarda cosa c'è già
      const bottone = creaBottone("", aMeta ? "a-meta" : "", () => (aMeta ? scegliGiorno : aggiungiPer)(dataDaNumero(n)));
      bottone.setAttribute("aria-label", (aMeta ? "Completa " : "Aggiungi ") + scriviData(n, { weekday: "long", day: "numeric", month: "long" }));
      bottone.append(crea("small", scriviData(n, { weekday: "short" }).slice(0, 3)), String(Number(dataDaNumero(n).slice(8))));
      return bottone;
    })));

  const giorno = giorni[oggi()];
  return [scheda, (!giorno || giorno.peso == null) && schedaPesoVeloce(), recupero].filter(Boolean);
}

// Il peso di oggi senza passare da "Aggiungi"
function schedaPesoVeloce() {
  const input = crea("input");
  Object.assign(input, { id: "peso-oggi", type: "text", inputMode: "decimal", autocomplete: "off" });
  const etichetta = crea("label", undefined, "con-icona");
  etichetta.htmlFor = input.id;
  etichetta.append(tessera("bilancia", "verde"), crea("span", "Peso di oggi"));
  const bottone = crea("button", "Segna", "principale");
  const modulo = crea("form");
  modulo.append(gruppo("con-unita", input, crea("span", "kg")), bottone);
  modulo.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const peso = leggiNumero(input.value);
    const problema = peso === null ? "Scrivi il peso in kg, per esempio 70,5." : problemaPeso(peso);
    if (problema) return avvisa(problema);
    const giorni = leggiCassetto(CHIAVE_GIORNI);
    const data = oggi();
    const pesoPrima = ultimoPeso(giorni, data);
    giorni[data] ||= { data, pasti: [], totali: {}, peso: null, nota: "" };
    giorni[data].peso = peso;
    scriviCassetto(CHIAVE_GIORNI, giorni);
    input.blur(); // chiude la tastiera
    festeggia({ titolo: "Peso segnato", dettaglio: quando(data), peso, pesoPrima, da: bottone }, (ritardo) => {
      scelto = data;
      vaiSubito("diario", ritardo);
    });
  });
  return gruppo("scheda peso-veloce", etichetta, modulo);
}

// Il messaggio se il peso non va bene, altrimenti niente
function problemaPeso(peso) {
  if (Number.isNaN(peso)) return "Il peso deve essere un numero, per esempio 70,5.";
  if (peso !== null && (peso < 20 || peso > 300)) return "Questo peso non sembra giusto. Scrivilo in kg, per esempio 70,5.";
  return "";
}

// L'ultima pesata prima di quel giorno: serve solo per far partire il numero da lì
function ultimoPeso(giorni, data) {
  const prima = Object.keys(giorni).filter((d) => d < data && giorni[d].peso != null).sort().pop();
  return prima ? giorni[prima].peso : null;
}

// "Oggi, 16 dicembre"
function quando(data) {
  const titolo = titoloData(data);
  return ["Oggi", "Ieri"].includes(titolo)
    ? `${titolo}, ${scriviData(numeroGiorno(data), { day: "numeric", month: "long" })}` : titolo;
}

async function cancellaGiorno(data) {
  if (!await chiedi(`Cancello ${titoloData(data).toLowerCase()}? Non si può recuperare.`, "Cancella", true)) return;
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  delete giorni[data];
  scriviCassetto(CHIAVE_GIORNI, giorni);
  await portaVia(trova("contenuto-diario"));
  mostraDiario();
  scrollTo(0, 0);
  segnala("Giorno cancellato", true);
}

// ---------- Aggiungi ----------

function mostraModulo(verso, ritardo) {
  daCheParte(trova("modulo"), 0, ritardo);
  trova("sopra-aggiungi").textContent = dataProposta && dataProposta !== oggi()
    ? "Per " + quando(dataProposta).replace(/^./, (lettera) => lettera.toLowerCase()) : "Incolla, controlla, salva";
  trova("modulo").hidden = false;
  mostraParti();
  trova("anteprima").hidden = !trova("anteprima").matches(".esce");
}

// Le parti di giornata proposte. La giornata intera è sempre la prima scelta
const PARTI = [["colazione", "pranzo"], ["merenda", "cena"], ["colazione", "pranzo", "merenda"]];
const uguali = (a, b) => a && b && a.join() === b.join();

// Cosa starai per aggiungere? Se la giornata è a metà, quello che manca; altrimenti dipende dall'ora
function parteDelMomento(data) {
  const giorno = leggiCassetto(CHIAVE_GIORNI)[data];
  if (giorno && giorno.parziale && pastiMancanti(giorno).length) return pastiMancanti(giorno);
  const ora = data === oggi() ? new Date().getHours() : 24;
  return ora < 12 ? ["colazione"] : ora < 17 ? PARTI[0] : PARTI[2];
}

function mostraParti() {
  const dove = trova("parti");
  trova("titolo-aggiungi").textContent = parte ? "Aggiungi una parte" : "Aggiungi giornata";
  trova("riassunto").placeholder = parte ? `Incolla qui il riassunto: prendo solo ${elenca(parte)}` : "Incolla qui il riassunto della giornata";
  [...trova("quanto").children].forEach((bottone, i) => bottone.setAttribute("aria-pressed", Boolean(parte) === Boolean(i)));
  trova("quanto").style.setProperty("--posto", parte ? 1 : 0);
  if (!parte) return dove.replaceChildren();
  if (!dove.children.length) {
    const singoli = gruppo("quattro", ...Object.entries(PASTI).map(([chiave, { icona: disegno, colore }]) => {
      const bottone = creaBottone("", "", () => scegliParte([chiave]));
      bottone.dataset.pasto = chiave;
      bottone.setAttribute("aria-label", "Solo " + chiave);
      bottone.append(tessera(disegno, colore), crea("b", maiuscola(chiave)), crea("small", "solo"));
      return bottone;
    }));
    dove.append(singoli, gruppo("insiemi"));
  }
  // Se manca un gruppo di pasti diverso da quelli proposti, compare anche quello
  const insiemi = [...PARTI];
  if (parte.length > 1 && !insiemi.some((altra) => uguali(altra, parte))) insiemi.push(parte);
  dove.children[1].replaceChildren(...insiemi.map((pasti) => {
    const bottone = creaBottone(maiuscola(elenca(pasti)), "", () => scegliParte(pasti));
    bottone.setAttribute("aria-pressed", uguali(pasti, parte));
    return bottone;
  }));
  for (const bottone of dove.children[0].children) {
    bottone.setAttribute("aria-pressed", uguali([bottone.dataset.pasto], parte));
    bottone.classList.toggle("incluso", parte.includes(bottone.dataset.pasto));
  }
}

function scegliParte(nuova) {
  if (Boolean(nuova) !== Boolean(parte)) scivola(trova("titolo-aggiungi"), nuova ? 1 : -1);
  faiPosto(trova("cosa-aggiungi"), () => {
    parte = nuova;
    mostraParti();
  });
}

async function incolla() {
  try {
    trova("riassunto").value = await navigator.clipboard.readText();
    if (trova("riassunto").value) rispondi(trova("bottone-incolla"), "Incollato");
    leggiDalVivo();
  } catch {
    trova("riassunto").focus();
    segnala("Tieni premuto nella casella e scegli Incolla");
  }
}

// Mentre incolli, sotto la casella compare subito quello che l'app ha capito
function leggiDalVivo() {
  const riga = trova("lettura-viva");
  const testo = trova("riassunto").value.trim();
  riga.hidden = !testo;
  if (!testo) return;
  const { data, pasti, totali } = leggiRiassunto(testo).giorno;
  const riconosciuto = pasti.length > 0 || Object.values(totali).some((valore) => valore != null);
  const frase = riconosciuto ? "Ho letto: " + [
    pasti.length > 0 && quanti(pasti.length, "pasto", "pasti"),
    totali.kcal != null && `${bello(totali.kcal)} kcal`,
    data && scriviData(numeroGiorno(data), { day: "numeric", month: "long" }),
  ].filter(Boolean).join(" · ") : "Qui non riconosco ancora pasti o totali.";
  if (riga.textContent === frase) return;
  riga.classList.toggle("incerta", !riconosciuto);
  riga.replaceChildren(...(riconosciuto ? [icona("spunta")] : []), crea("span", frase));
}

async function preparaAnteprima() {
  const testo = trova("riassunto").value.trim();
  const peso = leggiNumero(trova("peso").value);
  const nota = trova("nota").value.trim();

  if (problemaPeso(peso)) return avvisa(problemaPeso(peso));
  if (!testo && peso === null && !nota) return avvisa("Scrivi almeno il riassunto, il peso o una nota.");
  let letto = null;
  if (testo) {
    letto = leggiRiassunto(testo);

    // Testo illeggibile: non deve sostituire con il vuoto i pasti già salvati
    const vuoto = !letto.giorno.pasti.length &&
      Object.values(letto.giorno.totali).every((valore) => valore === null);
    if (vuoto) {
      const problema = "Nel testo non ho trovato né pasti né totali.";
      if (peso === null && !nota) return avvisa(problema + " Non salvo nulla: controlla cosa hai incollato.");
      await avvisa(problema + " Nell'anteprima restano solo peso e nota.");
      letto = null;
    }
  }

  // Solo una parte della giornata: dal testo prendo quei pasti e lascio stare gli altri
  const pezzo = letto && parte;
  if (pezzo && !letto.giorno.pasti.length && parte.length === 1) {
    letto.giorno.pasti.push({ nome: maiuscola(parte[0]), cibi: "", ...letto.giorno.totali }); // c'erano solo i valori
  }
  const nuovi = letto ? scegliPasti(letto.giorno.pasti, pezzo) : [];
  if (pezzo && !nuovi.length) {
    const trovati = letto.giorno.pasti.map((pasto) => pasto.nome.toLowerCase());
    return avvisa(`Hai scelto di aggiungere solo ${elenca(parte)}, ma nel testo ` +
      (trovati.length ? `trovo ${elenca(trovati)}. Cambia la scelta in alto oppure il testo.` : "non trovo nessun pasto."));
  }

  bozza = { letto, peso, nota, parte: pezzo, nuovi, completa: null };
  trova("data-anteprima").value = (letto && letto.giorno.data) || dataProposta || oggi();
  riempiAnteprima();
  cambia(trova("modulo"), () => {
    daCheParte(trova("anteprima"), 0);
    trova("sopra-aggiungi").textContent = "Controlla prima di salvare";
    trova("titolo-aggiungi").textContent = "Va tutto bene?";
    trova("modulo").hidden = !trova("modulo").matches(".esce");
    trova("anteprima").hidden = false;
    misuraTestata();
    scrollTo(0, 0);
    scivola(trova("titolo-aggiungi"), 1);
  }, 1);
}

// I pasti nuovi si aggiungono a quelli salvati se hai scelto una parte, o se la giornata era a metà
const siUnisce = (vecchio) => Boolean(bozza.letto && (bozza.parte || (vecchio && vecchio.parziale)));

// Il giorno come sarebbe dopo il salvataggio. "vecchio" è quello già salvato: non viene toccato.
// "tieni" lascia com'erano i pasti che ci sono già
function giornoPronto(vecchio, data, tieni = false) {
  const { letto, peso, nota } = bozza;
  const giorno = vecchio ? { ...vecchio } : { data, pasti: [], totali: {}, peso: null, nota: "" };
  if (letto) {
    delete giorno.avvisi; // riguardavano i dati che adesso cambiano
    if (siUnisce(vecchio)) {
      const nuovi = tieni ? bozza.nuovi.filter((pasto) => !gemelli(giorno.pasti, pasto).length) : bozza.nuovi;
      const unito = unisciPasti(vecchio, letto.giorno, nuovi, !bozza.parte && !tieni);
      const soloTotali = giaCompilato(vecchio) && !vecchio.pasti.length; // il totale scritto per tutto il giorno resta
      giorno.pasti = unito.pasti;
      if (!soloTotali) {
        giorno.totali = unito.totali;
        if (unito.avvisi.length) giorno.avvisi = unito.avvisi;
      }
    } else {
      giorno.pasti = letto.giorno.pasti;
      giorno.totali = letto.giorno.totali;
    }
    delete giorno.parziale;
    if (!(bozza.completa ?? sembraCompleta(vecchio, giorno))) giorno.parziale = true;
  }
  if (peso !== null) giorno.peso = peso;
  if (nota) giorno.nota = nota;
  // Le stime di grassi e carboidrati si rifanno sui pasti nuovi
  if (letto && siUnisce(vecchio) && vecchio && vecchio.totali.stimati && !giorno.parziale) return stimaGiorno(giorno) || giorno;
  return giorno;
}

// Completa se ci sono tutti i pasti, se lo era già, o se hai aggiunto la giornata intera ed è arrivata a sera
function sembraCompleta(vecchio, giorno) {
  if (giaCompilato(vecchio) && !vecchio.parziale) return true;
  if (!pastiMancanti(giorno).length) return true;
  return !bozza.parte && (!giorno.pasti.length || giorno.pasti.some((pasto) => /^(cena|dopo|aperitivo|festa|pasto)/i.test(pasto.nome)));
}

// L'anteprima dipende anche dal giorno scelto: se lì c'è già qualcosa, mostra il risultato unito
function riempiAnteprima() {
  const data = trova("data-anteprima").value;
  const vecchio = data ? leggiCassetto(CHIAVE_GIORNI)[data] : null;
  const { letto, peso, nota, nuovi } = bozza;
  const dove = trova("contenuto-anteprima");
  if (!letto) return dove.replaceChildren(...[schedaAltro({ peso, nota })].filter(Boolean));

  const unisce = siUnisce(vecchio);
  const giorno = giornoPronto(vecchio, data);
  // Quando si unisce, il confronto tra pasti e totale scritto lo fa unisciPasti
  let avvisi = [...(unisce ? letto.avvisi.filter((avviso) => !/: i pasti fanno /.test(avviso)) : letto.avvisi), ...(giorno.avvisi || [])];
  const esclusi = letto.giorno.pasti.filter((pasto) => !nuovi.includes(pasto));
  if (esclusi.length) avvisi.push(`Nel testo ci sono anche altri pasti (${elenca(esclusi.map((pasto) => pasto.nome.toLowerCase()))}): non li aggiungo, perché hai scelto solo ${elenca(bozza.parte)}.`);

  // Nel riassunto di un pasto solo la data di solito non c'è: il giorno scelto è già scritto qui sopra
  if (bozza.parte) avvisi = avvisi.filter((avviso) => !/^Data non trovata/.test(avviso));

  const eraCompleta = giaCompilato(vecchio) && !vecchio.parziale;
  const mancanti = pastiMancanti(giorno);
  const daFinire = !eraCompleta && mancanti.length > 0 && (giorno.parziale || bozza.completa !== null || unisce);
  dove.replaceChildren(...[
    daFinire && schedaCompleta(giorno, mancanti),
    schedaAvvisi(avvisi, "", true),
    ...pezziDelGiorno({ ...giorno, avvisi: null, peso, nota }),
  ].filter(Boolean));
}

// Nell'anteprima: quali pasti ci sono, e l'interruttore per chi quel giorno ha mangiato solo quelli
function schedaCompleta(giorno, mancanti) {
  const casella = crea("input");
  Object.assign(casella, { type: "checkbox", id: "giornata-completa", checked: !giorno.parziale });
  casella.setAttribute("role", "switch");
  casella.addEventListener("change", () => {
    bozza.completa = casella.checked;
    const totali = trova("contenuto-anteprima").querySelector(".totali");
    totali.replaceWith(schedaTotali(giorno.totali, 0, !casella.checked));
  });
  const etichetta = crea("label", undefined, "interruttore");
  etichetta.append(gruppo("", crea("span", "La giornata è finita così"),
    crea("small", "Se è spento, resta incompleta e non entra nelle medie.")), casella, crea("i"));
  return gruppo("scheda parziale",
    gruppo("con-conto", crea("h2", "Pasti del giorno"), crea("span", `${4 - mancanti.length} su 4`, "conto")),
    quattroPasti(giorno), etichetta);
}

function tornaAlTesto() {
  cambia(trova("anteprima"), () => {
    mostraModulo();
    misuraTestata();
    scrollTo(0, 0);
    scivola(trova("titolo-aggiungi"), -1);
  }, -1);
}

async function confermaSalvataggio() {
  const data = trova("data-anteprima").value;
  if (!bozza) return; // già salvata: è un secondo tocco
  if (!data) return avvisa("Scegli una data.");
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  const vecchio = giorni[data];

  // Solo totali su un giorno che ha già i pasti: mi fermo, per non perderli
  if (bozza.letto && !bozza.letto.giorno.pasti.length && vecchio && vecchio.pasti.length) {
    return avvisa("Nel testo ci sono i totali ma nessun pasto, e questo giorno ha già i pasti salvati. " +
      "Non salvo nulla: controlla il testo o la data.");
  }
  const { letto, peso, nota, nuovi } = bozza;
  const unisce = siUnisce(vecchio);

  // Un pasto che c'è già: lo sostituisco solo se lo dici tu
  let tieni = false;
  const doppi = unisce && vecchio ? nuovi.filter((pasto) => gemelli(vecchio.pasti, pasto).length) : [];
  const diversi = doppi.filter((pasto) => !gemelli(vecchio.pasti, pasto).every((salvato) => stessoPasto(salvato, pasto)));
  if (diversi.length || (doppi.length && doppi.length === nuovi.length)) {
    const ripetuti = diversi.length ? diversi : doppi;
    const uno = ripetuti.length === 1;
    const maschile = ripetuti.some((pasto) => !/a$/.test(chiavePasto(pasto.nome)) && !/^(colazione)/.test(chiavePasto(pasto.nome)));
    const pronome = uno ? (maschile ? "Lo" : "La") : maschile ? "Li" : "Le";
    const risposta = await chiedi(`${maiuscola(elenca(ripetuti.map((pasto) => pasto.nome.toLowerCase())))}: in questa giornata ${uno ? "c\u2019è" : "ci sono"} già. ` +
      `${pronome} sostituisco con ${uno ? (maschile ? "quello nuovo" : "quella nuova") : maschile ? "quelli nuovi" : "quelle nuove"}?`, "Sostituisci", false,
      `Tieni ${uno ? (maschile ? "il vecchio" : "la vecchia") : maschile ? "i vecchi" : "le vecchie"}`);
    if (risposta === null) return;
    tieni = !risposta;
    if (tieni && doppi.length === nuovi.length && peso === null && !nota) return segnala("Non ho cambiato nulla");
  }
  // Chiedo solo se qualcosa di già scritto verrebbe sostituito
  const sostituisce = vecchio && ((letto && !unisce && giaCompilato(vecchio)) ||
    (peso !== null && vecchio.peso != null && vecchio.peso !== peso) ||
    (nota && vecchio.nota && vecchio.nota !== nota));
  if (sostituisce && !await chiedi("Questo giorno esiste già. Aggiorno i dati che hai inserito?", "Aggiorna")) return;

  // Parto da quello che c'era e cambio solo ciò che è stato inserito adesso
  const giorno = giornoPronto(vecchio, data, tieni);
  const pesoPrima = ultimoPeso(giorni, data);
  giorni[data] = giorno;
  scriviCassetto(CHIAVE_GIORNI, giorni);

  // I dati sono al sicuro: adesso si festeggia
  const soloPeso = !letto && peso !== null;
  const finita = unisce && vecchio && vecchio.parziale && !giorno.parziale;
  const aggiunti = nuovi.length === 1 && PASTI[chiavePasto(nuovi[0].nome)]
    ? `${maiuscola(chiavePasto(nuovi[0].nome))} ${PASTI[chiavePasto(nuovi[0].nome)].aggiunto}` : "Pasti aggiunti";
  festeggia({
    titolo: finita ? "Giornata completata" : doppi.length && doppi.length === nuovi.length && !tieni ? "Giornata aggiornata" : giorno.parziale && letto || unisce ? aggiunti
      : letto ? "Giornata salvata" : soloPeso ? "Peso segnato" : "Nota salvata",
    dettaglio: [
      quando(data),
      letto && giorno.totali.kcal != null && `${bello(giorno.totali.kcal)} kcal${giorno.parziale ? " finora" : ""}`,
      letto && peso !== null && `${bello(peso)} kg`,
    ].filter(Boolean).join(" · "),    peso: soloPeso ? peso : null, pesoPrima, da: trova("bottone-salva"),
  }, (ritardo) => {
    for (const id of ["riassunto", "peso", "nota"]) trova(id).value = "";
    leggiDalVivo();
    scelto = data;
    vaiSubito("diario", ritardo);
  });
  bozza = null;
  dataProposta = null;
  parte = null;
}

// ---------- Correggi ----------

function mostraCorrezione() {
  const giorno = inCorrezione;
  const caselle = []; // ogni voce sa dove riscrivere il suo valore
  trova("titolo-correggi").textContent = "Correggi " + titoloData(giorno.data).toLowerCase();
  daCheParte(trova("contenuto-correggi"), 0);

  function casella(titolo, oggetto, campo, unita) {
    const etichetta = crea("label", titolo);
    const input = crea(unita ? "input" : "textarea");
    input.id = "correggi-" + caselle.length;
    etichetta.htmlFor = input.id;
    input.value = unita ? scriviNumero(oggetto[campo]) : oggetto[campo] || "";
    if (unita) input.inputMode = "decimal";
    caselle.push({ input, oggetto, campo, eNumero: Boolean(unita) });
    return gruppo(unita === "kcal" || !unita ? "intera" : "", etichetta,
      unita ? gruppo("con-unita", input, crea("span", unita)) : input);
  }
  const numeri = (oggetto) => [
    casella("Calorie", oggetto, "kcal", "kcal"),
    casella("Proteine", oggetto, "proteine", "g"),
    casella("Fibre", oggetto, "fibre", "g"),
    casella("Grassi", oggetto, "grassi", "g"),
    casella("Carboidrati", oggetto, "carboidrati", "g"),
  ];
  const scheda = (titolo, ...campi) => gruppo("scheda", crea("h2", titolo), gruppo("griglia", ...campi));

  trova("contenuto-correggi").replaceChildren(
    scheda("Totale del giorno", ...numeri(giorno.totali)),
    ...giorno.pasti.map((pasto) => scheda(pasto.nome, casella("Cibi", pasto, "cibi"), ...numeri(pasto))),
    scheda("Peso e nota", casella("Peso", giorno, "peso", "kg"), casella("Nota", giorno, "nota")),
    gruppo("azioni fisso",
      creaBottone("Annulla", "secondario", () => vai("diario")),
      creaBottone("Salva", "principale", () => {
        for (const { input, oggetto, campo, eNumero } of caselle) {
          const valore = eNumero ? leggiNumero(input.value) : input.value.trim();
          if (Number.isNaN(valore)) return avvisa(`"${input.value}" non è un numero.`);
          // Se riscrivi tu grassi o carboidrati, non sono più una stima
          if (MACRO[campo] && (oggetto[campo] ?? null) !== valore && ["grassi", "carboidrati"].includes(campo)) delete oggetto.stimati;
          oggetto[campo] = valore;
        }
        delete giorno.avvisi; // corretto a mano: gli avvisi dell'importazione non servono più
        const giorni = leggiCassetto(CHIAVE_GIORNI);
        giorni[giorno.data] = giorno;
        scriviCassetto(CHIAVE_GIORNI, giorni);
        inCorrezione = null;
        vai("diario");
        segnala("Correzioni salvate", true);
      })));
}

// ---------- Andamento ----------

const MACRO = {
  proteine: { nome: "Proteine", colore: "#257de0", min: "proteine-min", max: "proteine-max" },
  grassi: { nome: "Grassi", colore: "#f47230", stimabile: true },
  carboidrati: { nome: "Carboidrati", colore: "#00b894", stimabile: true },
  fibre: { nome: "Fibre", colore: "#f2a600", min: "fibre-min", max: "fibre-max" },
};

// Arrotonda in su a un numero comodo da leggere sull'asse
function tetto(valore) {
  const potenza = 10 ** Math.floor(Math.log10(valore));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((k) => k * potenza >= valore) * potenza;
}

// Le scritte sotto il grafico: giorni della settimana, del mese, oppure i mesi
function scritteAsse(inizio, fine) {
  const durata = fine - inizio + 1;
  const scritte = [];
  for (let n = inizio; n <= fine; n++) {
    const giorno = Number(dataDaNumero(n).slice(8));
    if (durata <= 7) scritte.push([n, scriviData(n, { weekday: "short" }).slice(0, 3)]);
    else if (durata <= 62) { if ([1, 8, 15, 22, 29].includes(giorno)) scritte.push([n, String(giorno)]); }
    else if (giorno === 1) scritte.push([n, scriviData(n, { month: "short" })]);
  }
  const ogni = durata > 62 ? Math.ceil(scritte.length / 6) : 1;
  return scritte.filter((_, i) => i % ogni === 0);
}

// Disegna barre (da zero) o una linea (peso). I giorni senza dati restano vuoti.
// Toccando o trascinando il dito si legge il valore più vicino.
function grafico({ titolo, barre, inizio, fine, punti, min, max, unita, colore, lettura, larghezza = 1 }) {
  const largo = 320, sinistra = 40, base = 146, cima = 10;
  const valori = punti.map((p) => p.valore);
  const minimo = barre ? 0 : Math.floor(Math.min(...valori) - 0.5);
  const massimo = barre ? tetto(Math.max(...valori, min || 0, max || 0, 1)) : Math.ceil(Math.max(...valori) + 0.5);
  const passo = (largo - sinistra) / (fine - inizio + 1);
  const x = (giorno) => sinistra + (giorno - inizio + 0.5) * passo;
  const y = (valore) => base - ((valore - minimo) / (massimo - minimo)) * (base - cima);

  const svg = disegna("svg", { viewBox: `0 0 ${largo} 170`, class: "grafico", role: "img", "aria-label": titolo });
  const linea = (x1, y1, x2, y2, altro) => svg.append(disegna("line", { x1, y1, x2, y2, ...altro }));
  const scritta = (testo, px, py, ancoraggio) =>
    svg.append(disegna("text", { x: px, y: py, "text-anchor": ancoraggio }, testo));

  for (const valore of [minimo, (minimo + massimo) / 2, massimo]) {
    linea(sinistra, y(valore), largo, y(valore), { stroke: "#14231c", "stroke-opacity": 0.1 });
    scritta(bello(valore), sinistra - 7, y(valore) + 4, "end");
  }
  for (const [n, testo] of scritteAsse(inizio, fine)) {
    if (x(n) < largo - 8 || fine - inizio < 7) scritta(testo, x(n), 165, "middle");
  }

  const spessa = Math.min(passo * larghezza * 0.7, 26);
  const barrette = [];
  const tracciato = disegna("g", { class: "tracciato" });
  if (!barre) svg.prepend(tracciato, disegna("rect", { class: "copre", x: sinistra - 4, y: 0, width: largo - sinistra + 10, height: base + 4 }));
  punti.forEach((p, i) => {
    if (barre) {
      const l = x(p.giorno) - spessa / 2;
      const c = y(p.valore);
      const r = Math.min(6, spessa / 2, base - c);
      const barretta = disegna("path", {
        d: `M${l},${base} V${c + r} Q${l},${c} ${l + r},${c} H${l + spessa - r} ` +
           `Q${l + spessa},${c} ${l + spessa},${c + r} V${base} Z`,
        fill: colore, class: p.parziale ? "barretta incompleta" : "barretta",
      });
      barretta.style.setProperty("--n", Math.min(i, 24));
      barrette.push(barretta);
      svg.append(barretta);
      return;
    }
    // Tra due pesate lontane il tratto è chiaro e tratteggiato: lì i dati mancano
    const prima = punti[i - 1];
    if (prima) {
      tracciato.append(disegna("line", {
        x1: x(prima.giorno), y1: y(prima.valore), x2: x(p.giorno), y2: y(p.valore), stroke: colore,
        ...(p.giorno - prima.giorno === 1
          ? { "stroke-width": 2.5, "stroke-linecap": "round" }
          : { "stroke-opacity": 0.5, "stroke-width": 1.5, "stroke-dasharray": "3 3" }),
      }));
    }
    // L'ultima pesata si vede di più
    const ultima = i === punti.length - 1;
    tracciato.append(disegna("circle", {
      cx: x(p.giorno), cy: y(p.valore), r: ultima ? 5.5 : Math.max(1.5, Math.min(4, passo * 0.4)), fill: colore,
      ...(ultima ? { stroke: "#fff", "stroke-width": 2.5 } : {}),
    }));
  });

  // L'obiettivo: una linea, o due se c'è un minimo e un massimo
  for (const soglia of new Set([min, max].filter((v) => v != null))) {
    linea(sinistra, y(soglia), largo, y(soglia), { stroke: "#14231c", "stroke-width": 1.25, "stroke-dasharray": "5 4" });
  }

  const segno = disegna("line", { y1: cima, y2: base, stroke: "#14231c", "stroke-opacity": 0.4, visibility: "hidden" });
  svg.append(segno);
  function leggi(evento) {
    const riquadro = svg.getBoundingClientRect();
    const toccato = ((evento.clientX - riquadro.left) / riquadro.width) * largo;
    const p = punti.reduce((a, b) => (Math.abs(x(b.giorno) - toccato) < Math.abs(x(a.giorno) - toccato) ? b : a));
    segno.setAttribute("x1", x(p.giorno));
    segno.setAttribute("x2", x(p.giorno));
    segno.setAttribute("visibility", "visible");
    const quando = p.nome || scriviData(p.giorno, { weekday: "short", day: "numeric", month: "long" });
    lettura.textContent = `${quando}: ${p.stimato ? "~" : ""}${bello(p.valore)} ${unita}${p.parziale ? " finora" : ""}`;
    lettura.classList.add("attiva");
    svg.classList.add("toccato");
    barrette.forEach((barretta, i) => barretta.classList.toggle("letta", punti[i] === p));
  }
  svg.addEventListener("pointerdown", leggi);
  svg.addEventListener("pointermove", leggi);
  return quandoSiVede(svg);
}

function numeroGrande(valore, unita) {
  const elemento = crea("p", valore, "numero");
  elemento.append(crea("small", " " + unita));
  return elemento;
}

const media = (punti) => punti.reduce((somma, p) => somma + p.valore, 0) / punti.length;
const quanti = (n, uno, tanti) => `${bello(n)} ${n === 1 ? uno : tanti}`;

// Barre di calorie o macronutrienti. Nei periodi lunghi una barra è la media di una settimana
function graficoBarre(dati, { inizio, fine }) {
  const lettura = crea("p", "Tocca una barra per leggerla", "lettura");
  let { punti } = dati;
  let larghezza = 1;
  if (fine - inizio + 1 > 62) {
    const settimane = {};
    for (const p of interi(punti)) (settimane[lunediDi(p.giorno)] ||= []).push(p);
    punti = Object.keys(settimane).map(Number).sort((a, b) => a - b).map((lunedi) => ({
      giorno: lunedi + 3, valore: Math.round(media(settimane[lunedi])), stimato: settimane[lunedi].some((p) => p.stimato), nome: `Media settimana dal ${dataBreve(lunedi)}`,
    }));
    inizio = lunediDi(inizio);
    fine = lunediDi(fine) + 6;
    larghezza = 7;
    lettura.textContent = "Ogni barra è la media di una settimana";
    if (!punti.length) return [crea("p", "Il grafico comparirà con la prima giornata completa.", "tenue")];
  }
  const pezzi = [lettura, grafico({ ...dati, barre: true, punti, inizio, fine, larghezza, lettura })];
  const { min, max, unita } = dati;
  if (min != null || max != null) {
    const testo = max == null ? `almeno ${bello(min)}` : min == null ? `fino a ${bello(max)}`
      : min === max ? bello(min) : `da ${bello(min)} a ${bello(max)}`;
    const legenda = crea("p", undefined, "legenda");
    legenda.append(crea("i"), `Obiettivo: ${testo} ${unita}`);
    pezzi.push(legenda);
  }
  return pezzi;
}

// Il primo e l'ultimo giorno del periodo scelto
function intervallo(giorni) {
  const adesso = numeroGiorno(oggi());
  if (periodo === "settimana") {
    const inizio = lunediDi(ancora);
    const titolo = inizio === lunediDi(adesso) ? "Questa settimana" : `${dataBreve(inizio)} – ${dataBreve(inizio + 6)}`;
    return { inizio, fine: inizio + 6, titolo };
  }
  if (periodo === "mese") {
    const [anno, mese] = dataDaNumero(ancora).split("-").map(Number);
    const inizio = Date.UTC(anno, mese - 1, 1) / 86400000;
    const titolo = scriviData(inizio, { month: "long", year: "numeric" });
    return { inizio, fine: Date.UTC(anno, mese, 1) / 86400000 - 1, titolo: titolo[0].toUpperCase() + titolo.slice(1) };
  }
  const primo = Object.keys(giorni).sort()[0];
  const inizio = Math.min(primo ? numeroGiorno(primo) : adesso, adesso - 6);
  return { inizio, fine: adesso, titolo: `Dal ${scriviData(inizio, { day: "numeric", month: "long", year: "numeric" })}` };
}

function spostaPeriodo(verso) {
  const { inizio, fine } = intervallo(leggiCassetto(CHIAVE_GIORNI));
  ancora = verso > 0 ? fine + 1 : inizio - 1;
  mostraAndamento(verso);
  scivola(trova("titolo-periodo"), verso);
}

function mostraAndamento(verso = 0, ritardo = 0) {
  if (occhio) occhio.disconnect(); // i grafici di prima spariscono
  daCheParte(trova("contenuto-andamento"), verso, ritardo);
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  const obiettivi = leggiObiettivi();
  const tratto = intervallo(giorni);
  const { inizio, fine } = tratto;

  [...trova("periodi").children].forEach((bottone, i) => {
    bottone.setAttribute("aria-pressed", bottone.dataset.periodo === periodo);
    if (bottone.dataset.periodo === periodo) trova("periodi").style.setProperty("--posto", i);
  });
  trova("titolo-periodo").textContent = tratto.titolo;
  trova("periodo-prima").style.visibility = trova("periodo-dopo").style.visibility = periodo === "tutto" ? "hidden" : "";
  trova("periodo-dopo").disabled = fine >= numeroGiorno(oggi());

  const visti = Object.keys(giorni).sort().map((data) => giorni[data])
    .filter((g) => numeroGiorno(g.data) >= inizio && numeroGiorno(g.data) <= fine);
  const serie = (prendi) => visti
    .map((g) => ({ giorno: numeroGiorno(g.data), valore: prendi(g), stimato: prendi(g, true) === "stima", parziale: Boolean(g.parziale) }))
    .filter((p) => p.valore != null);

  aPezzi(trova("contenuto-andamento"), [
    () => schedaCorpo(giorni, tratto), // è in corpo.js
    () => schedaPeso(serie((g) => g.peso), tratto),
    () => schedaCalorie(serie((g) => g.totali.kcal), obiettivi, tratto),
    () => schedaMacro(serie, obiettivi, tratto),
    () => schedeCibi(contaCibi(visti)),
  ]);
}

// Le giornate incomplete si vedono nel grafico, più chiare, ma restano fuori da medie e confronti
const interi = (punti) => punti.filter((p) => !p.parziale);
function notaIncompleti(punti) {
  const quante = punti.length - interi(punti).length;
  return quante > 0 && crea("p", quante === 1 ? "1 giornata incompleta, fuori dalla media." : `${quante} giornate incomplete, fuori dalla media.`, "nota-incompleti");
}

function schedaCalorie(punti, obiettivi, tratto) {
  const scheda = gruppo("scheda", crea("h2", "Calorie"));
  if (!punti.length) {
    scheda.append(crea("p", "Nessuna caloria registrata in questo periodo.", "tenue"));
    return scheda;
  }
  const [min, max] = [obiettivi["kcal-min"], obiettivi["kcal-max"]];
  const completi = interi(punti);
  if (completi.length) {
    const valore = Math.round(media(completi));
    const esito = fraseEsito(valore, min, max, "kcal");
    scheda.append(numeroGrande(bello(valore), "kcal in media al giorno"));
    if (esito) scheda.append(crea("p", esito, "esito pillola"));
    scheda.append(crea("p", `Media su ${quanti(completi.length, "giorno compilato", "giorni compilati")}`, "tenue piccola"));
  } else scheda.append(crea("p", "La media comparirà con la prima giornata completa.", "tenue"));
  scheda.append(...[notaIncompleti(punti)].filter(Boolean),
    ...graficoBarre({ titolo: "Grafico delle calorie", punti, min, max, unita: "kcal", colore: "#1f7a54" }, tratto));
  return scheda;
}
// Quattro riquadri con le medie: toccandone uno cambia il grafico sotto
function schedaMacro(serie, obiettivi, tratto) {
  const griglia = gruppo("macro");
  const sotto = gruppo("sotto-grafico");

  function datiDi(campo) {
    const { stimabile } = MACRO[campo];
    const punti = serie((g, chiedoSeStima) => (chiedoSeStima ? stimabile && g.totali.stimati && "stima" : g.totali[campo]));
    return { punti, completi: interi(punti), stimati: punti.filter((p) => p.stimato).length };
  }

  function mostraGrafico() {
    const { nome, colore, min, max } = MACRO[macroScelto];
    const { punti, stimati } = datiDi(macroScelto);
    for (const riquadro of griglia.children) riquadro.setAttribute("aria-pressed", riquadro.dataset.campo === macroScelto);
    sotto.replaceChildren(...(punti.length
      ? graficoBarre({ titolo: "Grafico: " + nome, punti, min: obiettivi[min], max: obiettivi[max], unita: "g", colore }, tratto)
      : [crea("p", min ? "Nessun dato in questo periodo."
        : `${nome}: compariranno quando il riassunto li conterrà. Per i giorni vecchi puoi stimarli in Altro.`, "tenue")]));
    if (stimati) sotto.append(crea("p", `~ stima dai cibi: ${stimati} su ${quanti(punti.length, "giorno", "giorni")}`, "tenue piccola"));
  }

  for (const campo in MACRO) {
    const { nome, colore, min, max } = MACRO[campo];
    const { punti: tutti, completi: punti, stimati } = datiDi(campo);
    const riquadro = creaBottone("", "", () => {
      macroScelto = campo;
      mostraGrafico();
    });
    riquadro.dataset.campo = campo;
    riquadro.style.setProperty("--colore", colore);
    const valore = punti.length ? Math.round(media(punti)) : null;
    const esito = confronta(valore, obiettivi[min], obiettivi[max]);
    riquadro.append(
      crea("span", nome, "nome"),
      crea("b", valore === null ? "—" : `${stimati ? "~" : ""}${bello(valore)} g`),
      crea("small", punti.length ? (esito ? esito + " · " : "") + quanti(punti.length, "giorno", "giorni") : tutti.length ? "solo incompleti" : "nessun dato"));
    griglia.append(riquadro);
  }
  mostraGrafico();
  return gruppo("scheda", crea("h2", "Macronutrienti"),
    crea("p", "Medie al giorno. Tocca un riquadro per il suo grafico.", "tenue piccola"), griglia, sotto);
}

function schedaPeso(punti, { inizio, fine }) {
  const scheda = gruppo("scheda", crea("h2", "Peso"));
  if (!punti.length) {
    scheda.append(crea("p", "Nessuna pesata in questo periodo.", "tenue"));
    return scheda;
  }
  const primo = punti[0];
  const ultimo = punti[punti.length - 1];
  const cambio = Math.round((ultimo.valore - primo.valore) * 100) / 100;
  const lettura = crea("p", punti.length > 1
    ? `${cambio > 0 ? "+" : ""}${bello(cambio)} kg dal ${dataBreve(primo.giorno)}`
    : `Pesata del ${dataBreve(ultimo.giorno)}`, "lettura");
  scheda.append(numeroGrande(bello(ultimo.valore), "kg"), lettura,
    grafico({ titolo: "Grafico del peso", barre: false, inizio, fine, punti, unita: "kg", colore: "#1f7a54", lettura }));
  return scheda;
}

// Conteggi dei cibi: solo numeri, nessun giudizio
function schedeCibi(conta) {
  if (!conta.giorni) {
    return [gruppo("scheda", crea("h2", "Cibi"), crea("p", "Nessun cibo scritto in questo periodo.", "tenue"))];
  }
  const inOrdine = (voci) => Object.entries(voci).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  // I primi tre con la barra, gli altri nell'elenco da aprire
  function classifica(titolo, voci, colore) {
    const tutti = inOrdine(voci);
    const primi = tutti.slice(0, 3);
    const blocco = gruppo("classifica", crea("h3", titolo));
    if (!primi.length) blocco.append(crea("p", "Nessuno riconosciuto.", "tenue"));
    for (const [nome, volte] of primi) {
      const barra = crea("i");
      barra.style.width = (volte / primi[0][1]) * 100 + "%";
      barra.style.background = colore;
      blocco.append(gruppo("posto",
        gruppo("capo", crea("span", nome), crea("span", quanti(volte, "pasto", "pasti"))), gruppo("pista", barra)));
    }
    if (tutti.length > 3) {
      const altri = crea("details");
      altri.append(crea("summary", `Vedi gli altri ${tutti.length - 3}`),
        ...tutti.slice(3).map(([nome, volte]) => gruppo("riga", crea("span", nome), crea("span", String(volte)))));
      blocco.append(altri);
    }
    return quandoSiVede(blocco);
  }

  function conteggio(titolo, dati, elenco, colore) {
    const { senza } = dati;
    const con = crea("i");
    con.style.width = (dati.giorni / Math.max(dati.giorni + senza, 1)) * 100 + "%";
    con.style.background = colore;
    const dettagli = crea("details");
    dettagli.append(crea("summary", "Cosa ho contato"),
      ...inOrdine(dati.voci).map(([nome, volte]) => gruppo("riga", crea("span", nome), crea("span", String(volte)))),
      crea("p", `Voci cercate: ${elenco.map(([nome]) => nome.toLowerCase()).join(", ")}.`, "tenue piccola"));
    return gruppo("scheda", crea("h2", titolo),
      numeroGrande(bello(dati.volte), dati.volte === 1 ? "volta" : "volte"),
      quandoSiVede(gruppo("pista alta", con)),
      gruppo("con-senza",
        gruppo("", crea("b", String(dati.giorni)), crea("span", dati.giorni === 1 ? " giorno con" : " giorni con")),
        gruppo("", crea("b", String(senza)), crea("span", senza === 1 ? " giorno senza" : " giorni senza"))),
      dettagli);
  }

  return [
    gruppo("scheda", crea("h2", "I cibi più frequenti"),
      crea("p", `In ${quanti(conta.pasti, "pasto", "pasti")} di ${quanti(conta.giorni, "giorno", "giorni")}`, "tenue piccola"),
      classifica("Cibo proteico", conta.proteici, MACRO.proteine.colore),
      classifica("Carboidrato", conta.carboidrati, MACRO.carboidrati.colore),
      classifica("Fonte di grassi", conta.grassi, MACRO.grassi.colore),
      classifica("Verdura", conta.verdure, "#1f7a54"),
      classifica("Altro", conta.altri, "#7a857f")),
    conteggio("Dolci", conta.dolci, DOLCI, "#6a4ce2"),
    conteggio("Frutta", conta.frutta, FRUTTA, "#ee7fac"),
  ];
}

// ---------- Copia di sicurezza ----------

// Il file creato contiene i tuoi dati: non va mai caricato su GitHub
function esportaCopia() {
  const copia = {
    app: "diario-alimentare",
    giorni: leggiCassetto(CHIAVE_GIORNI),
    obiettivi: leggiCassetto(CHIAVE_OBIETTIVI),
    corpo: leggiCassetto(CHIAVE_CORPO), // altezza ed età
  };
  const file = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" });
  const collegamento = document.createElement("a");
  collegamento.href = URL.createObjectURL(file);
  collegamento.download = `diario-copia-${oggi()}.json`;
  collegamento.click();
  setTimeout(() => URL.revokeObjectURL(collegamento.href), 10000);
  localStorage.setItem(CHIAVE_COPIA, oggi());
  mostraUltimaCopia();
  rispondi(trova("bottone-esporta"), "Copia creata");
}

// Vero solo se il contenuto ha la forma di una copia del diario
function copiaValida(copia) {
  const scheda = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  const numero = (x) => x === null || x === undefined || Number.isFinite(x);
  const valori = (x) => scheda(x) &&
    ["kcal", "proteine", "grassi", "carboidrati", "fibre"].every((campo) => numero(x[campo]));
  return scheda(copia) && copia.app === "diario-alimentare" &&
    scheda(copia.giorni) && scheda(copia.obiettivi) &&
    Object.values(copia.obiettivi).every(numero) && corpoValido(copia.corpo) &&
    Object.entries(copia.giorni).every(([data, g]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(data) && scheda(g) && g.data === data &&
      (g.peso === null || Number.isFinite(g.peso)) && valori(g.totali) &&
      Array.isArray(g.pasti) && g.pasti.every(valori));
}

async function ripristinaCopia() {
  const file = trova("file-copia").files[0];
  if (!file) return;

  let copia = null;
  try {
    copia = JSON.parse(await file.text());
  } catch {
    // Il file non si legge: copia resta vuota e il controllo qui sotto lo ferma
  }
  trova("file-copia").value = "";
  if (!copiaValida(copia)) return avvisa("Questo file non è una copia del diario. Non ho cambiato nulla.");

  const giorni = leggiCassetto(CHIAVE_GIORNI);
  const nuovi = Object.keys(copia.giorni);
  const doppi = nuovi.filter((data) => giorni[data]).length;
  if (!await chiedi(`La copia contiene ${quanti(nuovi.length, "giorno", "giorni")}, di cui ${doppi} già ${doppi === 1 ? "presente qui (verrà sostituito)" : "presenti qui (verranno sostituiti)"}. Ripristino?`, "Ripristina")) return;

  // I giorni che sono solo sul telefono restano dove sono
  scriviCassetto(CHIAVE_GIORNI, { ...giorni, ...copia.giorni });

  // Degli obiettivi prendo solo quelli compilati nella copia
  const obiettivi = leggiObiettivi();
  const dallaCopia = aggiornaObiettivi(copia.obiettivi);
  for (const id of CASELLE_OBIETTIVI) {
    if (Number.isFinite(dallaCopia[id])) obiettivi[id] = dallaCopia[id];
  }
  scriviCassetto(CHIAVE_OBIETTIVI, obiettivi);
  // Altezza ed età: solo se la copia li ha (le copie vecchie non li hanno)
  if (copia.corpo && copia.corpo.altezza) scriviCassetto(CHIAVE_CORPO, { ...leggiCorpo(), ...copia.corpo });
  festeggia({ titolo: "Copia ripristinata", dettaglio: quanti(nuovi.length, "giorno", "giorni") + " al loro posto" },
    (ritardo) => mostraVista(true, ritardo));
}

// ---------- Importazione dello storico (la lettura è in storico.js) ----------

// Un giorno già presente con pasti o totali non va toccato
function giaCompilato(vecchio) {
  return Boolean(vecchio) && (vecchio.pasti.length > 0 ||
    Object.values(vecchio.totali).some((v) => v != null));
}

// Giorno già presente ma senza nessun totale: dal file si possono aggiungere solo quelli
function senzaTotali(giorno) {
  return ["kcal", "proteine", "fibre"].every((campo) => giorno.totali[campo] == null);
}
const daCompletare = (vecchio, nuovo) => giaCompilato(vecchio) && senzaTotali(vecchio) && !senzaTotali(nuovo);

function chiudiImportazione() {
  daImportare = null;
  trova("contenuto-importazione").replaceChildren();
}

async function anteprimaStorico() {
  const file = trova("file-storico").files[0];
  if (!file) return;
  const byte = new Uint8Array(await file.arrayBuffer());
  trova("file-storico").value = "";
  const codifica = byte[0] === 0xff && byte[1] === 0xfe ? "utf-16le" : "utf-8";
  const { elenco, fuori } = leggiStorico(new TextDecoder(codifica).decode(byte));
  chiudiImportazione();
  if (!elenco.length) return avvisa("Non ho trovato nessuna data. È un file di testo (.txt)?");

  const salvati = leggiCassetto(CHIAVE_GIORNI);
  const nuovi = elenco.filter((g) => !giaCompilato(salvati[g.data]));
  const incompleti = elenco.filter((g) => daCompletare(salvati[g.data], g));
  const dubbi = elenco.filter((g) => g.avvisi.length);
  const perEsteso = (data) => scriviData(numeroGiorno(data), { day: "numeric", month: "long", year: "numeric" });
  const riga = (nome, valore) => gruppo("riga", crea("span", nome), crea("span", String(valore)));

  const dove = trova("contenuto-importazione");
  dove.append(gruppo("scheda",
    crea("h2", "Cosa ho trovato"),
    riga("Giorni nel file", elenco.length),
    riga("Dal", perEsteso(elenco[0].data)),
    riga("Al", perEsteso(elenco[elenco.length - 1].data)),
    riga("Da importare", nuovi.length),
    incompleti.length > 0 && riga("Già presenti, aggiungo il totale che manca", incompleti.length),
    riga("Già presenti, non li tocco", elenco.length - nuovi.length - incompleti.length),
    riga("Giorni con avvisi", dubbi.length),
    fuori.length > 0 && riga("Righe ignorate prima della prima data", fuori.length)));

  const tuttiGliAvvisi = dubbi.flatMap((g) => g.avvisi.map((a) => `${dataBreve(numeroGiorno(g.data))}: ${a}`));
  if (tuttiGliAvvisi.length) dove.append(schedaAvvisi(tuttiGliAvvisi, `⚠️ Vedi tutti gli avvisi (${tuttiGliAvvisi.length})`, false));
  setTimeout(() => dove.scrollIntoView({ block: "start" })); // dopo aver disegnato tutto il resto
  if (!nuovi.length && !incompleti.length) return;

  // Tre esempi: il primo, uno con avvisi e l'ultimo
  const esempi = [...new Set([nuovi[0], nuovi.find((g) => g.avvisi.length), nuovi[nuovi.length - 1], ...nuovi, incompleti[0]])]
    .filter(Boolean).slice(0, 3);
  for (const g of esempi) dove.append(crea("h2", "Esempio: " + perEsteso(g.data)), ...pezziDelGiorno(g, true));

  daImportare = [...nuovi, ...incompleti];
  dove.append(
    creaBottone(nuovi.length ? `Importa ${quanti(daImportare.length, "giorno", "giorni")}` : `Completa ${quanti(incompleti.length, "giorno", "giorni")}`, "principale", confermaImportazione),
    creaBottone("Annulla", "secondario", chiudiImportazione));
}

function confermaImportazione(evento) {
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  let fatti = 0;
  for (const g of daImportare || []) {
    const vecchio = giorni[g.data];
    if (daCompletare(vecchio, g)) {
      // Pasti, peso e nota restano quelli già salvati
      vecchio.totali = { ...vecchio.totali, kcal: g.totali.kcal, proteine: g.totali.proteine, fibre: g.totali.fibre };
      vecchio.avvisi = g.avvisi;
      fatti++;
      continue;
    }
    if (giaCompilato(vecchio)) continue;
    // Se c'erano già peso o nota, restano
    if (vecchio) {
      g.peso = vecchio.peso ?? g.peso;
      g.nota = vecchio.nota || g.nota;
    }
    giorni[g.data] = g;
    fatti++;
  }
  scriviCassetto(CHIAVE_GIORNI, giorni);
  daImportare = null;
  periodo = "tutto";
  festeggia({ titolo: "Storico importato", dettaglio: "Sistemati " + quanti(fatti, "giorno", "giorni"), da: evento.currentTarget }, (ritardo) => {
    chiudiImportazione();
    vaiSubito("andamento", ritardo);
  });
}

// ---------- Importazione dei pesi (la lettura è in storico.js) ----------

function anteprimaPesi() {
  const testo = trova("elenco-pesi").value.trim();
  if (!testo) return avvisa("Prima incolla l'elenco dei pesi.");
  const { pesi, nonLette } = leggiPesi(testo);
  const dove = trova("contenuto-pesi");
  dove.replaceChildren();
  if (!pesi.length) return avvisa("Non ho trovato nessun peso. Ogni riga deve avere data e peso, per esempio: 3 marzo 70,5");

  const giorni = leggiCassetto(CHIAVE_GIORNI);
  const nuovi = pesi.filter((p) => giorni[p.data]?.peso == null);
  const perEsteso = (data) => scriviData(numeroGiorno(data), { day: "numeric", month: "long" });
  const riga = (nome, valore) => gruppo("riga", crea("span", nome), crea("span", String(valore)));

  dove.append(gruppo("scheda",
    crea("h2", "Pesi trovati"),
    riga("Giorni con il peso", pesi.length),
    riga("Dal", perEsteso(pesi[0].data)),
    riga("Al", perEsteso(pesi[pesi.length - 1].data)),
    riga("Da importare", nuovi.length),
    pesi.length > nuovi.length && riga("Hanno già un peso, non li tocco", pesi.length - nuovi.length)));
  if (nonLette.length) dove.append(schedaAvvisi(nonLette, `⚠️ Righe non lette (${nonLette.length})`, true));
  setTimeout(() => dove.scrollIntoView({ block: "start" }));
  if (!nuovi.length) return;

  // I giorni dubbi si possono cambiare prima di importare
  const caselle = [];
  const dubbi = nuovi.filter((p) => p.dubbio);
  if (dubbi.length) {
    dove.append(gruppo("scheda",
      crea("h2", "Da controllare"),
      crea("p", "Dove c'erano più valori ho messo la media. Cambiala se preferisci.", "tenue"),
      ...dubbi.map((p) => {
        const input = crea("input");
        input.id = "peso-" + p.data;
        input.inputMode = "decimal";
        input.value = scriviNumero(p.peso);
        caselle.push({ input, p });
        const etichetta = crea("label", perEsteso(p.data));
        etichetta.htmlFor = input.id;
        return gruppo("", etichetta, crea("p", `Hai scritto: ${p.scritto}`, "tenue"),
          gruppo("con-unita", input, crea("span", "kg")));
      })));
  }

  const tutti = crea("details", undefined, "scheda");
  tutti.append(crea("summary", "Vedi tutti i pesi"),
    ...nuovi.filter((p) => !p.dubbio).map((p) => riga(perEsteso(p.data), `${bello(p.peso)} kg`)));
  dove.append(tutti);

  dove.append(
    creaBottone(`Importa ${nuovi.length} pesi`, "principale", (evento) => {
      for (const { input, p } of caselle) {
        const peso = leggiNumero(input.value);
        if (!peso) return avvisa(`Scrivi un peso valido per il ${perEsteso(p.data)}.`);
        p.peso = peso;
      }
      confermaPesi(nuovi, evento.currentTarget);
    }),
    creaBottone("Annulla", "secondario", () => dove.replaceChildren()));
}

// Aggiunge solo il peso: pasti, totali e note dei giorni già salvati non cambiano
function confermaPesi(nuovi, bottone) {
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  for (const { data, peso } of nuovi) {
    giorni[data] ||= { data, pasti: [], totali: {}, peso: null, nota: "" };
    giorni[data].peso ??= peso;
  }
  scriviCassetto(CHIAVE_GIORNI, giorni);
  periodo = "tutto";
  festeggia({ titolo: "Pesi importati", dettaglio: quanti(nuovi.length, "pesata", "pesate"), da: bottone }, (ritardo) => {
    trova("contenuto-pesi").replaceChildren();
    trova("elenco-pesi").value = "";
    vaiSubito("andamento", ritardo);
  });
}

// ---------- Stima di grassi e carboidrati (il calcolo è in stima.js) ----------

// Mostra cosa cambierebbe. Non salva niente finché non confermi
function anteprimaStime() {
  const giorni = Object.values(leggiCassetto(CHIAVE_GIORNI)).sort((a, b) => a.data.localeCompare(b.data));
  const conPasti = giorni.filter((g) => giaCompilato(g) && !g.parziale); // quelli a metà aspettano il resto
  const giaScritti = conPasti.filter((g) => !g.totali.stimati && (g.totali.grassi != null || g.totali.carboidrati != null));
  const stimati = conPasti.map(stimaGiorno).filter(Boolean);
  const fatti = new Set([...giaScritti, ...stimati].map((g) => g.data));
  const esclusi = conPasti.filter((g) => !fatti.has(g.data));
  const dove = trova("contenuto-stime");
  const riga = (nome, valore) => gruppo("riga", crea("span", nome), crea("span", String(valore)));
  const perEsteso = (data) => scriviData(numeroGiorno(data), { day: "numeric", month: "long" });

  dove.replaceChildren(gruppo("scheda",
    crea("h2", "Cosa posso stimare"),
    riga("Giorni da stimare", stimati.length),
    giaScritti.length > 0 && riga("Li hanno già, non li tocco", giaScritti.length),
    esclusi.length > 0 && riga("Lasciati vuoti", esclusi.length),
    esclusi.length > 0 && crea("p", `Cibi o calorie incompleti: ${esclusi.map((g) => dataBreve(numeroGiorno(g.data))).join(", ")}.`, "tenue piccola")));
  setTimeout(() => dove.scrollIntoView({ block: "start" }));

  if (stimati.length) {
    const tutti = crea("details", undefined, "scheda");
    tutti.append(crea("summary", "Vedi le stime giorno per giorno"), ...stimati.map((g) =>
      riga(perEsteso(g.data), `~${bello(g.totali.grassi)} g grassi, ~${bello(g.totali.carboidrati)} g carbo.`)));
    dove.append(tutti, creaBottone(`Aggiungi le stime a ${quanti(stimati.length, "giorno", "giorni")}`, "principale", (evento) => {
      const salvati = leggiCassetto(CHIAVE_GIORNI);
      for (const g of stimati) salvati[g.data] = g;
      scriviCassetto(CHIAVE_GIORNI, salvati);
      periodo = "tutto";
      macroScelto = "grassi";
      festeggia({ titolo: "Stime aggiunte", dettaglio: quanti(stimati.length, "giorno completato", "giorni completati"), da: evento.currentTarget }, (ritardo) => {
        dove.replaceChildren();
        vaiSubito("andamento", ritardo);
      });
    }));
  }
  if (conPasti.some((g) => g.totali.stimati)) dove.append(creaBottone("Togli tutte le stime", "secondario", togliStime));
  dove.append(creaBottone("Annulla", "secondario", () => dove.replaceChildren()));
}

function togliStime() {
  const giorni = leggiCassetto(CHIAVE_GIORNI);
  for (const giorno of Object.values(giorni)) {
    for (const oggetto of [giorno.totali, ...giorno.pasti]) {
      if (!oggetto.stimati) continue;
      oggetto.grassi = oggetto.carboidrati = null;
      delete oggetto.stimati;
    }
  }
  scriviCassetto(CHIAVE_GIORNI, giorni);
  trova("contenuto-stime").replaceChildren();
  segnala("Stime tolte", true);
}

// ---------- Avvio: collego i pulsanti alle azioni ----------

trova("bottone-stime").addEventListener("click", anteprimaStime);

trova("bottone-pesi").addEventListener("click", anteprimaPesi);

trova("settimana-prima").addEventListener("click", () => scegliGiorno(dataDaNumero(numeroGiorno(scelto) - 7)));
trova("settimana-dopo").addEventListener("click", () => scegliGiorno(dataDaNumero(numeroGiorno(scelto) + 7)));
trova("torna-oggi").addEventListener("click", () => scegliGiorno(oggi()));
// Col dito si sfogliano i giorni, fino a oggi
sfogliaCol(trova("contenuto-diario"), (verso) => {
  const data = dataDaNumero(numeroGiorno(scelto) + verso);
  if (data <= oggi()) scegliGiorno(data);
});
trova("titolo-data").addEventListener("click", () => trova("data-scelta").showPicker());
trova("data-scelta").addEventListener("change", (e) => e.target.value && scegliGiorno(e.target.value));

trova("bottone-incolla").addEventListener("click", incolla);
trova("bottone-anteprima").addEventListener("click", preparaAnteprima);
trova("bottone-indietro").addEventListener("click", tornaAlTesto);
let attesaLettura;
trova("riassunto").addEventListener("input", () => {
  clearTimeout(attesaLettura);
  attesaLettura = setTimeout(leggiDalVivo, 250);
});
trova("bottone-salva").addEventListener("click", confermaSalvataggio);
trova("data-anteprima").addEventListener("change", () => {
  if (!bozza) return;
  bozza.completa = null; // un altro giorno, un'altra storia
  riempiAnteprima();
});
trova("quanto").children[0].addEventListener("click", () => parte && scegliParte(null));
trova("quanto").children[1].addEventListener("click", () => parte || scegliParte(parteDelMomento(dataProposta || oggi())));

const PERIODI = [...trova("periodi").children];
for (const bottone of PERIODI) {
  bottone.addEventListener("click", () => {
    const prima = PERIODI.findIndex((altro) => altro.dataset.periodo === periodo);
    periodo = bottone.dataset.periodo;
    ancora = numeroGiorno(oggi());
    mostraAndamento(Math.sign(PERIODI.indexOf(bottone) - prima));
  });
}
trova("periodo-prima").addEventListener("click", () => spostaPeriodo(-1));
trova("periodo-dopo").addEventListener("click", () => spostaPeriodo(1));

trova("bottone-impostazioni").addEventListener("click", salvaObiettivi);
trova("bottone-esporta").addEventListener("click", esportaCopia);
trova("file-copia").addEventListener("change", ripristinaCopia);
trova("file-storico").addEventListener("change", anteprimaStorico);

// Le voci in basso. "Diario" toccato due volte torna a oggi
for (const voce of document.querySelectorAll(".barra a")) {
  voce.addEventListener("click", (evento) => {
    evento.preventDefault();
    if (voce.hash === "#diario" && voce.hasAttribute("aria-current")) scelto = oggi();
    if (voce.hash === "#aggiungi") dataProposta = parte = null;
    if (voce.hash === "#valutazione") ancoraVoto = null; // si riparte dall'ultima giornata
    vai(voce.hash.slice(1));
  });
}
addEventListener("hashchange", () => mostraVista());

// App lasciata aperta dalla sera prima: se guardavi "oggi", passa al giorno nuovo
let ultimoOggi = oggi();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (ultimoOggi === oggi()) {
    // Stesso giorno, ma è passato da mattina a sera: cambia il saluto (se non stai scrivendo il peso)
    const vuoto = document.querySelector(".oggi-vuoto");
    if (vuoto && !trova("vista-diario").hidden && momento() !== momentoMostrato && !(trova("peso-oggi") && trova("peso-oggi").value)) mostraDiario();
    return;
  }
  if (scelto === ultimoOggi) scelto = oggi();
  if (ancora === numeroGiorno(ultimoOggi)) ancora = numeroGiorno(oggi());
  ultimoOggi = oggi();
  if (!trova("vista-diario").hidden) mostraDiario();
  if (!trova("vista-andamento").hidden) mostraAndamento();
  if (!trova("vista-valutazione").hidden) mostraValutazione();
});

avviaValutazione();
mostraVista();

// Lo sfondo verde segue la testata, anche quando gira lo schermo. La prima volta non si muove
new ResizeObserver(misuraTestata).observe(document.body);
setTimeout(() => trova("sfondo").classList.add("pronto"), 60);
