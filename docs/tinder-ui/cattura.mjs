/* Copia le schermate vere (vedi LEGGIMI.md per avviare il server con i dati finti).
   Uso: node <skill>/tinder.mjs cattura docs/tinder-ui [nome…]   URL=http://127.0.0.1:5560/ */

const URL_APP = process.env.URL ?? "http://127.0.0.1:5560/";
const solo = process.argv.slice(4);
const aspetta = (p, ms) => p.waitForTimeout(ms);

/** Tre capi trovati in una foto: due da rivedere, uno in corso. */
async function finti(u) {
  const capi = await (await fetch(new URL("/api/import/wardrobe", u))).json();
  const immagine = (nome) => capi.find((c) => c.name === nome).image;
  const lavoro = (id, nome, da, stato) => ({
    id, status: "review", metadata: { name: nome, part: "upperbody", color: "#7d6a8a", secondaryColor: null, tags: ["cotton", "weekend"] }, originalFilename: "sunday-lunch.jpg",
    stages: { crop: { status: "approved", assetUrl: immagine(da) }, garment: { status: stato, assetUrl: stato === "review" ? immagine(da) : null } },
  });
  return [lavoro("a1", "Plum merino crewneck", "Plum striped boatneck jumper", "review"), lavoro("a2", "Camel double-breasted coat", "Camel wool coat", "review"), lavoro("a3", "Straight jeans", "Dark denim jeans", "processing")];
}
/** Risposte finte: AI configurata e tre proposte di outfit, senza chiamare nessuno. */
async function finte(p, lavori) {
  await p.route(/\/api\//, async (r) => {
    const req = r.request(), u = req.url();
    if (/\/api\/suggestions\/generate/.test(u)) {
      const capi = (await (await fetch(new URL("/api/import/wardrobe", u))).json()).filter((c) => !c.status || c.status === "active");
      const di = (parte) => capi.filter((c) => c.part === parte);
      const fai = (name, scelti) => ({
        name, itemIds: scelti.map((c) => c.id), pieces: scelti.map((c) => ({ itemId: c.id, variantId: null })),
        reasoning: "Soft neutrals on top, a darker base, and shoes that repeat the warmest tone.",
        styleReasoning: "Relaxed tailoring, in line with your pinned looks.", colorReasoning: "Cream next to the face, contrast kept low.",
        weatherReasoning: "Layers for a cool morning.", occasionReasoning: "Easy for a weekday.",
      });
      return r.fulfill({ json: {
        suggestions: [fai("Cream and denim", [di("upperbody")[1], di("lowerbody")[0], di("shoes")[0]]), fai("Camel over black", [di("wholebody_up")[1], di("lowerbody")[1], di("shoes")[0]]), fai("Weekend white", [di("upperbody")[0], di("lowerbody")[2], di("shoes")[1]])],
        weather: { temperature: 11, condition: "Cloudy", location: "Demo City" }, styleDna: "Quiet, warm neutrals with one dark anchor.", pinCount: 4, minPins: 3,
      } });
    }
    if (req.method() !== "GET" && !/browser-state/.test(u)) return r.fulfill({ status: 409, json: { error: "ferma" } });
    if (lavori && /\/api\/import\/jobs(\?|$)/.test(u)) return r.fulfill({ json: await finti(u) });
    if (/\/api\/import\/config/.test(u)) { const j = await (await r.fetch()).json(); return r.fulfill({ json: { ...j, ready: true, hasApiKey: true, hasModelReference: true, hasFaceReference: true, provider: "openrouter", keyName: "OPENROUTER_API_KEY" } }); }
    if (/\/api\/setup\/providers/.test(u)) { const j = await (await r.fetch()).json(); return r.fulfill({ json: { ...j, provider: "openrouter", configured: { ...j.configured, openrouter: true } } }); }
    return r.continue();
  });
}
const vai = async (p, vista) => {
  await p.goto(URL_APP); await p.waitForLoadState("networkidle"); await aspetta(p, 1200);
  if (vista) { await p.getByRole("button", { name: vista, exact: true }).filter({ visible: true }).first().click(); await aspetta(p, 1200); }
};
const clic = async (p, dove, dopo = 1200) => { await (typeof dove === "string" ? p.locator(dove) : dove).filter({ visible: true }).first().click(); await aspetta(p, dopo); };
const scheda = async (p, nome) => { await vai(p, "Overview"); await clic(p, p.locator("[data-slot=sidebar-menu-sub-button], [role=tab]").filter({ hasText: nome })); };
const capo = (nome) => async (p) => { await vai(p); await clic(p, p.locator(".gallery-item").filter({ hasText: nome }), 1800); };
const outfit = (nome) => async (p) => { await vai(p, "Overview"); await clic(p, p.locator(".outfit-card").filter({ hasText: nome }), 1800); };
const valigia = async (p) => { await vai(p, "Travel"); await clic(p, p.locator("[data-slot=suitcase-list] button").filter({ hasText: "Lisbon" })); };
const scegli = async (p) => { for (const n of ["Cream knit sweater", "Dark denim jeans", "Brown leather loafers"]) await clic(p, p.locator(".piece-picker__item, .piece-picker button").filter({ hasText: n }), 300); await aspetta(p, 800); };

