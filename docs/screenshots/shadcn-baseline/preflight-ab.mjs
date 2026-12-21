// S07 (shadcn migration): same-page A/B of Preflight on the legacy interface.
//
// For every surface of the visual baseline it opens the app, records the
// computed style and the box of every element, switches Preflight and the
// compatibility stylesheet off on the SAME DOM, records again and compares.
// "A" is the app without Preflight (what the baseline shows), "B" the app as
// served. Nothing is confirmed, saved or generated (same actions as capture.mjs).
//
// Usage:  node preflight-ab.mjs <outDir> [surfaceRegex]
// Needs `playwright` next to this file; `sharp` is taken from the repo.
// Env:
//   CAPTURE     path of docs/screenshots/shadcn-baseline/capture.mjs (surface list)   [required]
//   DEMO_URL    dev server on the seeded demo archive   (default http://localhost:5192/)
//   EMPTY_URL   dev server on an empty archive          (default http://localhost:5191/)
//   CHROME_PATH Chromium executable (optional)
//   REPO        repo root, to load sharp (default: three levels above CAPTURE)
//   MODE        strip  (default) the server has Preflight + src/legacy-compat.css; A = B without them
//               inject the server has NO Preflight; B = A + Preflight injected in `@layer base`
//                      (+ the COMPAT css file, injected as `@layer legacy { … }`)
//   PREFLIGHT   (inject) path of node_modules/tailwindcss/preflight.css
//   COMPAT      (inject) css file with compat rules, without the `@layer legacy` wrapper
//   COMPAT_FILE (strip) file name of the compat stylesheet (default legacy-compat.css)
//   EXTRA       module exporting (helpers) => [[name, async (page) => {}], …] with more surfaces
//   EXTRA_ONLY  run only the EXTRA surfaces
//   DEVICES     desktop,phone (default both)
//   ALLPROPS    1 = compare every computed property (slow, for diagnosis)
//   CONTROL     1 = switch nothing (measures the noise of the method; must report 0)
//   WAIT_MS     settle time after a switch (default 900)
//
// Result: exit code 0 when no element inside `.legacy-ui` and no element outside
// it (other than body and #root, which hold no content) changes style, box or
// pixels. From S11 the shell is shadcn markup (sidebar): elements under a
// `[data-slot]` component and outside any `.legacy-ui` are scope "shadcn". They
// are meant to have Preflight, so their differences are listed but do not fail
// a surface, and the pixels of the shadcn components that hold no legacy root
// (the sidebar) are left out of the pixel comparison. <outDir>/style-diff.tsv lists every difference, moved.tsv the boxes
// that moved, *.diff.png the pixels.
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const OUT = process.argv[2];
const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
if (!OUT || !process.env.CAPTURE) { console.error("usage: CAPTURE=<capture.mjs> node preflight-ab.mjs <outDir> [surfaceRegex]"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const MODE = process.env.MODE || "strip";
const DEMO = process.env.DEMO_URL || "http://localhost:5192/";
const EMPTY = process.env.EMPTY_URL || "http://localhost:5191/";
const WAIT = Number(process.env.WAIT_MS || 900);
const COMPAT_FILE = process.env.COMPAT_FILE || "legacy-compat.css";
const repo = process.env.REPO || path.resolve(path.dirname(process.env.CAPTURE), "..", "..", "..");
const sharp = createRequire(path.join(repo, "package.json"))("sharp");

// The surface list is the one of the baseline: the body of capture.mjs between
// its helpers and its capture loop.
const captureSource = readFileSync(process.env.CAPTURE, "utf8");
const body = captureSource.slice(captureSource.indexOf("const btn"), captureSource.indexOf("const missing"));
const helpers = new Function("DEMO", "EMPTY", `${body}; return { surfaces, open, btn, tab, settle, settings };`)(DEMO, EMPTY);
const surfaces = process.env.EXTRA_ONLY ? [] : helpers.surfaces;
if (process.env.EXTRA) surfaces.push(...(await import(process.env.EXTRA)).default({ DEMO, EMPTY, ...helpers }));

const preflight = MODE === "inject" ? `@layer base {\n${readFileSync(process.env.PREFLIGHT, "utf8").replaceAll("--theme(", "var(")}\n}` : "";
const compat = MODE === "inject" && process.env.COMPAT ? `@layer legacy {\n${readFileSync(process.env.COMPAT, "utf8")}\n}` : "";

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const allDevices = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
};
const devices = Object.fromEntries(Object.entries(allDevices).filter(([name]) => !process.env.DEVICES || process.env.DEVICES.split(",").includes(name)));

// Runs in the page. One record per element (SVG internals excluded).
function snap(allProps) {
  const sides = ["top", "right", "bottom", "left"];
  // Everything Preflight sets, plus what its resets can move.
  const PROPS = [
    ...sides.flatMap((s) => [`margin-${s}`, `padding-${s}`, `border-${s}-width`, `border-${s}-style`, `border-${s}-color`]),
    "box-sizing", "line-height", "font-family", "font-size", "font-weight", "font-style", "font-stretch",
    "font-feature-settings", "font-variation-settings", "letter-spacing", "color",
    "text-decoration-line", "text-decoration-style", "text-decoration-color",
    "list-style-type", "list-style-position", "display", "vertical-align", "max-width",
    "border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius",
    "background-color", "opacity", "resize", "appearance", "border-collapse", "text-indent", "tab-size",
    "-webkit-tap-highlight-color", "-webkit-text-size-adjust", "text-align", "cursor",
  ];
  const PSEUDO = ["width", "height", "margin-top", "margin-left", "padding-top", "padding-left", "border-top-width", "border-top-style", "border-left-width", "display", "line-height", "box-sizing", "vertical-align"];
  const GEOMETRY = /^(width|height|inline-size|block-size|perspective-origin|transform-origin|top|left|right|bottom|inset.*)$/;
  const out = [];
  for (const el of document.querySelectorAll("body, body *")) {
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || el.ownerSVGElement != null) continue;
    const cs = getComputedStyle(el);
    const o = {};
    for (const p of allProps ? [...cs].filter((name) => !GEOMETRY.test(name)) : PROPS) o[p] = cs.getPropertyValue(p);
    if (tag === "img" || tag === "video" || tag === "canvas" || tag === "svg") { o["height(css)"] = cs.height; o["width(css)"] = cs.width; }
    for (const pseudo of ["::before", "::after"]) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content && ps.content !== "none" && ps.content !== "normal") for (const p of allProps ? [...ps] : PSEUDO) o[`${pseudo} ${p}`] = ps.getPropertyValue(p);
    }
    if (tag === "input" || tag === "textarea") {
      const ps = getComputedStyle(el, "::placeholder");
      o["::placeholder color"] = ps.color; o["::placeholder opacity"] = ps.opacity;
    }
    if (tag === "input" && el.type === "file") {
      const ps = getComputedStyle(el, "::file-selector-button");
      for (const p of ["margin-right", "padding-left", "border-top-width", "background-color", "color", "font-size", "font-family", "border-top-left-radius", "appearance"]) o[`::file-selector-button ${p}`] = ps.getPropertyValue(p);
    }
    const r = el.getBoundingClientRect();
    const classes = (node) => (node?.getAttribute?.("class") || "").trim().split(/\s+/).filter(Boolean);
    const cls = classes(el), parent = el.parentElement, pcls = classes(parent);
    const self = `${tag}${tag === "input" ? `[type=${el.type}]` : ""}${cls.length ? "." + cls.join(".") : ""}`;
    out.push({
      desc: cls.length ? self : `${parent ? parent.tagName.toLowerCase() + (pcls.length ? "." + pcls.join(".") : "") : ""} > ${self}`,
      rect: [r.x, r.y, r.width, r.height].join(","),
      visible: r.width > 0 && r.height > 0 && cs.visibility !== "hidden",
      scope: el.closest(".legacy-ui") ? "legacy" : (el === document.body || el.id === "root") ? "page" : el.closest("[data-slot]") ? "shadcn" : "outside",
      props: o,
    });
  }
  return out;
}

