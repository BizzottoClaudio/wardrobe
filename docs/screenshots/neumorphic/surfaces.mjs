// Surface list shared by capture.mjs and compare-default.mjs.
//
// Each surface is { name, area, server: "demo"|"empty", fakes?: [...], devices?: [...], run(page, ctx) }.
// `run` only opens things: it never confirms, saves or generates (non-GET /api/
// requests are refused by the page's route table anyway, see cdp.mjs).
// `area` follows the plan's steps (wardrobe, item, overview, outfits, cheat,
// picker, inspo, travel, settings, backup, import, mirror, color, declutter, onboarding,
// shell) so `--area` can pick what a step owns.

// ---------------------------------------------------------------------------
// Fake API answers (applied with page.setRoutes). Response-stage fakes patch the
// real JSON, so only the fields that matter are written here.
// ---------------------------------------------------------------------------
// Import jobs waiting for review (G3), built from the demo pieces' cutouts: no
// upload, no AI. Each entry is [piece number, name, part, color, state], where the
// state is "ready" (cutout to approve), "found" (crop to cut out), "working" or "failed".
const LIBRARY = (n) => `/api/import/library/import-00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}-standard-garment.png`;
function fakeImportJobs(photos) {
  const jobs = [];
  photos.forEach((pieces, photoIndex) => pieces.forEach(([n, name, part, color, state], index) => {
    const id = `00000000-0000-4000-9000-${String(photoIndex * 100 + index + 1).padStart(12, "0")}`;
    const at = `2027-01-02T10:0${photoIndex}:0${index}.000Z`;
    jobs.push({
      id, status: "active", metadata: { name, part, color, secondaryColor: null, tags: ["cotton"] }, whiteBalance: null,
      originalAssetUrl: LIBRARY(pieces[0][0]) + `?photo=${photoIndex + 1}`,
      stages: {
        crop: { status: state === "found" ? "review" : "approved", assetUrl: LIBRARY(n) },
        garment: state === "ready" ? { status: "review", assetUrl: LIBRARY(n) }
          : state === "failed" ? { status: "failed", error: "The image model returned no picture. Try again." }
          : { status: state === "working" ? "processing" : "pending" },
      },
      createdAt: at, updatedAt: at,
    });
  }));
  return [
    { match: /\/api\/import\/jobs(\?|$)/, method: "GET", handle: () => ({ status: 200, json: jobs }) },
    { match: /\/api\/import\/jobs\/[\w-]+$/, method: "GET", handle: ({ url }) => ({ status: 200, json: jobs.find((job) => url.endsWith(job.id)) }) },
  ];
}

