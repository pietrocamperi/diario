// La corporatura: con altezza e peso calcola il BMI (indice di massa corporea) e dice in che fascia sei.
// Le fasce sono quelle dell'Organizzazione mondiale della sanità per gli adulti. È un'indicazione, non un parere medico.
// Altezza ed età le scrivi tu nell'app: restano nel cassetto del telefono, mai nel codice.
// Il peso è quello che segni ogni giorno nel diario.

const CHIAVE_CORPO = "diario.corpo";

// Le fasce del BMI. "fino" è il primo valore della fascia dopo
const FASCE_BMI = [
  { fino: 18.5, nome: "Sottopeso", emoji: "🪶", colore: "#2f7fd8" },
  { fino: 25, nome: "Normopeso", emoji: "💚", colore: "#1f7a54" },
  { fino: 30, nome: "Sovrappeso", emoji: "🟡", colore: "#d99400" },
  { fino: Infinity, nome: "Obesità", emoji: "🟠", colore: "#e0612a" },
];
// La barra va da 15 a 35: oltre, la pallina resta in fondo
const BMI_DA = 15, BMI_A = 35;

const leggiCorpo = () => leggiCassetto(CHIAVE_CORPO);
const unDecimale = (numero) => Math.round(numero * 10) / 10;
const calcolaBMI = (peso, altezza) => unDecimale(peso / (altezza / 100) ** 2);
const pesoDaBMI = (bmi, altezza) => unDecimale(bmi * (altezza / 100) ** 2);
const fasciaDi = (bmi) => FASCE_BMI.find((fascia) => bmi < fascia.fino);
const posizione = (bmi) => (Math.min(Math.max(bmi, BMI_DA), BMI_A) - BMI_DA) / (BMI_A - BMI_DA) * 100;
const conSegno = (numero) => (numero > 0 ? "+" : numero < 0 ? "−" : "") + bello(Math.abs(numero));

// Il messaggio se altezza o età non vanno bene, altrimenti niente
function problemaCorpo(altezza, eta) {
  if (Number.isNaN(altezza) || Number.isNaN(eta)) return "Scrivi solo numeri, per esempio 175 per l'altezza e 30 per l'età.";
  if (altezza !== null && (altezza < 120 || altezza > 230)) return "Scrivi l'altezza in centimetri, per esempio 175.";
  if (eta !== null && (!Number.isInteger(eta) || eta < 10 || eta > 110)) return "Scrivi l'età in anni interi, per esempio 30.";
  return "";
}

// Tutte le pesate fino a un certo giorno, dalla più vecchia
function pesateFino(giorni, fine) {
  return Object.keys(giorni).sort()
    .filter((data) => giorni[data].peso != null && numeroGiorno(data) <= fine)
    .map((data) => ({ giorno: numeroGiorno(data), valore: giorni[data].peso }));
}

// La scheda in Andamento. "tratto" è il periodo scelto (settimana, mese o tutto)
function schedaCorpo(giorni, tratto) {
  const corpo = leggiCorpo();
  const pesate = pesateFino(giorni, tratto.fine);
  const ultima = pesate[pesate.length - 1];
  const modulo = moduloCorpo(corpo, giorni);
  const modifica = crea("button", undefined, "piccolo");
  modifica.type = "button";
  modifica.append(icona("matita"), crea("span", "Modifica"));
  modifica.setAttribute("aria-label", "Modifica altezza, età e peso");
  const scheda = gruppo("scheda corpo",
    gruppo("riga-titolo", gruppo("con-icona", tessera("corpo", "viola"), crea("h2", "Corporatura")), modifica));

  // Mancano i dati: il modulo è già aperto e spiega cosa serve
  if (!corpo.altezza || !ultima) {
    modifica.hidden = true;
    scheda.append(crea("p", !corpo.altezza
      ? "Scrivi altezza ed età: ti dico se sei sottopeso, normopeso o sovrappeso, e come cambia nel tempo."
      : "Segna il tuo peso: con l'altezza calcolo la tua corporatura.", "tenue"), modulo);
    return scheda;
  }

  modulo.hidden = true;
  modifica.addEventListener("click", () => {
    faiPosto(scheda, () => { modulo.hidden = !modulo.hidden; });
    modifica.setAttribute("aria-expanded", !modulo.hidden);
    if (!modulo.hidden) modulo.querySelector("input").focus({ preventScroll: true });
  });
  modifica.setAttribute("aria-expanded", "false");
  scheda.append(modulo, ...esitoCorpo(corpo, ultima, pesate, giorni, tratto));
  return scheda;
}

