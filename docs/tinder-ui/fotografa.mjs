/* Copia una schermata vera come HTML fermo in copie/nome.json, più copie/nome.png per il confronto.

   Esempio di cattura.mjs:
     import { apri, fotografa } from "./fotografa.mjs";
     const { browser, page } = await apri({ viewport: { width: 1440, height: 860 }, colorScheme: "dark" });
     await page.goto("http://localhost:5173/ordini");
     await page.getByText("Ordine 1042").waitFor();
     await fotografa(page, "ordini");
     await browser.close();
*/
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const playwright = async () => {
  for (const nome of ["@playwright/test", "playwright"]) try { const m = await import(nome); return m.default?.chromium ? m.default : m; } catch {}
  throw new Error("Manca Playwright: installalo nel progetto o in questa cartella (npm i playwright && npx playwright install chromium)");
};
export async function apri(opzioni = {}) {
  const browser = await (await playwright()).chromium.launch();
  const page = await (await browser.newContext(opzioni)).newPage();
  registra(page);
  return { browser, page };
}
const ricevute = new WeakMap();
/** Ricorda i file caricati (caratteri, immagini). Con una pagina non creata da `apri`, va chiamata prima di `goto`. */
export function registra(page) {
  const mappa = new Map();
  ricevute.set(page, mappa);
  page.on("response", (r) => { if (["font", "image", "stylesheet"].includes(r.request().resourceType())) mappa.set(r.url(), r); });
}

export async function fotografa(page, nome) {
  if (!ricevute.has(page)) throw new Error("Chiama registra(page) prima di page.goto");
  const cartella = fileURLToPath(new URL("copie/", import.meta.url));
  mkdirSync(cartella, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${cartella}${nome}.png`, animations: "disabled" });
  const dati = await page.evaluate(() => {
    const risorse = [], fogliChiusi = [];
    const segna = (u, base) => {
      if (!u || /^(data:|#)/.test(u)) return u;
      const intera = new URL(u, base).href;
      if (!risorse.includes(intera)) risorse.push(intera);
      return `@@${risorse.indexOf(intera)}@@`;
    };
    const conUrl = (testo, base) => testo.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (_, q, u) => `url("${segna(u, base)}")`);
    const leggi = (foglio, base) => {
      if (foglio.disabled) return "";
      const qui = foglio.href ?? base;
      let regole;
      try { regole = [...foglio.cssRules]; } catch { fogliChiusi.push(qui); return ""; }
      const css = regole.map((r) => (r instanceof CSSImportRule ? (r.styleSheet ? leggi(r.styleSheet, qui) : "") : conUrl(r.cssText, qui))).join("\n");
      return foglio.media.mediaText ? `@media ${foglio.media.mediaText}{${css}}` : css;
    };
    const css = [...document.styleSheets, ...document.adoptedStyleSheets].map((f) => leggi(f, document.baseURI)).join("\n");

    // Ciò che l'utente vede ma l'HTML non dice: valori dei campi, scelte, disegni.
    const veri = [...document.body.querySelectorAll("*")], corpo = document.body.cloneNode(true), copie = [...corpo.querySelectorAll("*")];
    veri.forEach((v, i) => {
      const c = copie[i];
      if (v instanceof HTMLInputElement) {
        if (["checkbox", "radio"].includes(v.type)) c.toggleAttribute("checked", v.checked);
        else if (v.type !== "file" && v.type !== "password") c.setAttribute("value", v.value);
      } else if (v instanceof HTMLTextAreaElement) c.textContent = v.value;
      else if (v instanceof HTMLOptionElement) c.toggleAttribute("selected", v.selected);
      else if (v instanceof HTMLImageElement) {
        c.src = segna(v.currentSrc || v.src, document.baseURI);
        c.removeAttribute("srcset"); c.removeAttribute("loading");
        if (v.parentElement?.tagName === "PICTURE") for (const s of c.parentElement?.querySelectorAll("source") ?? []) s.remove();
      } else if (v instanceof HTMLCanvasElement) {
        const img = document.createElement("img");
        for (const a of v.attributes) img.setAttribute(a.name, a.value);
        const { width, height } = getComputedStyle(v);
        img.style.width = width; img.style.height = height;
        try { img.src = v.toDataURL(); } catch {}
        c.replaceWith(img);
      }
      if (v.getAttribute("style")?.includes("url(")) c.setAttribute("style", conUrl(v.getAttribute("style"), document.baseURI));
    });
    for (const s of corpo.querySelectorAll("script, noscript, link, style, iframe")) s.remove();
    const attributi = (n) => Object.fromEntries([...n.attributes].filter((a) => !a.name.startsWith("on")).map((a) => [a.name, a.value]));
    return { css, corpo: corpo.innerHTML, html: attributi(document.documentElement), body: attributi(document.body), w: innerWidth, h: innerHeight, risorse, fogliChiusi };
  });

  const { risorse, fogliChiusi, ...copia } = dati;
  const mappa = ricevute.get(page);
  // I fogli di altri siti non si leggono dalla pagina: si usa il testo ricevuto.
  for (const u of fogliChiusi) {
    const testo = await mappa.get(u)?.text().catch(() => null);
    if (testo == null) { console.warn(`${nome}: foglio di stile non copiato: ${u}`); continue; }
    copia.css = testo.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (_, q, v) => {
      if (/^(data:|#)/.test(v)) return `url("${v}")`;
      const intera = new URL(v, u).href;
      if (!risorse.includes(intera)) risorse.push(intera);
      return `url("@@${risorse.indexOf(intera)}@@")`;
    }) + "\n" + copia.css;
  }
  const dentro = await Promise.all(risorse.map(async (u) => {
    const r = mappa.get(u);
    const corpo = await r?.body().catch(() => null);
    return corpo?.length ? `data:${(r.headers()["content-type"] ?? "application/octet-stream").split(";")[0]};base64,${corpo.toString("base64")}` : null;
  }));
  // Dei caratteri si tengono solo i file che la pagina ha davvero usato.
  copia.css = copia.css.replace(/@font-face\s*\{[^}]*\}/g, (blocco) => {
    const usati = [...blocco.matchAll(/url\("@@(\d+)@@"\)(\s*format\([^)]*\))?/g)].filter((m) => dentro[m[1]]);
    if (!usati.length) return blocco.includes("@@") ? "" : blocco;
    return blocco.replace(/src:[^;}]*/, `src: ${usati.map((m) => m[0]).join(", ")}`);
  });
  const mancanti = new Set();
  const riempi = (t) => t.replace(/@@(\d+)@@/g, (_, i) => dentro[i] ?? (mancanti.add(risorse[i]), "data:,"));
  copia.css = riempi(copia.css); copia.corpo = riempi(copia.corpo);
  writeFileSync(`${cartella}${nome}.json`, JSON.stringify(copia));
  // Spesso sono immagini di stati non visibili: conta solo se nella copia manca qualcosa.
  if (mancanti.size) console.warn(`${nome}: ${mancanti.size} file mai caricati dalla pagina, lasciati vuoti:\n  ${[...mancanti].slice(0, 5).join("\n  ")}`);
  console.log(`copie/${nome}.json: ${Math.round(JSON.stringify(copia).length / 1024)} KB`);
}
