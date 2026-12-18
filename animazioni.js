// Le animazioni: come si muovono le cose. Non legge e non salva mai i dati del diario.
// I movimenti semplici sono in style.css; qui ci sono quelli che hanno bisogno di un comando.
//
// REGOLA PER LA FLUIDITÀ: si animano solo "transform" e "opacity". Li muove la scheda grafica,
// senza ricalcolare la pagina. Altezze, ritagli, ombre e sfondi animati fanno scattare il telefono.

// Vero se sul telefono è attiva l'opzione "rimuovi animazioni": in quel caso non si muove niente
const calma = matchMedia("(prefers-reduced-motion: reduce)");
const MORBIDA = "cubic-bezier(.22, 1, .36, 1)";

const aspetta = (millesimi) => new Promise((fatto) => setTimeout(fatto, millesimi));

function icona(nome) {
  const svg = disegna("svg", { class: "icona", "aria-hidden": true });
  svg.append(disegna("use", { href: "#i-" + nome }));
  return svg;
}

// Cambia quello che si vede: prima il vecchio se ne va (in un attimo), poi il nuovo compare sfumando.
// Mai due pagine visibili insieme, così le scritte non si sovrappongono. "verso" è -1, 0 o 1.
// Si anima solo l'opacità del nuovo: uno spostamento sposterebbe anche i pulsanti fissi in basso.
let finisciPassaggio = null;
function cambia(vecchio, mostraNuovo, verso = 0) {
  if (finisciPassaggio) finisciPassaggio();
  if (!vecchio || calma.matches || document.hidden) return mostraNuovo();
  // Resta fermo dov'era anche se la pagina torna in cima
  vecchio.style.top = vecchio.getBoundingClientRect().top - parseFloat(getComputedStyle(vecchio).marginTop) + "px";
  vecchio.classList.add("esce");
  mostraNuovo();
  const nuovo = [...vecchio.parentElement.children].find((e) => e !== vecchio && !e.hidden && e.matches(".vista, .contenuto"));
  const esce = vecchio.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${verso * -14}px)` }],
    { duration: 110, easing: "ease-in", fill: "forwards" });
  if (nuovo) nuovo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 230, delay: 100, easing: "ease-out", fill: "backwards" });
  finisciPassaggio = () => {
    finisciPassaggio = null;
    vecchio.hidden = true;
    vecchio.classList.remove("esce");
    vecchio.style.top = "";
    esce.cancel();
  };
  esce.onfinish = finisciPassaggio;
}
// Disegna una scheda per fotogramma: la prima subito, le altre mentre questa sta già entrando.
// Così la pagina risponde al dito senza aspettare che sia pronto tutto.
const turni = new WeakMap();
function aPezzi(dove, gruppi) {
  const turno = {};
  turni.set(dove, turno);
  const pezzi = (fare) => [fare()].flat().filter(Boolean);
  dove.classList.remove("in-arrivo");
  if (calma.matches || document.hidden) return dove.replaceChildren(...gruppi.flatMap(pezzi));
  dove.classList.add("in-arrivo"); // tiene lunga la pagina: così non salta mentre si riempie
  const [primo, ...altri] = gruppi;
  dove.replaceChildren(...pezzi(primo));
  function prossimo() {
    if (turni.get(dove) !== turno) return; // nel frattempo è cambiata pagina
    if (altri.length) {
      dove.append(...pezzi(altri.shift()));
      requestAnimationFrame(prossimo);
    } else dove.classList.remove("in-arrivo");
  }
  requestAnimationFrame(prossimo);
}

// Un riquadro cambia altezza una volta sola: quello che sta sotto scorre fino al posto nuovo
function faiPosto(riquadro, cambiaDentro) {
  const prima = riquadro.offsetHeight;
  cambiaDentro();
  const salto = riquadro.offsetHeight - prima;
  if (!salto || calma.matches || document.hidden) return;
  for (let dopo = riquadro.nextElementSibling; dopo; dopo = dopo.nextElementSibling) {
    dopo.animate([{ transform: `translateY(${-salto}px)` }, { transform: "none" }], { duration: 340, easing: MORBIDA });
  }
}

// L'anello delle calorie è già disegnato intero: due mezzi anelli grigi lo coprono e girano via.
// "pieno" va da 0 a 1. Alla fine si tolgono e resta l'anello vero.
function scopriAnello(pieno, colori, ritardo) {
  const velo = gruppo("velo", gruppo("mezzo destro", crea("i")), gruppo("mezzo sinistro", crea("i")),
    gruppo("punta"), gruppo("punta"));
  const [destro, sinistro, inizio, punta] = [velo.children[0].firstChild, velo.children[1].firstChild, velo.children[2], velo.children[3]];
  inizio.style.setProperty("--colore", colori[0]);
  punta.style.setProperty("--colore", colori[1]);
  const passi = Array.from({ length: 25 }, (_, i) => 360 * pieno * (1 - (1 - i / 24) ** 4));
  const gira = (pezzo, gradi) => pezzo.animate(passi.map((g) => ({ transform: `rotate(${gradi(g)}deg)` })),
    { duration: 950, delay: ritardo + 120, fill: "both" });
  gira(destro, (g) => Math.min(g, 180));
  gira(sinistro, (g) => Math.max(g - 180, 0));
  gira(punta, (g) => g).onfinish = () => velo.remove();
  return velo;
}

// Da che parte arrivano le schede: di lato quando si sfogliano i giorni, altrimenti dal basso
function daCheParte(dove, verso, ritardo = 0) {
  dove.style.setProperty("--lato", verso * 30 + "px");
  dove.style.setProperty("--sotto", verso ? "0px" : "18px");
  dove.style.setProperty("--attesa", ritardo + "ms");
}

// Fa arrivare un pezzo da un lato
function scivola(elemento, verso, durata = 280) {
  if (calma.matches) return;
  elemento.animate([{ opacity: 0, transform: `translateX(${verso * 18}px)` }, { opacity: 1, transform: "none" }],
    { duration: durata, easing: MORBIDA });
}

// Fa uscire le schede prima di toglierle
async function portaVia(dove) {
  if (calma.matches || document.hidden) return;
  for (const scheda of dove.children) {
    scheda.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.92) translateY(14px)" }],
      { duration: 220, easing: "ease-in", fill: "forwards" });
  }
  await aspetta(220);
}

// Un numero che sale fino al suo valore. Il valore giusto è scritto subito: il movimento viene dopo
function contaFino(elemento, valore, { da = 0, durata = 800, ritardo = 0 } = {}) {
  const decimali = (String(valore).split(".")[1] || "").length;
  const scrivi = (n) => n.toLocaleString("it-IT", { minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: "always" });
  const finale = bello(valore);
  elemento.textContent = finale;
  if (calma.matches || document.hidden) return;
  let inizio = null;
  let scritto = 0;
  function passo(ora) {
    inizio ??= ora + ritardo;
    const t = Math.min(Math.max((ora - inizio) / durata, 0), 1);
    if (t === 1 || document.hidden) { elemento.textContent = finale; return; }
    // Trenta cifre al secondo bastano all'occhio: riscriverle 120 volte sarebbe lavoro buttato
    if (ora - scritto > 30) {
      scritto = ora;
      elemento.textContent = scrivi(da + (valore - da) * (1 - (1 - t) ** 4));
    }
    requestAnimationFrame(passo);
  }
  requestAnimationFrame(passo);
}

// I grafici più in basso si animano solo quando compaiono sullo schermo
const occhio = "IntersectionObserver" in window && new IntersectionObserver((voci) => {
  for (const voce of voci) {
    if (!voce.isIntersecting) continue;
    voce.target.classList.add("visto");
    occhio.unobserve(voce.target);
  }
}, { threshold: 0.2 });

function quandoSiVede(elemento) {
  if (!occhio || calma.matches) return elemento;
  elemento.classList.add("attende");
  occhio.observe(elemento);
  return elemento;
}

// Il pulsante risponde "fatto" per un attimo, poi torna com'era
function rispondi(bottone, testo) {
  if (!bottone.dataset.prima) bottone.dataset.prima = bottone.innerHTML;
  clearTimeout(Number(bottone.dataset.orologio));
  bottone.classList.add("fatto");
  bottone.replaceChildren(icona("spunta"), crea("span", testo));
  bottone.dataset.orologio = setTimeout(() => {
    bottone.classList.remove("fatto");
    bottone.innerHTML = bottone.dataset.prima; // è il contenuto scritto in index.html, non un testo tuo
    delete bottone.dataset.prima;
  }, 1800);
}

// ---------- Sezioni che si aprono e si chiudono ----------

// La sezione cambia altezza una volta sola; a scorrere sono le cose che stanno sotto
function muoviSezione(sezione) {
  const apre = !sezione.open;
  const prima = sezione.offsetHeight;
  sezione.open = apre;
  const salto = sezione.offsetHeight - prima;
  if (!apre) sezione.open = true; // resta aperta finché non ha finito di chiudersi

  const tempo = { duration: 320, easing: MORBIDA, fill: apre ? "backwards" : "both" };
  const mosse = [];
  for (let pezzo = sezione; pezzo && !pezzo.matches(".contenuto"); pezzo = pezzo.parentElement) {
    for (let dopo = pezzo.nextElementSibling; dopo; dopo = dopo.nextElementSibling) {
      // Quello che è fuori dallo schermo non ha bisogno di muoversi
      const { top } = dopo.getBoundingClientRect();
      if (top - Math.max(salto, 0) > innerHeight) break;
      mosse.push([dopo, apre ? [{ transform: `translateY(${-salto}px)` }, { transform: "none" }]
        : [{ transform: "none" }, { transform: `translateY(${salto}px)` }]]);
    }
  }
  for (const dentro of sezione.children) {
    if (dentro.matches("summary")) continue;
    const su = { opacity: 0, transform: "translateY(-10px)" };
    mosse.push([dentro, apre ? [su, { opacity: 1, transform: "none" }] : [{ opacity: 1, transform: "none" }, { ...su, offset: 0.5 }, su]]);
  }
  const tutte = mosse.map(([pezzo, quadri]) => pezzo.animate(quadri, tempo));
  if (apre) return;
  sezione.classList.add("chiude");
  aspetta(320).then(() => {
    sezione.open = false;
    sezione.classList.remove("chiude");
    for (const mossa of tutte) mossa.cancel();
  });
}

document.addEventListener("click", (evento) => {
  const titolo = evento.target.closest("summary");
  if (!titolo || calma.matches || document.hidden) return;
  evento.preventDefault();
  if (!titolo.parentElement.matches(".chiude")) muoviSezione(titolo.parentElement);
});

// ---------- La festa dopo un salvataggio ----------

// Il timbro con la spunta e le foglioline che volano via
function timbro() {
  const elemento = gruppo("timbro", icona("spunta"));
  const colori = ["#b5e8cc", "#fff4d9", "#f6b93b", "#ffffff", "#7fc4a0"];
  for (let i = 0; i < 16; i++) {
    const foglia = crea("b");
    foglia.style.setProperty("--giro", i * 22.5 + (i % 3) * 5 + "deg");
    foglia.style.setProperty("--lontano", -(104 + (i % 4) * 22) + "px");
    foglia.style.setProperty("--colore", colori[i % colori.length]);
    elemento.append(foglia);
  }
  return elemento;
}

// La bilancia: l'ago oscilla, si ferma, e il numero sale fino al peso
function bilancia(peso, pesoPrima) {
  const svg = disegna("svg", { viewBox: "0 0 220 124", "aria-hidden": true });
  svg.append(disegna("path", { d: "M18 112a92 92 0 0 1 184 0", fill: "rgba(255,255,255,.1)", stroke: "rgba(255,255,255,.34)", "stroke-width": 3, "stroke-linecap": "round" }));
  for (let gradi = -75; gradi <= 75; gradi += 15) {
    svg.append(disegna("line", {
      x1: 110, x2: 110, y1: 32, y2: gradi % 75 === 0 ? 46 : 41, stroke: gradi === 0 ? "#f6b93b" : "#b5e8cc",
      "stroke-width": 3, "stroke-linecap": "round", transform: `rotate(${gradi} 110 112)`,
    }));
  }
  const ago = disegna("g", { class: "ago" });
  ago.append(disegna("path", { d: "M107 112L110 50l3 62z", fill: "#fff", stroke: "#fff", "stroke-width": 2, "stroke-linejoin": "round" }));
  svg.append(ago, disegna("circle", { cx: 110, cy: 112, r: 9, fill: "#fff" }), disegna("circle", { cx: 110, cy: 112, r: 3.5, fill: "#1f7a54" }));

  const numero = crea("span");
  const cifra = crea("p", undefined, "cifra");
  cifra.append(numero, crea("small", " kg"));
  contaFino(numero, peso, { da: pesoPrima ?? peso * 0.9, durata: 900, ritardo: 240 });
  const sigillo = gruppo("sigillo", icona("spunta"));
  return gruppo("quadrante", svg, sigillo, cifra);
}

// Il foglio verde si apre dal pulsante toccato, dice "fatto", poi si ripiega nella testata.
// "dietro" prepara la pagina sotto mentre è coperta. I dati sono già salvati prima di arrivare qui.
async function festeggia({ titolo, dettaglio, peso, pesoPrima, da }, dietro) {
  if (calma.matches || document.hidden) {
    dietro(0);
    segnala(titolo, true);
    return;
  }
  const festa = trova("festa");
  const riquadro = da && da.getBoundingClientRect();
  const largo = Math.min(innerWidth, 480);
  const x = riquadro ? riquadro.left + riquadro.width / 2 - (innerWidth - largo) / 2 : largo / 2;
  const y = riquadro ? riquadro.top + riquadro.height / 2 : innerHeight * 0.7;
  festa.style.setProperty("--x", x + "px");
  festa.style.setProperty("--y", y + "px");
  // Quanto deve crescere la goccia (larga 120) per coprire anche l'angolo più lontano
  festa.style.setProperty("--grande", Math.hypot(Math.max(x, largo - x), Math.max(y, innerHeight - y)) / 58);
  festa.classList.remove("piega");
  festa.replaceChildren(gruppo("goccia"), gruppo("telo"), gruppo("cuore", peso != null ? bilancia(peso, pesoPrima) : timbro(),
    crea("p", titolo, "titolo"), dettaglio && crea("p", dettaglio, "dettaglio")));
  festa.hidden = false;
  if (navigator.vibrate) navigator.vibrate([12, 260, 22]);

  // Chi ha fretta può toccare per saltarla
  const tocco = aspetta(350).then(() => new Promise((fatto) => festa.addEventListener("click", fatto, { once: true })));
  await Promise.race([aspetta(peso != null ? 1850 : 1500), tocco]);

  dietro(260);
  festa.style.setProperty("--testata", altezzaTestata + "px");
  festa.classList.add("piega");
  await aspetta(450);
  festa.hidden = true;
  festa.replaceChildren();
}

// ---------- Sfogliare i giorni col dito ----------

// Chiama "sfoglia" con 1 (avanti) o -1 (indietro) quando il dito scorre di lato
function sfogliaCol(dito, sfoglia) {
  let partenza = null;
  dito.addEventListener("touchstart", (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    // I bordi dello schermo servono al gesto "indietro" del telefono
    partenza = e.touches.length === 1 && x > 32 && x < innerWidth - 32 && !e.target.closest("input, textarea") ? { x, y, ora: Date.now() } : null;
  }, { passive: true });
  dito.addEventListener("touchend", (e) => {
    if (!partenza) return;
    const { clientX: x, clientY: y } = e.changedTouches[0];
    const [largo, alto] = [x - partenza.x, y - partenza.y];
    if (Math.abs(largo) > 64 && Math.abs(largo) > Math.abs(alto) * 2 && Date.now() - partenza.ora < 600) sfoglia(largo < 0 ? 1 : -1);
    partenza = null;
  }, { passive: true });
  dito.addEventListener("touchcancel", () => { partenza = null; }, { passive: true });
}
