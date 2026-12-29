// Surface list shared by capture.mjs and compare-default.mjs.
//
// Each surface is { name, area, server: "demo"|"empty", fakes?: [...], devices?: [...], run(page, ctx) }.
// `run` only opens things: it never confirms, saves or generates (non-GET /api/
// requests are refused by the page's route table anyway, see cdp.mjs).
// `area` follows the plan's steps (wardrobe, item, overview, outfits, cheat,
// picker, inspo, settings, backup, import, mirror, color, declutter, onboarding,
// shell) so `--area` can pick what a step owns.

// ---------------------------------------------------------------------------
// Fake API answers (applied with page.setRoutes). Response-stage fakes patch the
// real JSON, so only the fields that matter are written here.
// ---------------------------------------------------------------------------
export const FAKES = {
  // A configured provider with a reference photo: the import chip shows "Import".
  "import-ready": [{ match: /\/api\/import\/config(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, ready: true, hasApiKey: true, hasModelReference: true, hasFaceReference: true, provider: "openrouter", keyName: "OPENROUTER_API_KEY" }) },
    { match: /\/api\/setup\/providers(\?|$)/, stage: "Response", handle: ({ json }) => json && ({ ...json, provider: "openrouter", configured: { ...(json.configured || {}), openrouter: true } }) }],
  // An AI key but no reference photo: the setup wizard opens on the photos step.
  "has-key": [{ match: /\/api\/import\/config(\?|$)/, stage: "Response", handle: ({ json }) => ({ ...json, ready: false, hasApiKey: true, hasModelReference: false, provider: "openrouter", keyName: "OPENROUTER_API_KEY" }) }],
  // Google Drive connected, synchronised a minute ago.
  "drive-connected": [
    { match: /\/api\/google-drive\/status(\?|$)/, stage: "Response", handle: ({ json }) => ({
      ...json, configured: true, state: "connected", connected: true, reconnectRequired: false,
      account: { name: "Demo Person", email: "demo@example.com" }, folder: { id: "demo-folder", name: "Wardrobe backup", readable: true, writable: true },
      backupEnabled: true, syncState: "idle", pendingChanges: false, syncPaused: false, syncError: null,
      lastCompletedBackup: { completedAt: new Date(Date.now() - 60_000).toISOString(), fileCount: 42, totalBytes: 18_400_000 },
    }) },
  ],
  // Cloudflare R2 saved and verified.
  "r2-configured": [
    { match: /\/api\/cloudflare-r2\/config(\?|$)/, method: "GET", stage: "Response", handle: ({ json }) => ({
      ...json, state: "configured", missing: [], invalid: [],
      values: { accountId: "0123456789abcdef0123456789abcdef", jurisdiction: "default", bucket: "wardrobe-demo", prefix: "bench" },
      endpoint: "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com",
      credentials: { accessKeyId: { present: true, hint: "1a2b" }, secretAccessKey: { present: true, hint: "9z8y" } },
    }) },
    { match: /\/api\/cloudflare-r2\/status(\?|$)/, stage: "Response", handle: ({ json }) => ({
      ...json, configured: true, state: "configured", missing: [], invalid: [],
      target: { bucket: "wardrobe-demo", prefix: "bench", jurisdiction: "default", endpointHost: "0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com" },
      verification: { ok: true, current: true, checkedAt: new Date(Date.now() - 120_000).toISOString(), capabilities: { list: true, write: true, delete: true }, error: null },
    }) },
  ],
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
      const shortcuts = [...document.querySelectorAll(".top-actions .top-action--secondary:not(.ai-action)")];
      if (demo && shortcuts.length && !shortcuts.some((button) => button.getAttribute("aria-label") === "Declutter")) return "a missing Declutter shortcut";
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

async function settings(page, ctx, tabName) {
  await open(page, ctx);
  await page.click(page.button(/^(Open settings|Settings)$/));
  await page.wait(ctx.settle(1200));
  if (tabName) { await page.click(page.css(".settings-tab", tabName)); await page.wait(ctx.settle(1000)); }
}

// Settings › Cloud backup, then the provider card ("Google Drive" / "Cloudflare R2").
async function cloud(page, ctx, provider) {
  await settings(page, ctx, "Cloud backup");
  await page.click(page.css("button, [role=tab], [role=radio]", new RegExp(`^${provider}`)));
  await page.wait(ctx.settle(1000));
}

async function overviewTab(page, ctx, tabName, server = "demo") {
  await open(page, ctx, "Overview", { server });
  // Desktop: a sub-entry of the sidebar. Phone (and older commits): a tab in the page.
  await page.click(page.css("[data-slot=sidebar-menu-sub-button], [role=tab]", tabName));
  await page.wait(ctx.settle(1000));
}