export const FAKES = {
  // A configured provider with a reference photo: the import chip shows "Import".
  "import-ready": [{ match: /\/api\/import\/config(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, ready: true, hasApiKey: true, hasModelReference: true, hasFaceReference: true, provider: "openrouter", keyName: "OPENROUTER_API_KEY" }) },
    { match: /\/api\/setup\/providers(\?|$)/, stage: "Response", handle: ({ json }) => json && ({ ...json, provider: "openrouter", configured: { ...(json.configured || {}), openrouter: true } }) }],
  // An AI key but no reference photo: the setup wizard opens on the photos step.
  "has-key": [{ match: /\/api\/import\/config(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, ready: false, hasApiKey: true, hasModelReference: false, provider: "openrouter", keyName: "OPENROUTER_API_KEY" }) }],
  // G3: the pieces of one photo (two cutouts ready, one still being made), and a
  // queue of two photos with a crop to cut out and a failed cutout.
  "import-review": fakeImportJobs([[[2, "Cream knit sweater", "upperbody", "#e8dcc4", "ready"], [7, "Camel double-breasted coat", "wholebody_up", "#b8875a", "ready"], [8, "Straight dark denim jeans", "lowerbody", "#34405a", "working"]]]),
  "import-review-queue": fakeImportJobs([
    [[12, "Rust midi dress with a very long name that has to wrap", "dress", "#a2502e", "ready"], [13, "Brown leather loafers", "shoes", "#5a3a26", "found"], [15, "Black tote bag", "accessories_up", "#222222", "failed"]],
    [[11, "Olive pleated skirt", "skirt", "#6b7046", "ready"], [16, "Sage linen trousers", "lowerbody", "#9aab8c", "ready"]],
  ]),
  // A saved color profile: My colors opens on its result, with the season photo.
  "color-profile": [{ match: /\/api\/color-profile\/status(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, hasProfile: true, profile: { season: "autumn-warm", parentSeason: "autumn", gender: "woman", palette: [] } }) }],
  // Three suggestions built from the demo pieces (no AI call).
  suggestions: [{ match: /\/api\/suggestions\/generate(\?|$)/, method: "POST", handle: async ({ url }) => {
    const items = await (await fetch(new URL("/api/import/wardrobe", url))).json();
    const by = (part) => items.filter((item) => item.part === part && (!item.status || item.status === "active"));
    const [tops, bottoms, shoes, outer] = [by("upperbody"), by("lowerbody"), by("shoes"), by("wholebody_up")];
    const pick = (list, i) => list[i % Math.max(list.length, 1)];
    const make = (name, parts, i) => {
      const chosen = parts.map((list) => pick(list, i)).filter(Boolean);
      return {
        name, itemIds: chosen.map((item) => item.id), pieces: chosen.map((item) => ({ itemId: item.id, variantId: null })),
        reasoning: "Soft neutrals on top, a darker base, and shoes that repeat the warmest tone.",
        styleReasoning: "Relaxed tailoring, in line with your pinned looks.",
        colorReasoning: "Cream next to the face, contrast kept low.",
        weatherReasoning: "Layers for a cool morning.", occasionReasoning: "Easy for a weekday.",
      };
    };
    return { status: 200, json: {
      suggestions: [make("Cream and denim", [tops, bottoms, shoes], 0), make("Camel over black", [outer, bottoms, shoes], 1), make("Weekend white", [tops, bottoms, shoes], 2)],
      weather: { temperature: 11, condition: "Cloudy", location: "Demo City" },
      styleDna: "Quiet, warm neutrals with one dark anchor.", pinCount: 3, minPins: 3,
    } };
  } }],
  // Settings › Export and import: an uploaded backup waiting for confirmation (over a
  // populated archive, with AI settings and keys), an import left in recovery_required,
  // and the desktop app's managed mode. Status only: nothing is confirmed.
  "backup-preview": [{ match: /\/api\/local-backup\/status(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, import: {
    importId: "bench-import", stage: "ready", transfer: null, error: null, result: null,
    preview: {
      actionToken: "bench-token", decision: "different", blockers: [],
      backup: { content: "all", createdAt: "2026-12-20T18:42:00Z", appVersion: "0.5.0", source: "web", files: 412, bytes: 238_000_000, aiMode: "prod" },
      local: { populated: true, files: 82, bytes: 1_100_000 },
      settings: { groups: [{ id: "ai", available: true, blockedReason: null, config: { AI_PROVIDER: "openrouter", OPENROUTER_VISION_MODEL: "openai/gpt-5.4-mini" }, secretNames: ["OPENROUTER_API_KEY"] }] },
    },
  } }) }],
  "backup-recovery": [{ match: /\/api\/local-backup\/status(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, import: { importId: null, stage: "recovery_required", transfer: null, preview: null, result: null, error: { code: "recovery_required" } } }) }],
  "backup-managed": [{ match: /\/api\/local-backup\/status(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, managed: true }) }],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const ONBOARDING = (page) => page.addInitScript(() => sessionStorage.setItem("open-wardrobe-onboarding-resume-v1", "1"));

export async function open(page, ctx, view, { server = "demo" } = {}) {
  // Shortcuts and counts arrive with later requests: act on the settled page.
  // Under load a catalog read can fail once (busy archive): reload then.
  for (let attempt = 0; ; attempt++) {
    await page.goto(ctx.url(server));
    await page.settled();
    // The demo archive always unlocks Declutter, but at 6b38805 its shortcut
    // shows on about half the loads (App.jsx fetches /api/preferences/wear twice
    // at start and one answer can be dropped): reload until it is there, or two
    // loads of the same commit differ.
    const problem = await page.evaluate((demo) => {
      if (document.querySelector("[data-page-status=error]")) return "a page loading error";
      // Desktop: the sidebar's Tools (N1); phone: inside the "⋯" menu (N2), not checked here.
      const shortcuts = [...document.querySelectorAll("[data-tool]:not([data-tool=mirror])")];
      if (demo && shortcuts.length && !shortcuts.some((button) => button.getAttribute("aria-label") === "Declutter" || button.dataset.tool === "declutter")) return "a missing Declutter shortcut";
      return null;
    }, server === "demo");
    if (!problem) break;
    if (attempt === 9) throw new Error(`the page still shows ${problem}`);
    page.log.push(`reloaded after ${problem}`);
    await page.wait(500);
  }
  await page.wait(ctx.settle(600));
  if (view && view !== "Wardrobe") { await page.click(page.button(view)); await page.wait(ctx.settle(1200)); }
}

