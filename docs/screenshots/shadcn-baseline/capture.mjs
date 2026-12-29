// Baseline capture for the shadcn/ui migration (see README.md in this folder).
// Usage: node capture.mjs <outDir> [surfaceRegex]
// Env: DEMO_URL (dev server on the seeded demo data), EMPTY_URL (dev server on an
// empty archive), CHROME_PATH (optional Chromium executable).
// Read-only: it opens surfaces and never confirms, saves or generates anything.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const OUT = process.argv[2];
const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
mkdirSync(OUT, { recursive: true });
const DEMO = process.env.DEMO_URL || "http://localhost:5192/";
const EMPTY = process.env.EMPTY_URL || "http://localhost:5191/";
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const devices = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
};
const btn = (p, name, exact = true) => p.getByRole("button", { name, exact }).filter({ visible: true }).first();
// Overview's sections: sub-entries of the desktop sidebar, tabs on a phone (and in older commits).
const tab = (p, name) => p.getByRole("tab", { name, exact: true }).or(p.locator("[data-slot=sidebar-menu-sub-button]", { hasText: name })).filter({ visible: true }).first();
const settle = (p, ms = 1200) => p.waitForTimeout(ms);
async function open(p, url, view) {
  await p.goto(url, { waitUntil: "networkidle" });
  await settle(p, 1500);
  if (view && view !== "Wardrobe") { await btn(p, view).click(); await settle(p); }
}
async function settings(p, url, tabName) {
  await open(p, url);
  // Phone: the header's gear. Desktop: the gear until S10, the sidebar's Settings entry from S11.
  await p.getByRole("button", { name: /^(Open settings|Settings)$/ }).filter({ visible: true }).first().click(); await settle(p);
  if (tabName) { await p.locator(".settings-tab", { hasText: tabName }).filter({ visible: true }).first().click(); await settle(p); }
}
const surfaces = [
  ["wardrobe", async (p) => { await open(p, DEMO); await settle(p, 2500); }],
  ["wardrobe-empty", async (p) => open(p, EMPTY)],
  ["wardrobe-filter-tops", async (p) => { await open(p, DEMO); await btn(p, "Tops").click(); await settle(p); }],
  ["item-viewer", async (p) => { await open(p, DEMO); await p.locator(".gallery-item").filter({ visible: true }).first().click(); await settle(p, 1800); }],
  ["item-viewer-more-actions", async (p) => { await open(p, DEMO); await p.locator(".gallery-item").filter({ visible: true }).first().click(); await settle(p, 1800); await p.locator("[role=dialog] button[aria-label='More actions']").filter({ visible: true }).first().click(); await settle(p, 800); }],
  ["item-viewer-add-variant", async (p) => { await open(p, DEMO); await p.locator(".gallery-item").filter({ visible: true }).first().click(); await settle(p, 1800); await btn(p, "Add a way to wear it").click(); await settle(p); }],
  ["color-quiz", async (p) => { await open(p, DEMO); await p.locator('.top-action[title*="colours"], .top-action[title^="Your palette"]').filter({ visible: true }).first().click(); await settle(p, 1800); }],
  ["declutter", async (p) => { await open(p, DEMO); await p.locator(".top-action", { hasText: "Declutter" }).filter({ visible: true }).first().evaluate((el) => el.click()); await settle(p, 1800); }],
  ["import-setup-required", async (p) => { await open(p, DEMO); await btn(p, "Open setup instructions").click(); await settle(p, 1500); }],
  ["mirror", async (p) => { await open(p, DEMO); await btn(p, "How do I look?").click(); await settle(p, 1500); }],
  ["overview-outfits", async (p) => open(p, DEMO, "Overview")],
  ["overview-outfits-empty", async (p) => open(p, EMPTY, "Overview")],
  ["outfit-viewer", async (p) => { await open(p, DEMO, "Overview"); await p.locator(".outfit-card").filter({ visible: true }).first().click(); await settle(p, 1800); }],
  ["outfit-new", async (p) => { await open(p, DEMO, "Overview"); await btn(p, "New outfit").click(); await settle(p, 1800); }],
  ["suggest-outfit", async (p) => { await open(p, DEMO, "Overview"); await btn(p, "Suggest outfit").click(); await settle(p, 1800); }],
  ["overview-cheat-sheets-empty", async (p) => { await open(p, DEMO, "Overview"); await tab(p, "Cheat sheets").click(); await settle(p); }],
  ["cheat-sheet-new", async (p) => { await open(p, DEMO, "Overview"); await tab(p, "Cheat sheets").click(); await settle(p); await btn(p, "New cheat sheet").click(); await settle(p, 1800); }],
  ["overview-pieces", async (p) => { await open(p, DEMO, "Overview"); await tab(p, "Pieces").click(); await settle(p); }],
  ["overview-pieces-selection", async (p) => { await open(p, DEMO, "Overview"); await tab(p, "Pieces").click(); await settle(p); await p.getByLabel("Select Camel wool coat").check({ force: true }); await p.getByLabel("Select Dark denim jeans").check({ force: true }); await settle(p); }],
  ["overview-pieces-empty", async (p) => { await open(p, EMPTY, "Overview"); await tab(p, "Pieces").click(); await settle(p); }],
  ["inspo-empty", async (p) => open(p, DEMO, "Inspo")],
  ["inspo-sources-empty", async (p) => { await open(p, DEMO, "Inspo"); await btn(p, "Sources").click(); await settle(p); }],
  ["settings-ai", async (p) => settings(p, DEMO)],
  ["settings-cloud-backup-drive", async (p) => settings(p, DEMO, "Cloud backup")],
  ["settings-cloud-backup-r2", async (p) => { await settings(p, DEMO, "Cloud backup"); await p.getByText("Cloudflare R2", { exact: true }).filter({ visible: true }).first().click(); await settle(p); }],
  ["settings-local-backup", async (p) => settings(p, DEMO, "Local backup")],
  ["item-viewer-colors", async (p) => { await open(p, DEMO); await p.locator(".gallery-item").filter({ visible: true }).first().click(); await settle(p, 1800); await p.locator("[aria-controls=item-colors-editor]").filter({ visible: true }).first().click(); await settle(p); await p.locator("#item-colors-editor").scrollIntoViewIfNeeded(); await settle(p, 600); }],
  ["onboarding-photos", async (p) => { await p.addInitScript(() => sessionStorage.setItem("open-wardrobe-onboarding-resume-v1", "1")); await open(p, DEMO); await settle(p, 800); }],
  ["onboarding-done", async (p) => { await p.addInitScript(() => sessionStorage.setItem("open-wardrobe-onboarding-resume-v1", "1")); await open(p, DEMO); await settle(p, 800); await btn(p, "Continue", false).click(); await settle(p); }],
  ["onboarding-welcome", async (p) => { await p.addInitScript(() => sessionStorage.setItem("open-wardrobe-onboarding-resume-v1", "1")); await open(p, DEMO); await settle(p, 800); await btn(p, "Back").click(); await settle(p); }],
  ["onboarding-provider", async (p) => { await p.addInitScript(() => sessionStorage.setItem("open-wardrobe-onboarding-resume-v1", "1")); await open(p, DEMO); await settle(p, 800); await btn(p, "Back").click(); await settle(p); await btn(p, "Get started", false).click(); await settle(p); }],
  ["onboarding-keys", async (p) => { await p.addInitScript(() => sessionStorage.setItem("open-wardrobe-onboarding-resume-v1", "1")); await open(p, DEMO); await settle(p, 800); await btn(p, "Back").click(); await settle(p); await btn(p, "Get started", false).click(); await settle(p); await btn(p, "Continue", false).click(); await settle(p); }],
];
const missing = [];
for (const [dev, opts] of Object.entries(devices)) {
  for (const [name, run] of surfaces) {
    if (only && !only.test(name)) continue;
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    try {
      await run(p);
      await p.screenshot({ path: `${OUT}/${dev}-${name}.png` });
      console.log("ok", dev, name);
    } catch (e) {
      missing.push(`${dev}-${name}: ${e.message.split("\n")[0]}`);
      console.log("FAIL", dev, name, e.message.split("\n")[0]);
    }
    await ctx.close();
  }
}
console.log("MISSING\n" + missing.join("\n"));
await b.close();
