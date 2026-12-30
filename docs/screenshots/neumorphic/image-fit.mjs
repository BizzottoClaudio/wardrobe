// Are the images as sharp as the screen, and how much heavier than needed?
//
// Opens the surfaces (surfaces.mjs) and lists every image on them: pixels shown
// (CSS box x device pixel ratio) against pixels downloaded. An image with fewer
// pixels than shown fails, unless it is the original file (no `w` in its address):
// a thumbnail may never be softer than the original would be.
//
//   node docs/screenshots/neumorphic/image-fit.mjs --url <demo> --out <file.tsv> [options]
//
// Options: --dpr 1,2,3 (default)   --device desktop,phone   --skin neumorphic|default
//          --area / --surface <regex>   --parallel N (default 4)
// Surfaces on the empty archive are skipped. Exit code 1 = a thumbnail is too small.
import { writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";
import { SURFACES } from "./surfaces.mjs";
import { pool, preparePage, surfaceContext } from "./capture.mjs";

const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i < 0 ? fallback : argv[i + 1]; };
const url = opt("url");
if (!url || !opt("out")) { console.error("usage: node image-fit.mjs --url <demo> --out <file.tsv> [options]"); process.exit(2); }
const skin = opt("skin", "neumorphic");
const matches = (name, value) => !opt(name) || new RegExp(opt(name)).test(value);
const surfaces = SURFACES.filter((s) => s.server !== "empty" && matches("area", s.area) && matches("surface", s.name));
const tasks = opt("device", "desktop,phone").split(",").flatMap((device) => opt("dpr", "1,2,3").split(",").map(Number)
  .flatMap((dpr) => surfaces.filter((s) => !s.devices || s.devices.includes(device)).map((s) => ({ device, dpr, s }))));

// In the page. The box an image paints in: object-fit contain/scale-down keeps the ratio inside it.
async function images() {
  const out = [];
  for (const img of document.images) {
    const r = { width: img.offsetWidth, height: img.offsetHeight };
    if (!r.width || !r.height || !img.currentSrc || /^(data|blob):/.test(img.currentSrc)) continue;
    // naturalWidth is divided by the density that srcset/sizes give: read the file's own pixels.
    const file = new Image();
    file.src = img.currentSrc;
    try { await file.decode(); } catch { continue; }
    const fit = getComputedStyle(img).objectFit;
    const ratios = [r.width / file.naturalWidth, r.height / file.naturalHeight];
    const scale = fit === "contain" || fit === "scale-down" ? Math.min(...ratios) : Math.max(...ratios);
    const address = new URL(img.currentSrc);
    out.push({ cls: img.className || img.parentElement?.className || img.tagName, path: address.pathname, w: address.searchParams.get("w"), box: `${Math.round(r.width)}x${Math.round(r.height)}`, file: `${file.naturalWidth}x${file.naturalHeight}`, density: 1 / (scale * devicePixelRatio) });
  }
  return out;
}

const browser = await launch();
const rows = new Map();
let failed = 0, errors = 0;
try {
  await pool(tasks, Number(opt("parallel", 4)), async ({ device, dpr, s }) => {
    let page;
    try {
      page = await preparePage(browser, { device, skin, fakes: s.fakes || [] });
      await page.send("Emulation.setDeviceMetricsOverride", { width: page.device.width, height: page.device.height, deviceScaleFactor: dpr, mobile: page.device.mobile });
      await s.run(page, surfaceContext({ skin, demo: url }));
      await page.settled();
      for (const image of await page.evaluate(images)) {
        const small = image.w !== null && image.density < 0.995;
        if (small) failed++;
        const key = [small ? "SMALL" : "ok", device, dpr, String(image.cls).split(" ")[0], image.box, image.file, image.w ?? "original", image.density.toFixed(2)].join("\t");
        const row = rows.get(key) || { n: 0, surfaces: new Set() };
        row.n++; row.surfaces.add(s.name);
        rows.set(key, row);
      }
    } catch (error) { errors++; console.log("FAIL", device, dpr, s.name, error.message.split("\n")[0]); }
    await page?.close();
  });
} finally { await browser.close(); }
const lines = [...rows].sort().map(([key, row]) => `${key}\tn=${row.n}\t${[...row.surfaces].slice(0, 3).join(",")}`);
writeFileSync(opt("out"), `state\tdevice\tdpr\tclass\tbox (css)\tfile\tw\tdensity\tcount\tsurfaces\n${lines.join("\n")}\n`);
console.log(`${lines.length} kinds of image, ${failed} thumbnails too small, ${errors} surfaces not reached`);
process.exitCode = failed || errors ? 1 : 0;