// The "⋯" of the phone's title row (N2): the tools and Settings. Desktop has no
// "⋯" (the sidebar holds them), so this does nothing there.
async function moreMenu(page, ctx) {
  if (!await page.exists(page.css(".mobile-more"))) return;
  await page.click(".mobile-more");
  await page.locate(page.css("[role=menu]"));
  await page.wait(ctx.settle(500));
}

/** A tool (How do I look?, My colours, Declutter): the sidebar's, or the "⋯" menu's on a phone. */
async function tool(page, ctx, id, text) {
  await moreMenu(page, ctx);
  await page.click(page.css(`[data-tool=${id}]`, text));
}

async function settings(page, ctx, tabName) {
  await open(page, ctx);
  await moreMenu(page, ctx);
  await page.click(page.button(/^(Open settings|Settings)$/));
  await page.wait(ctx.settle(1200));
  if (tabName) { await page.click(page.css(".settings-tab", tabName)); await page.wait(ctx.settle(1000)); }
}

// What Overview's sections became with N1. Cheat sheets: a page of the sidebar
// on desktop, the second tab of Outfits on a phone. Pieces: the second tab of
// Wardrobe. (Before N1: Overview, then a sub-entry or a tab.)
async function overviewTab(page, ctx, tabName, server = "demo") {
  await open(page, ctx, null, { server });
  // A sidebar entry (desktop) or, on a phone, a tab of Outfits.
  if (tabName !== "Pieces" && await page.exists(page.button(tabName))) await page.click(page.button(tabName));
  else {
    if (tabName !== "Pieces") { await page.click(page.button("Outfits")); await page.wait(ctx.settle(1200)); }
    await page.click(page.tab(tabName));
  }
  await page.wait(ctx.settle(1000));
}

async function openItem(page, ctx, name) {
  await open(page, ctx);
  await page.click(name ? page.css(".gallery-item", name) : ".gallery-item");
  await page.wait(ctx.settle(1800));
}

async function openOutfit(page, ctx, name) {
  await open(page, ctx, "Outfits");
  await page.click(page.css(".outfit-card", name));
  await page.wait(ctx.settle(1800));
}

async function openSuitcase(page, ctx, name) {
  await open(page, ctx, "Travel");
  // The card's title (named "Lisbon in spring, 9 to pack"), not its "Add pieces to …".
  await page.click(page.css("[data-slot=suitcase-list] [data-slot=suitcase-open]", name));
  await page.wait(ctx.settle(1000));
}

