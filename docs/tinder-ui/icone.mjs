// Uso: node icone.mjs → scrive carte/00-icone.js con i tracciati Phosphor che le carte usano (gli stessi dell'app).
import { readFileSync, writeFileSync } from "node:fs";
const nomi = "Plus X Check CaretDown CaretRight CaretUp MagnifyingGlass DotsThree Sparkle MagicWand Palette Broom GearSix Suitcase CoatHanger Heart Trash Tag ArrowCounterClockwise SortAscending Star Bag DownloadSimple UploadSimple Info PencilSimple TShirt SquaresFour Images Notebook Wall HandHeart CheckCircle Camera Lightbulb Export LockSimple FileZip Pants Dress Sneaker Hoodie Handbag".split(" ");
const icone = {};
for (const n of nomi) {
  let testo;
  try { testo = readFileSync(new URL(`../../node_modules/@phosphor-icons/react/dist/defs/${n}.es.js`, import.meta.url), "utf8"); } catch { console.warn(`manca ${n}`); continue; }
  const peso = (p) => [...(testo.split(`"${p}",`)[1] ?? "").split(/\n  \],?/)[0].matchAll(/\bd: "([^"]+)"/g)].map((m) => m[1]).join(" ");
  icone[n] = [peso("regular"), peso("fill")];
}
writeFileSync(new URL("carte/00-icone.js", import.meta.url), `/* Generato da icone.mjs: icone Phosphor (MIT), [normale, piena]. */\nconst ICONE = ${JSON.stringify(icone, null, 1)};\n`);
