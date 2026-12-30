// Screenshots of the app surfaces through the installed Chrome (CDP, no deps).
//
//   node docs/screenshots/neumorphic/capture.mjs --out <dir> [options]
//
// Options:
//   --skin default|neumorphic   skin to show (default: default). Sets ?skin= and
//                               localStorage["wardrobe:skin"]; before N01 it has no effect.
//   --mode <m>[,<m>…]           extra media emulation: contrast, forced-colors,
//                               reduced-transparency, reduced-motion. One shot per mode;
//                               "none" is the plain shot (default: none).
//   --device desktop,phone      devices (default: both). desktop 1280×800, phone 390×844 touch.
//   --area <regex>              only surfaces whose area matches (wardrobe, item, outfits…)
//   --surface <regex>           only surfaces whose name matches
//   --fake <name>[,<name>…]     fake API answers on every surface (import-ready,
//                               drive-connected, r2-configured, suggestions); surfaces
//                               also declare their own.
//   --parallel N                browser contexts at once (default 4)
//   --webp [quality]            also write .webp (sharp from the repo) and drop the .png
//   --settle <factor>           multiplies every wait (default 1; 1.5 on a slow machine)
//   --list                      print the surfaces and exit
// Env: DEMO_URL (default http://127.0.0.1:5504/), EMPTY_URL (http://127.0.0.1:5505/), CHROME_PATH.
//
// Output: <out>/<device>-<surface>[-<mode>].png, plus <out>/capture-report.json.
// Read-only: no surface confirms, saves or generates, and every non-GET /api/
// request that no fake answers is refused with 409 (listed in the report).
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch, MODES } from "./cdp.mjs";
import { SURFACES, FAKES } from "./surfaces.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function parseArgs(argv) {
  const o = { skin: "default", modes: ["none"], devices: ["desktop", "phone"], parallel: 4, settle: 1, fakes: [], webp: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--out") o.out = next();
    else if (a === "--skin") o.skin = next();
    else if (a === "--mode") o.modes = next().split(",");
    else if (a === "--device") o.devices = next().split(",");
    else if (a === "--area") o.area = new RegExp(next());
    else if (a === "--surface") o.surface = new RegExp(next());
    else if (a === "--fake") o.fakes = next().split(",");
    else if (a === "--parallel") o.parallel = Number(next());
    else if (a === "--settle") o.settle = Number(next());
    else if (a === "--webp") o.webp = /^\d+$/.test(argv[i + 1] || "") ? Number(next()) : 82;
    else if (a === "--list") o.list = true;
    else throw new Error(`unknown option ${a}`);
  }
  for (const m of o.modes) if (m !== "none" && !MODES[m]) throw new Error(`unknown mode ${m}`);
  for (const f of o.fakes) if (!FAKES[f]) throw new Error(`unknown fake ${f}`);
  return o;
}

export function selectSurfaces(o) {
  return SURFACES.filter((s) => (!o.area || o.area.test(s.area)) && (!o.surface || o.surface.test(s.name)));
}

/** Context handed to every surface: URLs with the skin applied, scaled waits. */
export function surfaceContext({ skin, settle = 1, demo, empty }) {
  return {
    url(server = "demo") {
      const u = new URL(server === "empty" ? empty : demo);
      if (skin) u.searchParams.set("skin", skin);
      return u.href;
    },
    settle: (ms) => Math.round(ms * settle),
  };
}

const IMAGES = new Map();