// inject mode: B = A + Preflight (+ compat).
function switchOn({ preflight, compat }) {
  const add = (css) => { const s = document.createElement("style"); s.textContent = css; document.head.append(s); };
  add(preflight);
  if (compat) add(compat);
}

// strip mode: A = B without `@layer base` (Preflight) and without the compat stylesheet.
function switchOff(compatFile) {
  let removedBase = 0, compatOff = 0;
  for (const sheet of document.styleSheets) {
    const id = sheet.ownerNode?.getAttribute?.("data-vite-dev-id") || sheet.href || "";
    if (id.endsWith(compatFile)) { sheet.disabled = true; compatOff++; continue; }
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    for (let i = rules.length - 1; i >= 0; i--) {
      if (rules[i] instanceof CSSLayerBlockRule && rules[i].name === "base") { removedBase += rules[i].cssRules.length; sheet.deleteRule(i); }
    }
  }
  return { removedBase, compatOff };
}

// A panel that animated in keeps the raster of its last animation frame, and its
// first repaint moves a few anti-aliased pixels. Repaint once before measuring.
async function repaint(compatFile) {
  const sheet = [...document.styleSheets].find((x) => (x.ownerNode?.getAttribute?.("data-vite-dev-id") || "").endsWith(compatFile));
  if (!sheet) return;
  sheet.disabled = true; await new Promise((r) => setTimeout(r, 300)); sheet.disabled = false;
}