async function onboarding(page, ctx, steps = []) {
  await ONBOARDING(page);
  await open(page, ctx);
  await page.wait(ctx.settle(800));
  for (const step of steps) { await page.click(page.button(step, false)); await page.wait(ctx.settle(1000)); }
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------
const s = (name, area, run, extra = {}) => ({ name, area, server: "demo", run, ...extra });

export const SURFACES = [
  // Wardrobe
  s("wardrobe", "wardrobe", async (p, c) => { await open(p, c); await p.wait(c.settle(1500)); }),
  s("wardrobe-empty", "wardrobe", (p, c) => open(p, c, null, { server: "empty" }), { server: "empty" }),
  s("wardrobe-filter-tops", "wardrobe", async (p, c) => { await open(p, c); await p.click(p.button(/^Tops\s*\d*$/)); await p.wait(c.settle(1000)); }),
  // G1: the search row, a search that finds something and one that finds nothing.
  s("wardrobe-search", "wardrobe", async (p, c) => { await open(p, c); await p.focus("#wardrobe-search-input"); await p.type("black"); await p.wait(c.settle(1000)); }),
  s("wardrobe-search-empty", "wardrobe", async (p, c) => { await open(p, c); await p.focus("#wardrobe-search-input"); await p.type("zzz"); await p.wait(c.settle(1000)); }),
  s("wardrobe-scrolled", "wardrobe", async (p, c) => { await open(p, c); await p.evaluate(() => { (document.scrollingElement || document.body).scrollTo(0, 1400); }); await p.wait(c.settle(1200)); }),
  // Item sheet
  s("item-viewer", "item", (p, c) => openItem(p, c, "Cream knit sweater")),
  s("item-viewer-modeled", "item", (p, c) => openItem(p, c, "White poplin shirt")),
  s("item-viewer-variants", "item", (p, c) => openItem(p, c, "Black wool coat")),
  s("item-viewer-more-actions", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click(p.css("[role=dialog] button[aria-label='More actions']")); await p.wait(c.settle(800)); }),
  s("item-viewer-confirm-delete", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click(p.css("[role=dialog] button[aria-label='More actions']")); await p.wait(c.settle(800)); await p.click(p.css("button, [role=menuitem]", /^Delete/)); await p.wait(c.settle(1000)); }),
  // C1: the bottom bar. "Add to outfit" only opens the composer with the piece picked.
  // "Cream knit sweater" is in "Weekend layers", worn today in the demo: its bar reads "Worn today".
  s("item-viewer-add-to-outfit", "item", async (p, c) => { await openItem(p, c, "Black wool coat"); await p.click(p.button("Add to outfit")); await p.wait(c.settle(1500)); }),
  s("item-viewer-long-name", "item", async (p, c) => {
    await openItem(p, c, "Camel wool coat");
    await p.evaluate(() => { const title = document.querySelector("[role=dialog] .item-heading .viewer-title"); if (title) title.textContent = "Camel double-breasted trench coat with storm flap and tortoiseshell buttons"; });
    await p.wait(c.settle(400));
  }),
  s("item-viewer-add-variant", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click(p.button("Add a way to wear it")); await p.wait(c.settle(1200)); }),
  s("item-viewer-colors", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click("[aria-controls=item-colors-editor]"); await p.wait(c.settle(1000)); await p.scrollIntoView("#item-colors-editor"); await p.wait(c.settle(600)); }),
  // Hot cards
  // Desktop: the sidebar's Tools (N1); phone: the icons beside the gear.
  s("color-quiz", "color", async (p, c) => { await open(p, c); await tool(p, c, "colors"); await p.wait(c.settle(1800)); }),
  s("color-profile", "color", async (p, c) => { await open(p, c); await tool(p, c, "colors", /Autumn|My colours/); await p.locate(p.css(".modeled-hero-photo")); await p.wait(c.settle(1800)); }, { fakes: ["color-profile"] }),
  s("declutter", "declutter", async (p, c) => { await open(p, c); await tool(p, c, "declutter"); await p.wait(c.settle(1800)); }),
  // Global actions
  s("import-setup-required", "import", async (p, c) => { await open(p, c); await p.click(p.button("Open setup instructions")); await p.wait(c.settle(1500)); }),
  // Chip in the ready state ("Add clothes"); clicking it would only open the file picker.
  s("import-ready", "import", async (p, c) => { await open(p, c); await p.locate(p.button(/^(Add clothes|Import)/)); }, { fakes: ["import-ready"] }),
  // G3 · B: the pieces found in a photo, side by side; a queue of two photos; one piece's details.
  s("import-review", "import", async (p, c) => { await open(p, c); await p.click(p.button("Open import progress")); await p.locate(p.css(".import-review-card")); await p.wait(c.settle(1500)); }, { fakes: ["import-ready", "import-review"] }),
  s("import-review-queue", "import", async (p, c) => { await open(p, c); await p.click(p.button("Open import progress")); await p.locate(p.css(".import-review-card")); await p.wait(c.settle(1500)); }, { fakes: ["import-ready", "import-review-queue"] }),
  s("import-review-details", "import", async (p, c) => { await open(p, c); await p.click(p.button("Open import progress")); await p.click(p.css(".import-review-card__action", "Details")); await p.wait(c.settle(1500)); }, { fakes: ["import-ready", "import-review"] }),
  s("mirror", "mirror", async (p, c) => { await open(p, c); await tool(p, c, "mirror"); await p.wait(c.settle(1500)); }),
  // N2: the phone's "⋯" open, with the tools and Settings.
  s("phone-more-menu", "chrome", async (p, c) => { await open(p, c, "Outfits"); await moreMenu(p, c); }, { devices: ["phone"] }),
  // N2: a disabled + says why (inside an open suitcase nothing is created).
  s("phone-plus-disabled", "chrome", async (p, c) => { await openSuitcase(p, c, "Lisbon in spring"); await p.click(".bottom-nav__plus"); await p.wait(c.settle(600)); }, { devices: ["phone"] }),
  // Outfits (Overview › Outfits before N1)
  s("overview-outfits", "outfits", (p, c) => open(p, c, "Outfits")),
  s("overview-outfits-empty", "outfits", (p, c) => open(p, c, "Outfits", { server: "empty" }), { server: "empty" }),
  s("overview-outfits-hover", "outfits", async (p, c) => { await open(p, c, "Outfits"); await p.hover(p.css(".outfit-card", "Weekend layers")); await p.wait(c.settle(600)); }, { devices: ["desktop"] }),
  s("outfit-viewer", "outfits", (p, c) => openOutfit(p, c, "Weekend layers")),
  s("outfit-viewer-photo", "outfits", (p, c) => openOutfit(p, c, "Gallery opening")),
  s("outfit-viewer-processing", "outfits", (p, c) => openOutfit(p, c, "Rainy commute")),
  s("outfit-viewer-error", "outfits", (p, c) => openOutfit(p, c, "Dinner in black")),
  s("outfit-viewer-out-of-date", "outfits", (p, c) => openOutfit(p, c, "Office autumn")),
  // C2 · B: the same outfit on its Pieces view, and On model before any photo.
  s("outfit-viewer-photo-pieces", "outfits", async (p, c) => { await openOutfit(p, c, "Gallery opening"); await p.click(p.tab("Pieces")); await p.wait(c.settle(600)); }),
  s("outfit-viewer-on-model-empty", "outfits", async (p, c) => { await openOutfit(p, c, "All white summer"); await p.click(p.tab("On model")); await p.wait(c.settle(600)); }),
  s("outfit-viewer-on-model-quality", "outfits", async (p, c) => { await openOutfit(p, c, "All white summer"); await p.click(p.tab("On model")); await p.wait(c.settle(400)); await p.click(p.css("button[aria-haspopup=menu]", "Standard")); await p.wait(c.settle(600)); }),
  s("outfit-new", "picker", async (p, c) => { await open(p, c, "Outfits"); await p.click(p.button("New outfit")); await p.wait(c.settle(1800)); }),
  s("outfit-new-selected", "picker", async (p, c) => {
    await open(p, c, "Outfits"); await p.click(p.button("New outfit")); await p.wait(c.settle(1800));
    for (const name of ["Cream knit sweater", "Dark denim jeans", "Brown leather loafers"]) { await p.click(p.css(".piece-picker__item, .piece-picker button", name)); await p.wait(c.settle(300)); }
    await p.wait(c.settle(800));
  }),
  // O2 · B: a category picked in the filter column; on a narrow window and a phone the
  // column is a drawer, opened by the Filters toggle and left open for the shot.
  s("outfit-new-filtered", "picker", async (p, c) => {
    await open(p, c, "Outfits"); await p.click(p.button("New outfit")); await p.wait(c.settle(1800));
    for (const name of ["Cream knit sweater", "Dark denim jeans"]) { await p.click(p.css(".piece-picker__card-button", name)); await p.wait(c.settle(250)); }
    if (await p.exists(p.css(".piece-picker__rail-toggle"))) { await p.click(p.css(".piece-picker__rail-toggle")); await p.wait(c.settle(500)); }
    await p.click(p.css("[role=radio]", "Tops")); await p.wait(c.settle(300));
    await p.click(p.css(".piece-picker__rail-tags button", "#office")); await p.wait(c.settle(800));
  }),
  // Save with no name: the error sits under the name field, in the tray (nothing is sent).
  s("outfit-new-error", "picker", async (p, c) => {
    await open(p, c, "Outfits"); await p.click(p.button("New outfit")); await p.wait(c.settle(1800));
    await p.click(p.css(".piece-picker__card-button", "Black wool coat")); await p.wait(c.settle(250));
    await p.click(p.button("Save outfit")); await p.wait(c.settle(800));
  }),
  s("suggest-outfit", "outfits", async (p, c) => { await open(p, c, "Outfits"); await p.click(p.button("Suggest outfit")); await p.wait(c.settle(1800)); }),
  s("suggest-deck", "outfits", async (p, c) => {
    await open(p, c, "Outfits"); await p.click(p.button("Suggest outfit")); await p.wait(c.settle(1500));
    await p.click(p.button("Generate suggestions")); await p.wait(c.settle(2200));
  }, { fakes: ["suggestions"] }),
  // Cheat sheets (Overview › Cheat sheets before N1)
  s("overview-cheat-sheets", "cheat", (p, c) => overviewTab(p, c, "Cheat sheets")),
  s("overview-cheat-sheets-empty", "cheat", (p, c) => overviewTab(p, c, "Cheat sheets", "empty"), { server: "empty" }),
  s("cheat-sheet-new", "cheat", async (p, c) => {
    await overviewTab(p, c, "Cheat sheets"); await p.click(p.button("New cheat sheet")); await p.wait(c.settle(1500));
    for (const name of ["Cream knit sweater", "Dark denim jeans", "Brown leather loafers", "White poplin shirt"]) { await p.click(p.css(".piece-picker__item, .piece-picker button", name)); await p.wait(c.settle(250)); }
    await p.click(p.button(/^Next/)); await p.wait(c.settle(1200));
    // The preview renders once there is a title (component state only, nothing is saved).
    await p.focus("input[placeholder^='e.g.']"); await p.type("Capsule week"); await p.wait(c.settle(3000));
  }),
  // The saved sheet in the editor: Original / AI finish, Delete, Beautify again.
  s("cheat-sheet-edit", "cheat", async (p, c) => { await overviewTab(p, c, "Cheat sheets"); await p.jsClick(p.css("button[aria-label^='Edit cheat sheet']", "Capsule")); await p.wait(c.settle(2500)); }),
  // Beautify's arrow: quality and the custom prompt (nothing is generated).
  s("cheat-sheet-beautify-menu", "cheat", async (p, c) => {
    await overviewTab(p, c, "Cheat sheets"); await p.jsClick(p.css("button[aria-label^='Edit cheat sheet']", "Capsule")); await p.wait(c.settle(2500));
    await p.click(p.css("button[aria-haspopup=menu]", "Beautify options")); await p.wait(c.settle(600));
  }),
  s("cheat-sheet-view", "cheat", async (p, c) => { await overviewTab(p, c, "Cheat sheets"); await p.click(p.css(".cheat-sheet-card, .cheat-collection button, [class*=cheat] button", "Capsule")); await p.wait(c.settle(1500)); }),
  // Wardrobe › Pieces (Overview › Pieces before N1; surface names kept for the baselines)
  s("overview-pieces", "overview", (p, c) => overviewTab(p, c, "Pieces")),
  s("overview-pieces-empty", "overview", (p, c) => overviewTab(p, c, "Pieces", "empty"), { server: "empty" }),
  s("overview-pieces-selection", "overview", async (p, c) => {
    await overviewTab(p, c, "Pieces");
    for (const name of ["Camel wool coat", "Dark denim jeans"]) await p.jsClick(p.css(`input[aria-label='Select ${name}']`));
    await p.wait(c.settle(1000));
  }),
  s("overview-pieces-search", "overview", async (p, c) => { await overviewTab(p, c, "Pieces"); await p.focus("input[type=search], .overview-search input"); await p.type("zzz"); await p.wait(c.settle(1000)); }),
  // Inspo
  s("inspo", "inspo", (p, c) => open(p, c, "Inspo")),   // one page: Looks (full-bleed photos) on top, Wishlist below
  s("inspo-empty", "inspo", (p, c) => open(p, c, "Inspo", { server: "empty" }), { server: "empty" }),
  s("inspo-wishlist", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.scrollIntoView(".inspo-section--wishlist"); await p.wait(c.settle(1200)); }),   // each wish with the look it came from
  s("inspo-pin-viewer", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.click(p.css(".gallery-item:has(.gallery-item__art--photo)", "Black coat, white shirt")); await p.wait(c.settle(1600)); }),   // a look: photo whole, its three pieces beside it, rows below (I2)
  s("inspo-pin-viewer-empty", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.click(p.css(".gallery-item:has(.gallery-item__art--photo)", "Cream on cream")); await p.wait(c.settle(1600)); }),   // a look with nothing detected yet: Detect items
  s("inspo-wishlist-viewer", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.click(p.css(".inspo-wish__open", "Cream trench coat")); await p.wait(c.settle(1600)); }),
  // Travel
  s("travel", "travel", (p, c) => open(p, c, "Travel")),
  s("travel-empty", "travel", (p, c) => open(p, c, "Travel", { server: "empty" }), { server: "empty" }),
  s("travel-new", "travel", async (p, c) => { await open(p, c, "Travel"); await p.click(p.button("New suitcase")); await p.wait(c.settle(1000)); }),
  s("travel-suitcase", "travel", (p, c) => openSuitcase(p, c, "Lisbon in spring")),
  s("travel-suitcase-packed", "travel", async (p, c) => { await openSuitcase(p, c, "Lisbon in spring"); await p.click(p.button("Packed")); await p.wait(c.settle(800)); }),
  s("travel-suitcase-empty", "travel", (p, c) => openSuitcase(p, c, "Mountain weekend")),
  // T1: an empty suitcase's card opens the piece picker over the list.
  s("travel-add-pieces", "travel", async (p, c) => { await open(p, c, "Travel");
    // Centred first: scrolled only into view, the phone's floating bar would take the tap.
    await p.scrollIntoView("[data-slot=suitcase-list] [data-state=empty]");
    await p.click(p.button("Add pieces to Mountain weekend")); await p.wait(c.settle(1800)); }),
  s("travel-suitcase-actions", "travel", async (p, c) => { await openSuitcase(p, c, "Lisbon in spring"); await p.click(p.button("Suitcase actions")); await p.wait(c.settle(800)); }),
  s("travel-suitcase-confirm-delete", "travel", async (p, c) => {
    await openSuitcase(p, c, "Lisbon in spring"); await p.click(p.button("Suitcase actions")); await p.wait(c.settle(800));
    await p.click(p.button("Delete suitcase")); await p.wait(c.settle(1000));
  }),
  s("travel-suitcase-picker", "travel", async (p, c) => { await openSuitcase(p, c, "Lisbon in spring"); await p.click(p.button("Edit pieces")); await p.wait(c.settle(1800)); }),
  s("travel-suitcase-piece", "travel", async (p, c) => { await openSuitcase(p, c, "Lisbon in spring"); await p.click(p.button("Open Cream knit sweater")); await p.wait(c.settle(1800)); }),
  // Settings
  s("settings-ai", "settings", (p, c) => settings(p, c)),
  s("settings-appearance", "settings", (p, c) => settings(p, c, "Appearance")),
  s("settings-local-backup", "backup", (p, c) => settings(p, c, "Export and import")),
  s("settings-local-backup-notes", "backup", async (p, c) => {
    await settings(p, c, "Export and import");
    await p.click(p.css(".local-backup-tile", "Original photos"));
    for (const summary of ["What is left out", "Command line"]) await p.click(p.css(".local-backup-disclosure summary", summary));
    await p.wait(c.settle(600));
  }),
  s("settings-local-backup-preview", "backup", async (p, c) => { await settings(p, c, "Export and import"); await p.scrollIntoView(".local-backup-preview"); await p.wait(c.settle(400)); }, { fakes: ["backup-preview"] }),
  s("settings-local-backup-recovery", "backup", async (p, c) => { await settings(p, c, "Export and import"); await p.scrollIntoView(".local-backup-restore"); await p.wait(c.settle(400)); }, { fakes: ["backup-recovery"] }),
  s("settings-local-backup-managed", "backup", (p, c) => settings(p, c, "Export and import"), { fakes: ["backup-managed"] }),
  // Onboarding
  s("onboarding-welcome", "onboarding", (p, c) => onboarding(p, c)),
  s("onboarding-provider", "onboarding", (p, c) => onboarding(p, c, ["Get started"])),
  s("onboarding-keys", "onboarding", (p, c) => onboarding(p, c, ["Get started", "Continue"])),
  s("onboarding-photos", "onboarding", (p, c) => onboarding(p, c), { fakes: ["has-key"] }),
];
