// Le giornate fatte a pezzi: quali pasti ci sono, quali mancano, e come si uniscono.
// Qui si fanno solo i conti: non si disegna e non si salva niente.
//
// Una giornata incompleta ha in più "parziale: true". Le giornate di prima non ce l'hanno:
// per loro non cambia nulla.

// I quattro pasti di una giornata, con icona e colore
const PASTI = {
  colazione: { icona: "tazza", colore: "ambra", aggiunto: "aggiunta" },
  pranzo: { icona: "sole", colore: "arancio", aggiunto: "aggiunto" },
  merenda: { icona: "mela", colore: "rosa", aggiunto: "aggiunta" },
  cena: { icona: "luna", colore: "viola", aggiunto: "aggiunta" },
};
const ORDINE_PASTI = ["colazione", "brunch", "pranzo", "merenda", "aperitivo", "cena", "dopocena"];
const NOMI_VALORI = { kcal: "Calorie", proteine: "Proteine", grassi: "Grassi", carboidrati: "Carboidrati", fibre: "Fibre" };

const maiuscola = (testo) => testo[0].toUpperCase() + testo.slice(1);

// "colazione, pranzo e cena"
const elenca = (nomi) => (nomi.length < 2 ? nomi.join("") : nomi.slice(0, -1).join(", ") + " e " + nomi[nomi.length - 1]);

// "Cena (pizzeria)" e "cena" sono lo stesso pasto
const nomePulito = (nome) => nome.toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]/g, "");
function chiavePasto(nome) {
  const pulito = nomePulito(nome);
  return ORDINE_PASTI.find((chiave) => pulito.startsWith(chiave)) || pulito;
}

// Alcuni pasti tengono il posto di altri: con il brunch non mancano più colazione e pranzo
const VALE_PER = { brunch: ["colazione", "pranzo"], spuntino: ["merenda"], dopocena: ["cena"], aperitivo: ["cena"] };
const copertiDa = (pasto) => {
  const chiave = chiavePasto(pasto.nome);
  return chiave === "brunch" || chiave === "spuntino" ? VALE_PER[chiave] : [chiave];
};
const pastiMancanti = (giorno) =>
  Object.keys(PASTI).filter((chiave) => !giorno.pasti.some((pasto) => copertiDa(pasto).includes(chiave)));

// Dal testo prende solo i pasti della parte scelta, per esempio ["colazione", "pranzo"].
// Spuntini e workout vanno con gli altri, a meno che nel testo ci siano pasti lasciati fuori.
function scegliPasti(pasti, parte) {
  if (!parte) return pasti;
  const suo = (pasto) => {
    const chiave = chiavePasto(pasto.nome);
    return parte.includes(chiave) || (VALE_PER[chiave] || []).some((altra) => parte.includes(altra));
  };
  const diTroppo = pasti.some((pasto) => PASTI[chiavePasto(pasto.nome)] && !suo(pasto));
  const presi = pasti.filter((pasto) => suo(pasto) || (!diTroppo && !PASTI[chiavePasto(pasto.nome)] && !VALE_PER[chiavePasto(pasto.nome)]));
  return presi.some(suo) ? presi : [];
}

// I pasti già salvati di cui il pasto nuovo prenderebbe il posto
function gemelli(salvati, nuovo) {
  const stessi = salvati.filter((pasto) => chiavePasto(pasto.nome) === chiavePasto(nuovo.nome));
  const precisi = stessi.filter((pasto) => nomePulito(pasto.nome) === nomePulito(nuovo.nome));
  return precisi.length ? precisi : stessi;
}

const stessoPasto = (a, b) => a.cibi === b.cibi && a.kcal === b.kcal && a.proteine === b.proteine;

const arrotonda = (numero) => Math.round(numero * 10) / 10;

// La somma di un valore, o null se a qualche pasto manca
const sommaPasti = (pasti, campo) =>
  (pasti.every((pasto) => pasto[campo] != null) ? arrotonda(pasti.reduce((somma, pasto) => somma + pasto[campo], 0)) : null);

// Mette i pasti in ordine. Quelli senza un posto fisso (spuntino, workout) restano dopo chi avevano davanti
function inOrdineDiPasto(...gruppi) {
  return gruppi.flatMap((pasti) => {
    let posto = 0;
    return pasti.map((pasto) => {
      const fisso = ORDINE_PASTI.indexOf(chiavePasto(pasto.nome));
      posto = fisso < 0 ? posto + 0.01 : fisso + 1;
      return { pasto, posto };
    });
  }).sort((a, b) => a.posto - b.posto).map(({ pasto }) => pasto);
}

// Grassi e carboidrati stimati valgono per la giornata com'era: se cambia, si rifanno
function senzaStime(oggetto) {
  if (!oggetto.stimati) return { ...oggetto };
  const { stimati, ...resto } = oggetto;
  return { ...resto, grassi: null, carboidrati: null };
}