function diffSnap(a, b) {
  const causes = [], moved = [];
  if (a.length !== b.length) return { domChanged: `${a.length} -> ${b.length} elements`, causes, moved };
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x.desc !== y.desc) return { domChanged: `element ${i}: ${x.desc} -> ${y.desc}`, causes, moved };
    for (const k of new Set([...Object.keys(x.props), ...Object.keys(y.props)])) {
      const va = x.props[k], vb = y.props[k];
      if (va === vb) continue;
      // A border of width 0 is not drawn: its style and colour do not matter.
      const m = k.match(/^((?:::\w+ )?)border-(top|right|bottom|left|block-start|block-end|inline-start|inline-end)-(style|color)$/);
      if (m) {
        const side = { "block-start": "top", "block-end": "bottom", "inline-start": "left", "inline-end": "right" }[m[2]] || m[2];
        const w = `${m[1]}border-${m[1] ? "top" : side}-width`;
        if (x.props[w] === "0px" && y.props[w] === "0px") continue;
      }
      causes.push({ desc: x.desc, scope: x.scope, prop: k, from: va, to: vb, visible: x.visible || y.visible });
    }
    if (x.rect !== y.rect && (x.visible || y.visible)) moved.push({ desc: x.desc, scope: x.scope, from: x.rect, to: y.rect });
  }
  return { causes, moved };
}

// Boxes of the shadcn components with no legacy root inside (the sidebar),
// widened by 16px: the blurred veils and the top bar's backdrop blur sample the
// pixels next to them.
function shadcnBoxes() {
  return [...document.querySelectorAll("[data-slot]")]
    .filter((el) => !el.closest(".legacy-ui") && !el.querySelector(".legacy-ui"))
    .map((el) => { const r = el.getBoundingClientRect(); return [r.left - 16, r.top - 16, r.right + 16, r.bottom + 16, r.width * r.height]; })
    .filter((box) => box[4] > 0);
}