function esitoCorpo(corpo, ultima, pesate, giorni, tratto) {
  const { altezza, eta } = corpo;
  const bmi = calcolaBMI(ultima.valore, altezza);
  const fascia = fasciaDi(bmi);
  const ragazzo = eta != null && eta < 18; // sotto i 18 anni le fasce degli adulti non valgono
  const minimo = pesoDaBMI(18.5, altezza);
  const massimo = pesoDaBMI(24.9, altezza);
  const pezzi = [];

  // Il risultato: emoji, fascia e BMI
  const numero = crea("b", bello(bmi));
  contaFino(numero, bmi, { da: BMI_DA, durata: 900, ritardo: 150 });
  const titolo = crea("h3", ragazzo ? "La tua corporatura" : fascia.nome);
  pezzi.push(gruppo("corpo-esito",
    crea("span", ragazzo ? "📏" : fascia.emoji, "faccina"),
    gruppo("", titolo, gruppo("bmi", crea("span", "BMI "), numero,
      crea("small", ` · ${bello(ultima.valore)} kg, ${ultima.giorno === numeroGiorno(oggi()) ? "oggi" : dataBreve(ultima.giorno)}`)))));

  // La barra delle fasce con la pallina
  const metro = gruppo("metro");
  metro.setAttribute("role", "img");
  metro.setAttribute("aria-label", `BMI ${bello(bmi)}${ragazzo ? "" : ": " + fascia.nome.toLowerCase()}`);
  const fasce = gruppo("fasce");
  let da = BMI_DA;
  for (const f of FASCE_BMI) {
    const pezzo = crea("i");
    pezzo.style.flex = Math.min(f.fino, BMI_A) - da;
    pezzo.style.background = f.colore;
    if (f === fascia) pezzo.className = "qui";
    fasce.append(pezzo);
    da = f.fino;
  }
  const cursore = gruppo("cursore", crea("b"));
  cursore.style.setProperty("--dove", posizione(bmi));
  cursore.style.setProperty("--colore", fascia.colore);
  metro.append(fasce, cursore);
  const tacche = gruppo("tacche");
  for (const valore of [18.5, 25, 30]) {
    const tacca = crea("span", bello(valore));
    tacca.style.left = posizione(valore) + "%";
    tacche.append(tacca);
  }
  pezzi.push(quandoSiVede(metro), tacche);

  // Quanto manca, in kg
  let distanza;
  if (ragazzo) distanza = "Sotto i 18 anni queste fasce non valgono: per i ragazzi si usano le curve di crescita.";
  else if (bmi < 18.5) distanza = `Ti mancano ${bello(unDecimale(minimo - ultima.valore))} kg per entrare nel normopeso.`;
  else if (bmi < 25) distanza = `Sei ${bello(unDecimale(ultima.valore - minimo))} kg sopra il limite basso e ${bello(unDecimale(Math.max(massimo - ultima.valore, 0)))} kg sotto quello alto.`;
  else distanza = `Sei ${bello(unDecimale(ultima.valore - massimo))} kg oltre il normopeso.`;
  const voluto = pesoVoluto(ultima.valore);
  pezzi.push(gruppo("corpo-righe",
    riga("Normopeso per la tua altezza", `${bello(minimo)} – ${bello(massimo)} kg`), voluto.riga),
  crea("p", distanza + voluto.frase, "piccola"));

  pezzi.push(...andamentoCorpo(pesate, giorni, tratto, altezza));

  const dati = [`Altezza ${bello(altezza)} cm`, eta != null && `età ${eta} anni`].filter(Boolean).join(" · ");
  pezzi.push(crea("p", `${dati}. Il BMI non distingue muscoli e grasso: è un'indicazione, non un parere medico.${eta >= 65 ? " Dopo i 65 anni le fasce vanno lette con il medico." : ""}`, "tenue piccola"));
  return pezzi;
}

function riga(nome, valore) {
  return gruppo("corpo-riga", crea("span", nome), crea("b", valore));
}