// Unisce i pasti "nuovi" a quelli già salvati e rifà i totali su tutto l'insieme.
// "testo" è il riassunto letto (può avere più pasti di quelli scelti), "fidati" usa i totali scritti se sono di tutta la giornata.
// Quello che non si può sapere non viene inventato: finisce negli avvisi.
function unisciPasti(vecchio, testo, nuovi, fidati) {
  const salvati = vecchio ? vecchio.pasti.map(senzaStime) : [];
  const totaliPrima = vecchio ? senzaStime(vecchio.totali) : {};
  const tolti = salvati.filter((pasto) => nuovi.some((nuovo) => gemelli(salvati, nuovo).includes(pasto)));
  const tenuti = salvati.filter((pasto) => !tolti.includes(pasto));
  const avvisi = [];

  // I totali scritti nel testo valgono per i pasti del testo, oppure per tutta la giornata fin qui?
  const haChiave = (pasti, nome) => pasti.some((pasto) => chiavePasto(pasto.nome) === chiavePasto(nome));
  const altri = tenuti.filter((pasto) => !haChiave(testo.pasti, pasto.nome));
  let diTutto = !altri.length;
  for (const campo of altri.length ? ["kcal", "proteine"] : []) {
    const delTesto = sommaPasti(testo.pasti, campo);
    const degliAltri = sommaPasti(altri, campo);
    const scritto = testo.totali[campo];
    if (scritto == null || delTesto == null || degliAltri == null) continue;
    diTutto = Math.abs(scritto - delTesto - degliAltri) < Math.abs(scritto - delTesto);
    const distanza = Math.abs(scritto - delTesto - (diTutto ? degliAltri : 0));
    if (distanza > Math.max(scritto * 0.05, 2)) {
      avvisi.push(`${NOMI_VALORI[campo]}: il totale scritto (${scritto}) non torna con i pasti. Ho usato la somma dei pasti.`);
    }
    break;
  }
  const inPiu = testo.pasti.some((pasto) => !nuovi.includes(pasto) && !haChiave(tenuti, pasto.nome));
  const copre = diTutto ? (inPiu ? "" : "tutto") : (nuovi.length === testo.pasti.length ? "nuovi" : "");

  // Un pasto solo con il suo totale: le fibre scritte nel totale sono le sue
  const soloLui = nuovi.length === 1 && testo.pasti.length === 1 && (copre === "nuovi" || !tenuti.length);
  const pronti = nuovi.map((pasto) => {
    if (!soloLui) return pasto;
    const completo = { ...pasto };
    for (const campo in NOMI_VALORI) completo[campo] ??= testo.totali[campo] ?? null;
    return completo;
  });

  const insieme = inOrdineDiPasto(tenuti, pronti);
  const nomi = (pasti) => elenca(pasti.map((pasto) => pasto.nome.toLowerCase()));
  const totali = {};
  for (const campo in NOMI_VALORI) totali[campo] = totale(campo);

  function totale(campo) {
    const scritto = testo.totali[campo] ?? null;
    const prima = totaliPrima[campo] ?? null;
    if (fidati && copre === "tutto" && scritto !== null) return scritto;
    const somma = insieme.length ? sommaPasti(insieme, campo) : null;
    if (somma !== null) return somma;
    if (copre === "tutto" && scritto !== null) return scritto;
    if (!pronti.length) return prima;

    const nuovo = copre === "nuovi" && scritto !== null ? scritto : sommaPasti(pronti, campo);
    const noti = (pasti) => pasti.reduce((conto, pasto) => conto + (pasto[campo] ?? 0), 0);
    if (nuovo === null && prima === null) {
      return pronti.some((pasto) => pasto[campo] != null) ? arrotonda(noti(pronti)) : null;
    }
    // Se il totale di prima era la somma dei valori scritti, so esattamente quanto togliere
    const eraSomma = prima !== null && Math.abs(noti(salvati) - prima) < 0.05;
    const tolto = eraSomma ? noti(tolti) : tolti.length ? sommaPasti(tolti, campo) : 0;
    const resto = prima === null ? noti(tenuti) : tolto === null ? null : Math.max(prima - tolto, 0);
    if (resto === null) {
      avvisi.push(`${NOMI_VALORI[campo]}: non so quante erano di ${nomi(tolti)} prima del cambio. Controlla il totale con "Correggi".`);
      return tenuti.length ? prima : nuovo;
    }
    if (nuovo === null) avvisi.push(`${NOMI_VALORI[campo]}: per ${nomi(pronti)} non sono scritte. Il totale conta solo il resto.`);
    else if (prima === null && tenuti.length) avvisi.push(`${NOMI_VALORI[campo]}: per ${nomi(tenuti)} non sono scritte. Il totale conta solo il resto.`);
    return arrotonda(resto + (nuovo ?? noti(pronti)));
  }

  // Gli avvisi vecchi restano finché il totale non viene riscritto per intero
  const daPrima = vecchio && tenuti.length && copre !== "tutto" ? vecchio.avvisi || [] : [];
  return { pasti: insieme, totali, avvisi: [...new Set([...daPrima, ...avvisi])] };
}
