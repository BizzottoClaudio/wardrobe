// Uso: node controlla.mjs [id…] → prova le carte in una pagina isolata e scrive controllo/<id>.png con Oggi, A, B una sotto l'altra.
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { playwright } from "./fotografa.mjs";

const cartella = fileURLToPath(new URL("controllo/", import.meta.url));
mkdirSync(cartella, { recursive: true });
const solo = process.argv.slice(2), problemi = [], avvisi = [];
const browser = await (await playwright()).chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => problemi.push(`errore nella pagina: ${e.message}`));
const casa = "http://varianti.test/";
await page.route("**/*", (r) => {
  const u = r.request().url();
  if (u === casa) return r.fulfill({ contentType: "text/html", body: `<style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" src="${casa}varianti.html"></iframe>` });
  if (u === `${casa}varianti.html`) return r.fulfill({ contentType: "text/html; charset=utf-8", body: readFileSync(new URL("varianti.html", import.meta.url), "utf8") });
  problemi.push(`richiesta di rete: ${u.slice(0, 120)}`);
  return r.abort();
});
await page.goto(casa);
const f = page.frames().find((x) => x.url().endsWith("varianti.html"));
await f.waitForFunction(() => window.varianti);
const carte = await f.evaluate(() => CARTE.map((c) => ({ id: c.id, titolo: c.titolo, n: c.varianti.length })));
const foglio = await browser.newPage({ viewport: { width: 1100, height: 400 } });
for (const [i, c] of carte.entries()) {
  if (solo.length && !solo.includes(c.id)) continue;
  await f.evaluate((n) => window.varianti.vai(n), i);
  const foto = [];
  let oggi;
  for (let s = 0; s <= c.n; s++) {
    await f.evaluate((n) => { window.varianti.guarda(n); document.getElementById("faro").style.visibility = "hidden"; }, s);
    const nuda = await f.locator("#finestra").screenshot();
    if (!s) oggi = nuda;
    else if (nuda.equals(oggi)) problemi.push(`${c.id}-${"ABC"[s - 1]}: identica a oggi`);
    await f.evaluate(() => { document.getElementById("faro").style.visibility = ""; });
    foto.push((await f.locator("#palco").screenshot()).toString("base64"));
  }
  await foglio.setContent(`<body style="margin:0;display:grid;gap:6px;background:#888">${foto.map((x) => `<img style="width:100%" src="data:image/png;base64,${x}">`).join("")}</body>`);
  await foglio.screenshot({ path: `${cartella}${c.id}.png`, fullPage: true });
}
problemi.push(...await f.evaluate(() => window.varianti.errori.splice(0)));
if (!solo.length) {
  // Le scelte si applicano anche tutte insieme: qui un `fai` può non trovare più i suoi nodi.
  for (const quale of [1, 2, 3]) await f.evaluate(async (q) => {
    for (const c of CARTE) if (c.varianti[q - 1]) window.varianti.stato.esiti[c.id] = { esito: "variante", quale: q, nome: c.varianti[q - 1].nome };
    for (const v of Object.keys(PAGINA.viste)) if (PAGINA.viste[v].insieme) await window.varianti.mostraInsieme(v, v);
  }, quale);
  avvisi.push(...new Set(await f.evaluate(() => window.varianti.errori.splice(0))));
}
await browser.close();
for (const a of avvisi) console.warn(`Da guardare, tutte insieme: ${a}`);
for (const p of new Set(problemi)) console.error(`PROBLEMA ${p}`);
console.log(problemi.length ? "Non va ancora bene." : `Tutto a posto. Ora guarda le immagini in ${cartella}`);
process.exitCode = problemi.length ? 1 : 0;
