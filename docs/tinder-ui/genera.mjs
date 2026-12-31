// Uso: node genera.mjs → riscrive varianti.html, una pagina sola da aprire con doppio clic.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const qui = (p) => new URL(p, import.meta.url);
const leggi = (p) => readFileSync(qui(p), "utf8").replace(/\r\n/g, "\n");
const carte = readdirSync(qui("carte/")).filter((f) => f.endsWith(".js")).sort().map((f) => leggi(`carte/${f}`)).join("\n");
const { PAGINA, CARTE, CONTRASTI } = new Function(`${carte}\nreturn { PAGINA, CARTE, CONTRASTI };`)();

const errori = [], ids = new Set();
const esiste = (c) => existsSync(qui(`copie/${c}.json`));
if (/<\/script/i.test(carte)) errori.push("le carte non possono contenere </script");
if (!CARTE.length) errori.push("CARTE è vuoto: elenca le carte in carte/9-tutte.js");
if (PAGINA.chiave === "nome-progetto") errori.push("scegli PAGINA.chiave in carte/0-pagina.js");
for (const c of CARTE) {
  if (!c.id || c.id.includes("-") || ids.has(c.id)) errori.push(`${c.id}: id mancante, ripetuto o con un trattino`);
  ids.add(c.id);
  for (const k of ["modulo", "titolo", "oggi", "copia", "focus"]) if (!c[k]) errori.push(`${c.id}: manca ${k}`);
  if (!(c.varianti?.length >= 1 && c.varianti.length <= 3)) errori.push(`${c.id}: servono da 1 a 3 varianti`);
  for (const v of c.varianti ?? []) if (!v.nome || !v.testo || !(v.css || v.fai)) errori.push(`${c.id}: a una variante manca nome, testo, o css/fai`);
}
for (const [voci] of CONTRASTI) for (const v of voci) {
  const [id, lettera] = v.split("-");
  if (!CARTE.find((c) => c.id === id)?.varianti?.["ABC".indexOf(lettera)]) errori.push(`CONTRASTI: ${v} non esiste`);
}
const usate = new Set([...CARTE.flatMap((c) => [c.copia, ...(c.insieme ?? [])]), ...Object.keys(PAGINA.viste)]);
for (const c of usate) if (!esiste(c)) errori.push(`manca copie/${c}.json`);
if (errori.length) { console.error(errori.join("\n")); process.exit(1); }

const caratteri = new Set();
const copie = Object.fromEntries([...usate].map((c) => {
  const copia = JSON.parse(leggi(`copie/${c}.json`));
  copia.css = copia.css.replace(/@font-face\s*\{[^}]*\}/g, (f) => (caratteri.add(f), ""));
  return [c, copia];
}));
const pagina = leggi("modello.html")
  .replace("/*TITOLO*/", () => PAGINA.titolo.replace(/[<&]/g, ""))
  .replace("/*CARATTERI*/", () => [...caratteri].join("\n"))
  .replace("/*COPIE*/", () => JSON.stringify(copie).replace(/</g, "\\u003c"))
  .replace("/*CARTE*/", () => carte);
writeFileSync(qui("varianti.html"), pagina);
console.log(`varianti.html: ${CARTE.length} carte, ${Math.round(pagina.length / 1024)} KB`);