async function pixelDiff(bufA, bufB, file, masks = []) {
  const [ra, rb] = await Promise.all([bufA, bufB].map((buf) => sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  const { width, height } = ra.info;
  if (rb.info.width !== width || rb.info.height !== height) return -1;
  let count = 0;
  const mask = Buffer.alloc(width * height * 3);
  for (let i = 0; i < ra.data.length; i += 3) {
    const px = (i / 3) % width, py = Math.floor(i / 3 / width);
    if (masks.some(([l, t, r, b]) => px >= l && px < r && py >= t && py < b)) continue;
    const d = Math.max(Math.abs(ra.data[i] - rb.data[i]), Math.abs(ra.data[i + 1] - rb.data[i + 1]), Math.abs(ra.data[i + 2] - rb.data[i + 2]));
    if (d > 2) { count++; mask[i] = 255; } else { mask[i] = mask[i + 1] = mask[i + 2] = Math.round((ra.data[i] + ra.data[i + 1] + ra.data[i + 2]) / 3 * .35 + 160); }
  }
  if (count) await sharp(mask, { raw: { width, height, channels: 3 } }).png().toFile(file);
  return count;
}

const report = [];
for (const [dev, opts] of Object.entries(devices)) {
  for (const [name, run] of surfaces) {
    if (only && !only.test(name)) continue;
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    const entry = { surface: `${dev}-${name}` };
    try {
      await run(p);
      await p.waitForTimeout(400);
      const take = async () => [await p.evaluate(snap, Boolean(process.env.ALLPROPS)), await p.screenshot({ animations: "disabled" })];
      let a, b;
      if (MODE === "inject") {
        a = await take();
        if (!process.env.CONTROL) await p.evaluate(switchOn, { preflight, compat });
        await p.waitForTimeout(WAIT);
        b = await take();
      } else {
        await p.evaluate(repaint, COMPAT_FILE);
        await p.waitForTimeout(WAIT);
        b = await take();
        if (!process.env.CONTROL) {
          const off = await p.evaluate(switchOff, COMPAT_FILE);
          if (!off.removedBase || !off.compatOff) throw new Error(`Preflight or ${COMPAT_FILE} not found in the page ${JSON.stringify(off)}`);
        }
        await p.waitForTimeout(WAIT);
        a = await take();
      }
      Object.assign(entry, diffSnap(a[0], b[0]));
      entry.elements = a[0].length;
      entry.pixels = await pixelDiff(a[1], b[1], `${OUT}/${entry.surface}.diff.png`, await p.evaluate(shadcnBoxes));
      if (entry.pixels) { writeFileSync(`${OUT}/${entry.surface}.a.png`, a[1]); writeFileSync(`${OUT}/${entry.surface}.b.png`, b[1]); }
      const bad = entry.causes.filter((c) => c.scope !== "page" && c.scope !== "shadcn").length;
      const moved = entry.moved.filter((m) => m.scope !== "shadcn").length;
      entry.failed = Boolean(entry.domChanged || bad || moved || entry.pixels);
      console.log(entry.failed ? "DIFF" : "ok  ", entry.surface, `elements=${entry.elements}`, `style=${bad}`, `moved=${moved}`, `px=${entry.pixels}`, entry.domChanged || "");
    } catch (e) {
      entry.error = e.message.split("\n")[0];
      console.log("FAIL", entry.surface, entry.error);
    }
    report.push(entry);
    await ctx.close();
  }
}
await browser.close();

// (property, element, from -> to) with the surfaces it shows up on.
const agg = new Map();
for (const entry of report) for (const c of entry.causes || []) {
  const key = `${c.scope}\t${c.prop}\t${c.desc}\t${c.from} -> ${c.to}`;
  const cur = agg.get(key) || { count: 0, visible: 0, surfaces: new Set() };
  cur.count++; if (c.visible) cur.visible++; cur.surfaces.add(entry.surface.replace(/^(desktop|phone)-/, ""));
  agg.set(key, cur);
}
writeFileSync(`${OUT}/style-diff.tsv`, [...agg.entries()].sort().map(([key, v]) => `${key}\tn=${v.count} visible=${v.visible}\t${[...v.surfaces].slice(0, 4).join(",")}${v.surfaces.size > 4 ? ",…" : ""}`).join("\n") + "\n");
const movedAgg = new Map();
for (const entry of report) for (const m of entry.moved || []) movedAgg.set(`${m.scope}\t${m.desc}`, (movedAgg.get(`${m.scope}\t${m.desc}`) || 0) + 1);
writeFileSync(`${OUT}/moved.tsv`, [...movedAgg.entries()].sort((x, y) => y[1] - x[1]).map(([d, n]) => `${n}\t${d}`).join("\n") + "\n");
writeFileSync(`${OUT}/report.json`, JSON.stringify(report.map(({ causes, moved, ...rest }) => ({ ...rest, style: causes?.length, moved: moved?.length }))));

const count = (scope) => [...agg.keys()].filter((key) => key.startsWith(`${scope}\t`)).length;
const errors = report.filter((e) => e.error), failed = report.filter((e) => e.failed);
console.log(`\n${report.length} surfaces: ${report.length - errors.length - failed.length} identical, ${failed.length} with differences, ${errors.length} not reached`);
console.log(`distinct style differences: inside .legacy-ui ${count("legacy")}, outside it ${count("outside")} (legacy markup not under a .legacy-ui root), on body/#root ${count("page")} (expected: they hold no content), shadcn markup ${count("shadcn")} (expected: it uses Preflight)`);
for (const e of errors) console.log(`  not reached: ${e.surface}: ${e.error}`);
process.exit(failed.length ? 1 : 0);
