"use strict";
const PAGINA = {
  titolo: "Wardrobe: la scheda di un capo", // titolo della pagina e delle risposte
  // Dove finiscono le risposte, a partire da questa cartella e senza estensione: nascono un .md da leggere e un .json.
  // Es. "../../docs/scelte-ui/2027-01-ordini".
  risposte: "risposte",
  tema: "chiaro", // tema iniziale: "scuro" o "chiaro"
  // Attributi di <html> che danno il tema all'app (null = togli). Senza, il tasto Tema cambia solo la cornice.
  // temi: { scuro: { class: "dark" }, chiaro: { class: null } },
  temi: {},
  // Facoltativo, per copia. insieme: nome nella vista "tutte insieme"; scorre: selettore del riquadro che scorre,
  // se non è la pagina; barra: selettore di una barra fissa in basso che copre il contenuto.
  viste: { guardaroba: { insieme: "Guardaroba" } },
};

/* Aiuti per le varianti: `d` è il documento della copia. AIUTI_CSS vale in tutte le copie, anche in "Oggi". */
const AIUTI_CSS = ``;
const uno = (d, s) => d.querySelector(s);
const tutti = (d, s) => [...d.querySelectorAll(s)];
/** Un elemento nuovo: `el(d, "span.classe", "testo", nodo…)`. */
const el = (d, tipo, ...figli) => {
  const [tag, ...classi] = tipo.split(".");
  const n = d.createElement(tag);
  n.className = classi.join(" ");
  n.append(...figli.filter((f) => f != null && f !== ""));
  return n;
};
/** La variante già scelta su un'altra carta (1 = A, 2 = B), o 0. Per una proposta che la deve seguire anche su un'altra schermata. */
const scelta = (id) => globalThis.SCELTE?.[id] ?? 0;
/** Più pezzi che si impattano sono una carta sola: qui diventano una variante. `{ nome, testo, ...unisci(righe, colonne) }` */
const unisci = (...pezzi) => ({ css: pezzi.map((p) => p.css ?? "").join("\n"), fai: (d) => pezzi.forEach((p) => p.fai?.(d)) });