// Il peso che vuoi raggiungere, se l'hai scritto negli obiettivi: la riga e la frase su quanto manca
function pesoVoluto(peso) {
  const obiettivi = leggiObiettivi();
  const [min, max] = [obiettivi["peso-min"], obiettivi["peso-max"]];
  if (min == null && max == null) return { riga: null, frase: "" };
  const testo = min == null ? `fino a ${bello(max)}` : max == null || min === max ? bello(min) : `${bello(min)} – ${bello(max)}`;
  const frase = min != null && peso < min ? ` Al peso che vuoi mancano ${bello(unDecimale(min - peso))} kg.`
    : max != null && peso > max ? ` Sei ${bello(unDecimale(peso - max))} kg sopra il peso che vuoi.` : " Sei nel peso che vuoi.";
  return { riga: riga("Il peso che vuoi", testo + " kg"), frase };
}
// Come sono cambiati peso e BMI nel periodo, e quanto hai mangiato in media
function andamentoCorpo(pesate, giorni, { inizio, fine }, altezza) {
  const nelPeriodo = pesate.filter((p) => p.giorno >= inizio);
  const blocco = gruppo("corpo-andamento", crea("h3", "Nel periodo"));
  const adesso = numeroGiorno(oggi());
  const ultima = pesate[pesate.length - 1];

  if (nelPeriodo.length < 2) {
    blocco.append(crea("p", nelPeriodo.length
      ? "C'è una sola pesata: con due o più vedrai come cambia."
      : "Nessuna pesata in questo periodo.", "tenue piccola"));
  } else {
    const primo = nelPeriodo[0];
    const cambio = unDecimale(ultima.valore - primo.valore);
    const settimane = (ultima.giorno - primo.giorno) / 7;
    const ritmo = settimane >= 1 ? unDecimale(cambio / settimane) : null;
    const verso = ritmo === null ? (cambio > 0 ? "sale" : cambio < 0 ? "scende" : "è fermo")
      : Math.abs(ritmo) < 0.1 ? "è stabile" : ritmo > 0 ? "sale" : "scende";
    const freccia = { sale: "↗", scende: "↘", "è fermo": "→", "è stabile": "→" }[verso];
    blocco.append(
      riga("Peso", `${bello(primo.valore)} → ${bello(ultima.valore)} kg (${conSegno(cambio)})`),
      riga("BMI", `${bello(calcolaBMI(primo.valore, altezza))} → ${bello(calcolaBMI(ultima.valore, altezza))}`),
      crea("p", `${freccia} Il peso ${verso}${ritmo !== null && Math.abs(ritmo) >= 0.1 ? `: circa ${conSegno(ritmo)} kg a settimana` : ""}.`, "piccola"));
  }

  // La dieta dello stesso periodo: solo le giornate complete con le calorie
  const calorie = Object.values(giorni)
    .filter((g) => numeroGiorno(g.data) >= inizio && numeroGiorno(g.data) <= fine && !g.parziale && g.totali.kcal != null)
    .map((g) => g.totali.kcal);
  if (calorie.length) {
    blocco.append(riga("Calorie in media", `${bello(Math.round(calorie.reduce((a, b) => a + b, 0) / calorie.length))} kcal · ${quanti(calorie.length, "giorno", "giorni")}`));
  }

  // Un promemoria gentile, solo guardando il periodo di adesso
  if (fine >= adesso && ultima && adesso - ultima.giorno > 7) {
    blocco.append(crea("p", `Ultima pesata ${quanti(adesso - ultima.giorno, "giorno", "giorni")} fa. Basta una volta a settimana, sempre al mattino.`, "piccola promemoria"));
  }
  return [blocco];
}

// Altezza, età e peso di oggi. Il peso finisce nel diario, nel giorno di oggi
function moduloCorpo(corpo, giorni) {
  const casella = (id, nome, unita, valore, modo) => {
    const input = crea("input");
    Object.assign(input, { id, type: "text", inputMode: modo, autocomplete: "off", value: scriviNumero(valore ?? null) });
    const etichetta = crea("label", nome);
    etichetta.htmlFor = id;
    return gruppo("", etichetta, gruppo("con-unita", input, crea("span", unita)));
  };
  const pesoOggi = giorni[oggi()]?.peso;
  const salva = crea("button", "Salva", "principale intera");
  const modulo = crea("form", undefined, "griglia modulo-corpo");
  modulo.append(
    casella("corpo-altezza", "Altezza", "cm", corpo.altezza, "decimal"),
    casella("corpo-eta", "Età", "anni", corpo.eta, "numeric"),
    gruppo("intera", ...casella("corpo-peso", "Peso di oggi", "kg", pesoOggi, "decimal").children),
    salva);
  modulo.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const altezza = leggiNumero(trova("corpo-altezza").value);
    const eta = leggiNumero(trova("corpo-eta").value);
    const peso = leggiNumero(trova("corpo-peso").value);
    const problema = problemaCorpo(altezza, eta) || problemaPeso(peso);
    if (problema) return avvisa(problema);
    if (altezza === null) return avvisa("Scrivi almeno l'altezza, in centimetri.");
    scriviCassetto(CHIAVE_CORPO, { altezza, eta });
    if (peso !== null) {
      const salvati = leggiCassetto(CHIAVE_GIORNI);
      const data = oggi();
      salvati[data] ||= { data, pasti: [], totali: {}, peso: null, nota: "" };
      salvati[data].peso = peso;
      scriviCassetto(CHIAVE_GIORNI, salvati);
    }
    document.activeElement?.blur(); // chiude la tastiera
    segnala("Dati salvati", true);
    mostraAndamento();
  });
  return modulo;
}

// Per la copia di sicurezza: vero se i dati del corpo hanno la forma giusta (o mancano)
function corpoValido(corpo) {
  if (corpo === undefined) return true;
  return corpo !== null && typeof corpo === "object" && !Array.isArray(corpo) &&
    Object.values(corpo).every((x) => x === null || Number.isFinite(x)) &&
    !problemaCorpo(corpo.altezza ?? null, corpo.eta ?? null);
}
