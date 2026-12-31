// Uso: node dati.mjs <cartella-demo> → rende credibili i dati finti di ../screenshots/neumorphic/seed.mjs --many 40.
// Nomi veri al posto di "Bench piece 001", più outfit e una valigia più piena. Nessuna foto vera, nessuna AI.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) { console.error("uso: node dati.mjs <cartella-demo>"); process.exit(2); }
const leggi = (n) => JSON.parse(readFileSync(path.join(dir, n), "utf8"));
const scrivi = (n, v) => writeFileSync(path.join(dir, n), `${JSON.stringify(v, null, 2)}\n`);
const colori = { "#f7f5f0": "White", "#e8dcc4": "Cream", "#1c1b1a": "Black", "#b8875a": "Camel", "#34405a": "Navy", "#6b7046": "Olive", "#a2502e": "Rust", "#9aab8c": "Sage", "#7d6a8a": "Plum", "#c9b79c": "Sand", "#3d3d3d": "Charcoal", "#d8cfc0": "Oatmeal" };
const nomi = {
  upperbody: ["cotton T-shirt", "ribbed long-sleeve top", "merino crewneck", "striped boatneck jumper", "linen tank top"],
  lowerbody: ["straight-leg chinos", "corduroy trousers", "high-waisted trousers", "cropped jeans", "wide-leg jeans with raw hem"],
  skirt: ["denim midi skirt", "wrap skirt", "A-line wool skirt", "satin slip skirt", "button-front skirt"],
  dress: ["linen shirt dress", "ribbed knit dress", "wrap dress with long sleeves", "slip dress", "smocked summer dress"],
  shoes: ["suede ankle boots", "canvas sneakers", "leather ballet flats", "chunky-sole loafers", "strappy sandals"],
  wholebody_up: ["quilted jacket", "double-breasted blazer", "trench coat", "denim jacket", "cropped bomber jacket"],
  accessories_up: ["leather belt bag", "canvas tote", "crossbody bag", "straw basket bag", "bucket bag"],
};
const contati = {}, giorno = 86_400_000;
const libreria = leggi("library.json").map((p, i) => {
  if (!p.name.startsWith("Bench piece")) return p;
  const n = contati[p.part] = (contati[p.part] ?? -1) + 1, nome = nomi[p.part][n % nomi[p.part].length];
  const nato = new Date(Date.now() - (4 + i * 3) * giorno).toISOString();
  return { ...p, name: `${colori[p.color]} ${nome}`, tags: [["cotton", "wool", "linen"][i % 3], ["office", "weekend"][i % 2]], createdAt: nato, updatedAt: nato };
});
scrivi("library.json", libreria);

const capo = (s) => libreria.find((p) => p.name.toLowerCase().includes(s.toLowerCase())) ?? (() => { throw new Error(`manca ${s}`); })();
const parte = (p, n) => libreria.filter((x) => x.part === p && !x.status)[n];
const outfit = leggi("outfits.json"), modello = outfit.at(-1);
[
  ["Sunday market with a very long walk after", [parte("upperbody", 5), parte("lowerbody", 4), parte("shoes", 3)]],
  ["Client meeting", [parte("wholebody_up", 3), parte("upperbody", 0), parte("lowerbody", 1), parte("shoes", 0)]],
  ["Rust dress, camel coat", [capo("Rust midi dress"), capo("Camel wool coat"), parte("shoes", 2)]],
  ["Train to Turin", [parte("upperbody", 6), parte("skirt", 1), parte("shoes", 4), capo("Black tote bag")]],
].forEach(([name, capi], i) => {
  const pieces = capi.map((c) => ({ itemId: c.id, variantId: c.defaultVariantId }));
  outfit.push({ ...modello, id: `00000000-0000-4000-9000-00000000000${i}`, name, pieces, itemIds: pieces.map((p) => p.itemId) });
});
scrivi("outfits.json", outfit);

const valigie = leggi("suitcases.json");
const lisbona = valigie.find((v) => v.title.startsWith("Lisbon"));
for (const [p, n, packed] of [["dress", 1, true], ["upperbody", 5, false], ["upperbody", 7, false], ["shoes", 3, true], ["lowerbody", 5, false], ["accessories_up", 2, false], ["skirt", 2, false]])
  lisbona.pieces.push({ itemId: parte(p, n).id, packed });
valigie.push({ ...lisbona, id: "00000000-0000-4000-9000-0000000000aa", title: "Christmas at my parents' house", pieces: lisbona.pieces.slice(2, 11).map((p) => ({ ...p, packed: true })) });
scrivi("suitcases.json", valigie);
console.log(`${libreria.length} capi, ${outfit.length} outfit, ${valigie.length} valigie`);
