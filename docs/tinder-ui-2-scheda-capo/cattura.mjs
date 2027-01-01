/* Copia Wardrobe con le scelte N1-A e G1-A del primo giro già applicate: la carta si giudica sopra la griglia che l'app avrà.
   Il server con i dati finti si avvia come in ../tinder-ui/LEGGIMI.md. */
import { readFileSync } from "node:fs";

const URL_APP = process.env.URL ?? "http://127.0.0.1:5560/";
const primo = (f) => readFileSync(new URL(`../tinder-ui/carte/${f}`, import.meta.url), "utf8");
const FILE = ["00-icone", "0-pagina", "1-guardaroba", "2-capo", "3-outfit", "4-capi-fogli", "5-inspo", "6-viaggi", "7-app", "9-tutte"];

export default async ({ apri, fotografa }) => {
  const { browser, page } = await apri({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
  // AI configurata per finta, così in alto c'è "Add clothes".
  await page.route(/\/api\/import\/config/, async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), ready: true, hasApiKey: true, hasModelReference: true, hasFaceReference: true, provider: "openrouter", keyName: "OPENROUTER_API_KEY" } }));
  await page.route(/\/api\/setup\/providers/, async (r) => { const j = await (await r.fetch()).json(); return r.fulfill({ json: { ...j, provider: "openrouter", configured: { ...j.configured, openrouter: true } } }); });
  await page.goto(URL_APP);
  await page.waitForLoadState("networkidle");
  await page.locator(".gallery-item").first().waitFor();
  await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.src && i.decode().catch(() => {}); })));
  await page.evaluate((codice) => {
    const { css, scelte } = new Function(`${codice}\nconst scelte = ["N1", "G1"].map((id) => CARTE.find((c) => c.id === id).varianti[0]);\nreturn { scelte, css: AIUTI_CSS + scelte.map((v) => v.css ?? "").join("\\n") };`)();
    const s = document.createElement("style"); s.textContent = css; document.head.append(s);
    for (const v of scelte) v.fai?.(document);
  }, FILE.map((f) => primo(`${f}.js`)).join("\n"));
  // Colore e materiale di ogni capo, per la proposta B. Nei dati finti il tag a volte contraddice il nome: vince il nome.
  await page.evaluate(async () => {
    for (const p of await (await fetch("/api/import/wardrobe")).json()) {
      const n = document.querySelector(`[data-testid="wardrobe-item-${p.id}"]`);
      if (n) Object.assign(n.dataset, { colore: p.color, tag: /cotton|linen|merino|wool|silk|denim|leather|suede|canvas|corduroy|satin|knit/i.exec(p.name)?.[0].toLowerCase() ?? p.tags?.[0] ?? "" });
    }
  });
  await page.waitForTimeout(1500);
  await fotografa(page, "guardaroba");
  await browser.close();
};