/** Opens a page ready for a surface: device, media, skin preference, fakes. */
export async function preparePage(browser, { device, mode = "none", skin, fakes = [] }) {
  const page = await browser.newPage({ device, media: mode === "none" ? [] : MODES[mode] });
  // With requests intercepted, a second request for an image still downloading waits
  // on Chrome's HTTP cache lock (up to 20 s): the production server's immutable images hit it.
  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.addInitScript((value) => {
    // Stored even for "default": with no choice the app now wears the neumorphic look.
    try { if (value) localStorage.setItem("wardrobe:skin", value); else localStorage.removeItem("wardrobe:skin"); } catch {}
  }, skin);
  // The page asks for its preferences again every 15 s and hides the outfit hints
  // meanwhile: on a loaded machine a shot could fall in that moment.
  await page.addInitScript(() => { const every = window.setInterval; window.setInterval = (fn, ms, ...args) => (ms === 15_000 ? 0 : every(fn, ms, ...args)); });
  await page.setRoutes(fakes.flatMap((name) => FAKES[name]), { allowWrites: [/\/api\/browser-state\//, /\/api\/preferences\/signal/], images: IMAGES });
  return page;
}

export async function pool(tasks, size, worker) {
  const queue = [...tasks];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  }));
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const surfaces = selectSurfaces(o);
  if (o.list) { for (const s of surfaces) console.log(`${s.area.padEnd(11)} ${s.name}${s.fakes ? `  [${s.fakes}]` : ""}${s.devices ? `  (${s.devices})` : ""}`); return; }
  if (!o.out) throw new Error("usage: node capture.mjs --out <dir> [--skin …] [--mode …] [--area …] (see the header)");
  mkdirSync(o.out, { recursive: true });
  const ctx = surfaceContext({ skin: o.skin, settle: o.settle, demo: process.env.DEMO_URL || "http://127.0.0.1:5504/", empty: process.env.EMPTY_URL || "http://127.0.0.1:5505/" });
  const sharp = o.webp ? createRequire(path.resolve(HERE, "../../../package.json"))("sharp") : null;
  const tasks = [];
  for (const device of o.devices) for (const s of surfaces) {
    if (s.devices && !s.devices.includes(device)) continue;
    for (const mode of o.modes) tasks.push({ device, s, mode });
  }
  const browser = await launch();
  const report = [];
  const started = Date.now();
  try {
    await pool(tasks, o.parallel, async ({ device, s, mode }) => {
      const file = `${device}-${s.name}${mode === "none" ? "" : `-${mode}`}`;
      const entry = { file, area: s.area };
      let page;
      try {
        // One retry: a surface that fails under load usually opens the second time.
        for (let attempt = 0; ; attempt++) {
          page = await preparePage(browser, { device, mode, skin: o.skin, fakes: [...new Set([...(s.fakes || []), ...o.fakes])] });
          try { await s.run(page, ctx); break; }
          catch (error) { if (attempt) throw error; await page.close(); page = undefined; }
        }
        await page.settled();
        const shot = await page.screenshot();
        if (sharp) { await sharp(shot).webp({ quality: o.webp }).toFile(path.join(o.out, `${file}.webp`)); rmSync(path.join(o.out, `${file}.png`), { force: true }); }
        else writeFileSync(path.join(o.out, `${file}.png`), shot);
        const skinAttr = await page.evaluate(() => document.documentElement.dataset.skin || null);
        Object.assign(entry, { ok: true, skin: skinAttr });
        console.log("ok  ", file);
      } catch (error) {
        Object.assign(entry, { ok: false, error: error.message.split("\n")[0] });
        console.log("FAIL", file, entry.error);
      }
      // preparePage itself can throw: then there is no page to read or close.
      if (page?.blocked.length) entry.blocked = page.blocked;
      if (page?.log.length) entry.log = page.log.slice(0, 5);
      report.push(entry);
      await page?.close();
    });
  } finally {
    await browser.close();
  }
  report.sort((a, b) => a.file.localeCompare(b.file));
  writeFileSync(path.join(o.out, "capture-report.json"), JSON.stringify({ skin: o.skin, modes: o.modes, at: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), shots: report }, null, 2) + "\n");
  const failed = report.filter((e) => !e.ok);
  console.log(`\n${report.length - failed.length}/${report.length} shots in ${Math.round((Date.now() - started) / 1000)}s${failed.length ? `; not captured:\n  ${failed.map((e) => `${e.file}: ${e.error}`).join("\n  ")}` : ""}`);
  process.exitCode = failed.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
