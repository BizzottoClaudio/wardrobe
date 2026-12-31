/** Prova i comandi della pagina (controlla.mjs non lo fa) e fotografa le viste "tutte insieme".
 *  node prova.mjs → controllo/insieme-<A|B>-<vista>.png */
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const qui = fileURLToPath(new URL(".", import.meta.url));
const url = pathToFileURL(`${qui}varianti.html`).href;
mkdirSync(`${qui}controllo`, { recursive: true });
const browser = await chromium.launch();
const errori = [];
const verifica = (ok, cosa) => { console.log(`${ok ? "ok" : "NO"}  ${cosa}`); if (!ok) errori.push(cosa); };
const apri = async () => {
  const contesto = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const p = await contesto.newPage();
  p.on("pageerror", (e) => errori.push(`errore: ${e.message}`));
  await p.goto(url);
  await p.waitForFunction(() => window.varianti?.pronta());
  return p;
};

async function comandi() {
  const p = await apri(), targa = () => p.textContent("#targa"), scala = () => p.evaluate(() => document.querySelector("#strati").style.transform);
  verifica(await targa() === "Oggi", "si parte da Oggi");
  const vicino = await scala();
  await p.keyboard.press("z");
  verifica(await scala() !== vicino && await p.getAttribute("#intera", "aria-pressed") === "true", "Z mostra tutta la schermata");
  await p.keyboard.press("z");
  verifica(await scala() === vicino, "Z torna al focus");
  await p.keyboard.press("ArrowRight");
  verifica((await targa()).startsWith("A"), "→ senza aver visto le proposte le mostra e non sceglie");
  await p.keyboard.press("Space");
  verifica(await targa() === "Oggi", "Spazio torna a Oggi");
  await p.keyboard.press("3");
  verifica((await targa()).startsWith("B"), "3 mostra la B");
  await p.keyboard.press("n");
  await p.keyboard.type("nota di prova");
  await p.keyboard.press("Enter");
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => window.varianti.stato.qui === 1 && window.varianti.pronta());
  await p.keyboard.press("ArrowLeft");
  await p.waitForFunction(() => window.varianti.stato.qui === 2 && window.varianti.pronta());
  await p.keyboard.press("r");
  await p.waitForFunction(() => window.varianti.stato.qui === 3 && window.varianti.pronta());
  await p.keyboard.press("Backspace");
  verifica(await p.evaluate(() => window.varianti.stato.qui) === 2, "Backspace torna indietro");
  await p.reload();
  await p.waitForFunction(() => window.varianti?.pronta());
  await p.click("#apri-riepilogo");
  await p.click("#copia");
  const testo = await p.evaluate(() => navigator.clipboard.readText());
  verifica(/G1 .*B · .*Nota: nota di prova/.test(testo), "scelta e nota sono nelle risposte copiate, anche dopo aver ricaricato");
  verifica(/G2 .*Resta com'è/.test(testo) && /G3 .*da riproporre/.test(testo), "← e R sono nelle risposte copiate");
}

async function insieme(lettera) {
  const p = await apri();
  const viste = await p.evaluate((n) => {
    for (const c of CARTE) { const quale = Math.min(n, c.varianti.length); window.varianti.stato.esiti[c.id] = { esito: "variante", quale, nome: c.varianti[quale - 1].nome, nota: "" }; }
    return Object.entries(PAGINA.viste).filter(([, v]) => v.insieme).map(([copia, v]) => [copia, v.insieme]);
  }, lettera === "A" ? 1 : 2);
  for (const [copia, nome] of viste) {
    await p.evaluate(([n, c]) => window.varianti.mostraInsieme(n, c), [nome, copia]);
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${qui}controllo/insieme-${lettera}-${copia}.png` });
  }
  const interni = await p.evaluate(() => window.varianti.errori);
  verifica(!interni.length, `viste insieme ${lettera}: ${viste.length} senza errori ${interni.join("; ")}`);
}

await Promise.all([comandi(), insieme("A"), insieme("B")]);
await browser.close();
if (errori.length) { console.error(errori.join("\n")); process.exit(1); }