const S = {
  guardaroba: (p) => vai(p),
  importa: async (p) => { await vai(p); await clic(p, p.getByRole("button", { name: "Open import progress" }), 1500); },
  capo: capo("Cream knit sweater"),
  "capo-foto": capo("White poplin shirt"),
  "capo-modi": capo("Black wool coat"),
  "capo-altro": async (p) => { await capo("Cream knit sweater")(p); await clic(p, "[role=dialog] button[aria-label='More actions']", 800); },
  "capo-nuovo-modo": async (p) => { await capo("Cream knit sweater")(p); await clic(p, p.getByRole("button", { name: "Add a way to wear it" })); },
  outfit: (p) => vai(p, "Overview"),
  "outfit-aperto": outfit("All white summer"),
  "outfit-foto": outfit("Gallery opening"),
  "outfit-errore": outfit("Dinner in black"),
  "outfit-nuovo": async (p) => { await vai(p, "Overview"); await clic(p, p.getByRole("button", { name: "New outfit" }), 1800); await scegli(p); },
  "proposte": async (p) => { await vai(p, "Overview"); await clic(p, p.getByRole("button", { name: "Suggest outfit" }), 1500); },
  "proposte-mazzo": async (p) => { await S.proposte(p); await clic(p, p.getByRole("button", { name: "Generate suggestions" }), 2500); },
  capi: (p) => scheda(p, "Pieces"),
  "capi-scelti": async (p) => { await scheda(p, "Pieces"); for (const n of ["Camel wool coat", "Dark denim jeans"]) await p.evaluate((x) => document.querySelector(`input[aria-label='Select ${x}']`).click(), n); await aspetta(p, 1000); },
  fogli: (p) => scheda(p, "Cheat sheets"),
  "foglio-aperto": async (p) => { await scheda(p, "Cheat sheets"); await clic(p, p.locator(".cheat-sheet-card, .cheat-collection button, [class*=cheat] button").filter({ hasText: "Capsule" }), 1500); },
  "foglio-nuovo": async (p) => { await scheda(p, "Cheat sheets"); await clic(p, p.getByRole("button", { name: "New cheat sheet" }), 1500); await scegli(p); await clic(p, p.getByRole("button", { name: /^Next/ })); await p.locator("input[placeholder^='e.g.']").fill("Capsule week"); await aspetta(p, 3000); },
  inspo: (p) => vai(p, "Inspo"),
  "inspo-fonti": async (p) => { await vai(p, "Inspo"); await clic(p, p.getByRole("button", { name: /^Sources/ })); },
  "inspo-pin": async (p) => { await S["inspo-fonti"](p); await clic(p, p.locator(".gallery-item").filter({ hasText: "Black coat" }), 1600); },
  "inspo-desiderio": async (p) => { await vai(p, "Inspo"); await clic(p, p.locator(".gallery-item").filter({ hasText: "Cream trench coat" }), 1600); },
  viaggi: (p) => vai(p, "Travel"),
  valigia,
  specchio: async (p) => { await vai(p); await clic(p, p.getByRole("button", { name: "How do I look?" }), 1500); },
  declutter: async (p) => { await vai(p); await p.evaluate(() => document.querySelector('.top-actions [aria-label="Declutter"]').click()); await aspetta(p, 1800); },
  colori: async (p) => { await vai(p); await clic(p, ".top-actions .top-action--secondary:not(.ai-action)", 1800); },
  impostazioni: async (p) => { await vai(p); await clic(p, p.getByRole("button", { name: /^(Open settings|Settings)$/ })); },
  esporta: async (p) => { await S.impostazioni(p); await clic(p, p.locator(".settings-tab").filter({ hasText: "Esporta e importa" })); },
};
const formati = {
  "": { viewport: { width: 1280, height: 800 } },
  "tel-": { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};
const USATE = "guardaroba importa capo capo-altro outfit-aperto outfit outfit-nuovo capi-scelti foglio-nuovo inspo-fonti inspo-pin viaggi declutter esporta tel-capo tel-outfit tel-proposte-mazzo tel-valigia tel-guardaroba".split(" ");
const coda = (solo.length ? solo : USATE).map((n) => (n.startsWith("tel-") ? [n, S[n.slice(4)], formati["tel-"]] : [n, S[n], formati[""]]));
export default async ({ apri, fotografa }) => {
  await Promise.all(Array.from({ length: 4 }, () => lavora(apri, fotografa)));
};
async function lavora(apri, fotografa) {
  for (let v; (v = coda.shift());) {
    const [nome, fai, opzioni] = v;
    const { browser, page } = await apri({ locale: "en-US", ...opzioni });
    page.setDefaultTimeout(15000);
    try {
      await finte(page, nome.endsWith("importa")); await fai(page);
      // Anche le immagini più in basso: nella pagina delle varianti si scorre.
      await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.src && i.decode().catch(() => {}); })));
      await fotografa(page, nome);
    } catch (e) { console.error(`NON RIUSCITA ${nome}: ${e.message.split("\n")[0]}`); process.exitCode = 1; }
    await browser.close();
  }
}