async function openItem(page, ctx, name) {
  await open(page, ctx);
  await page.click(name ? page.css(".gallery-item", name) : ".gallery-item");
  await page.wait(ctx.settle(1800));
}

async function openOutfit(page, ctx, name) {
  await open(page, ctx, "Overview");
  await page.click(page.css(".outfit-card", name));
  await page.wait(ctx.settle(1800));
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
  s("wardrobe-filter-tops", "wardrobe", async (p, c) => { await open(p, c); await p.click(p.button("Tops")); await p.wait(c.settle(1000)); }),
  s("wardrobe-scrolled", "wardrobe", async (p, c) => { await open(p, c); await p.evaluate(() => { (document.scrollingElement || document.body).scrollTo(0, 1400); }); await p.wait(c.settle(1200)); }),
  // Item sheet
  s("item-viewer", "item", (p, c) => openItem(p, c, "Cream knit sweater")),
  s("item-viewer-modeled", "item", (p, c) => openItem(p, c, "White poplin shirt")),
  s("item-viewer-variants", "item", (p, c) => openItem(p, c, "Black wool coat")),
  s("item-viewer-more-actions", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click(p.css("[role=dialog] button[aria-label='More actions']")); await p.wait(c.settle(800)); }),
  s("item-viewer-confirm-delete", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click(p.css("[role=dialog] button[aria-label='More actions']")); await p.wait(c.settle(800)); await p.click(p.css("button, [role=menuitem]", /^Delete/)); await p.wait(c.settle(1000)); }),
  s("item-viewer-add-variant", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click(p.button("Add a way to wear it")); await p.wait(c.settle(1200)); }),
  s("item-viewer-colors", "item", async (p, c) => { await openItem(p, c, "Cream knit sweater"); await p.click("[aria-controls=item-colors-editor]"); await p.wait(c.settle(1000)); await p.scrollIntoView("#item-colors-editor"); await p.wait(c.settle(600)); }),
  // Hot cards
  s("color-quiz", "color", async (p, c) => { await open(p, c); await p.click(".top-actions .top-action--secondary:not(.ai-action)"); await p.wait(c.settle(1800)); }),
  s("declutter", "declutter", async (p, c) => { await open(p, c); await p.jsClick('.top-actions [aria-label="Declutter"]'); await p.wait(c.settle(1800)); }),
  // Global actions
  s("import-setup-required", "import", async (p, c) => { await open(p, c); await p.click(p.button("Open setup instructions")); await p.wait(c.settle(1500)); }),
  // Chip in the ready state ("Add clothes"); clicking it would only open the file picker.
  s("import-ready", "import", async (p, c) => { await open(p, c); await p.locate(p.button(/^(Add clothes|Import)/)); }, { fakes: ["import-ready"] }),
  s("mirror", "mirror", async (p, c) => { await open(p, c); await p.click(p.button("How do I look?")); await p.wait(c.settle(1500)); }),
  // Overview › Outfits
  s("overview-outfits", "outfits", (p, c) => open(p, c, "Overview")),
  s("overview-outfits-empty", "outfits", (p, c) => open(p, c, "Overview", { server: "empty" }), { server: "empty" }),
  s("overview-outfits-hover", "outfits", async (p, c) => { await open(p, c, "Overview"); await p.hover(p.css(".outfit-card", "Weekend layers")); await p.wait(c.settle(600)); }, { devices: ["desktop"] }),
  s("outfit-viewer", "outfits", (p, c) => openOutfit(p, c, "Weekend layers")),
  s("outfit-viewer-photo", "outfits", (p, c) => openOutfit(p, c, "Gallery opening")),
  s("outfit-viewer-processing", "outfits", (p, c) => openOutfit(p, c, "Rainy commute")),
  s("outfit-viewer-error", "outfits", (p, c) => openOutfit(p, c, "Dinner in black")),
  s("outfit-viewer-out-of-date", "outfits", (p, c) => openOutfit(p, c, "Office autumn")),
  s("outfit-new", "picker", async (p, c) => { await open(p, c, "Overview"); await p.click(p.button("New outfit")); await p.wait(c.settle(1800)); }),
  s("outfit-new-selected", "picker", async (p, c) => {
    await open(p, c, "Overview"); await p.click(p.button("New outfit")); await p.wait(c.settle(1800));
    for (const name of ["Cream knit sweater", "Dark denim jeans", "Brown leather loafers"]) { await p.click(p.css(".piece-picker__item, .piece-picker button", name)); await p.wait(c.settle(300)); }
    await p.wait(c.settle(800));
  }),
  s("suggest-outfit", "outfits", async (p, c) => { await open(p, c, "Overview"); await p.click(p.button("Suggest outfit")); await p.wait(c.settle(1800)); }),
  s("suggest-deck", "outfits", async (p, c) => {
    await open(p, c, "Overview"); await p.click(p.button("Suggest outfit")); await p.wait(c.settle(1500));
    await p.click(p.button("Generate suggestions")); await p.wait(c.settle(2200));
  }, { fakes: ["suggestions"] }),
  // Overview › Cheat sheets
  s("overview-cheat-sheets", "cheat", (p, c) => overviewTab(p, c, "Cheat sheets")),
  s("overview-cheat-sheets-empty", "cheat", (p, c) => overviewTab(p, c, "Cheat sheets", "empty"), { server: "empty" }),
  s("cheat-sheet-new", "cheat", async (p, c) => {
    await overviewTab(p, c, "Cheat sheets"); await p.click(p.button("New cheat sheet")); await p.wait(c.settle(1500));
    for (const name of ["Cream knit sweater", "Dark denim jeans", "Brown leather loafers", "White poplin shirt"]) { await p.click(p.css(".piece-picker__item, .piece-picker button", name)); await p.wait(c.settle(250)); }
    await p.click(p.button(/^Next/)); await p.wait(c.settle(1200));
    // The preview renders once there is a title (component state only, nothing is saved).
    await p.focus("input[placeholder^='e.g.']"); await p.type("Capsule week"); await p.wait(c.settle(3000));
  }),
  s("cheat-sheet-view", "cheat", async (p, c) => { await overviewTab(p, c, "Cheat sheets"); await p.click(p.css(".cheat-sheet-card, .cheat-collection button, [class*=cheat] button", "Capsule")); await p.wait(c.settle(1500)); }),
  // Overview › Pieces
  s("overview-pieces", "overview", (p, c) => overviewTab(p, c, "Pieces")),
  s("overview-pieces-empty", "overview", (p, c) => overviewTab(p, c, "Pieces", "empty"), { server: "empty" }),
  s("overview-pieces-selection", "overview", async (p, c) => {
    await overviewTab(p, c, "Pieces");
    for (const name of ["Camel wool coat", "Dark denim jeans"]) await p.jsClick(p.css(`input[aria-label='Select ${name}']`));
    await p.wait(c.settle(1000));
  }),
  s("overview-pieces-search", "overview", async (p, c) => { await overviewTab(p, c, "Pieces"); await p.focus("input[type=search], .overview-search input"); await p.type("zzz"); await p.wait(c.settle(1000)); }),
  // Inspo
  s("inspo", "inspo", (p, c) => open(p, c, "Inspo")),   // "All": wishlist pieces
  s("inspo-empty", "inspo", (p, c) => open(p, c, "Inspo", { server: "empty" }), { server: "empty" }),
  s("inspo-sources", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.click(p.button(/^Sources/)); await p.wait(c.settle(1200)); }),   // pins: full-bleed photos
  s("inspo-pin-viewer", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.click(p.button(/^Sources/)); await p.wait(c.settle(1200)); await p.click(".gallery-item:has(.gallery-item__art--photo)"); await p.wait(c.settle(1600)); }),
  s("inspo-wishlist-viewer", "inspo", async (p, c) => { await open(p, c, "Inspo"); await p.click(p.css(".gallery-item", "Cream trench coat")); await p.wait(c.settle(1600)); }),
  // Settings
  s("settings-ai", "settings", (p, c) => settings(p, c)),
  s("settings-appearance", "settings", (p, c) => settings(p, c, "Appearance")),
  s("settings-cloud-backup-drive", "backup", (p, c) => cloud(p, c, "Google Drive")),
  s("settings-cloud-backup-drive-connected", "backup", (p, c) => cloud(p, c, "Google Drive"), { fakes: ["drive-connected"] }),
  s("settings-cloud-backup-r2", "backup", (p, c) => cloud(p, c, "Cloudflare R2")),
  s("settings-cloud-backup-r2-configured", "backup", (p, c) => cloud(p, c, "Cloudflare R2"), { fakes: ["r2-configured"] }),
  s("settings-local-backup", "backup", (p, c) => settings(p, c, "Local backup")),
  // Onboarding
  s("onboarding-welcome", "onboarding", (p, c) => onboarding(p, c)),
  s("onboarding-provider", "onboarding", (p, c) => onboarding(p, c, ["Get started"])),
  s("onboarding-keys", "onboarding", (p, c) => onboarding(p, c, ["Get started", "Continue"])),
  s("onboarding-photos", "onboarding", (p, c) => onboarding(p, c), { fakes: ["has-key"] }),
];
