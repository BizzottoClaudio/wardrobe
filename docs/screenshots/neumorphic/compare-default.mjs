// "The look does not change": computed style of every element, A vs B.
//
// Opens the same surfaces (surfaces.mjs) on two servers, A (e.g. the start
// commit) and B (the branch), in the skin given by --skin, freezes animations and
// transitions, and compares, element by element: the DOM shape, EVERY computed
// property of the element and of its ::before/::after/::marker/::placeholder,
// and the box. Pixels are compared too (reported, they fail only with --strict-pixels).
//
//   node docs/screenshots/neumorphic/compare-default.mjs --a <urlA> --b <urlB> --out <dir> [options]
//
// Options:
//   --a-empty <url> --b-empty <url>  servers on the empty archive; without them the
//                                    surfaces that need it are skipped
//   --skin default|neumorphic  look to compare (default: default, the classic one)
//   --device desktop,phone   (default both)        --area / --surface <regex>
//   --parallel N             surface pairs at once (default 2; each pair = 2 contexts)
//   --inject-b <css>         adds this CSS to B only before measuring: the self-test
//                            ("does it find a difference introduced on purpose?")
//   --strict-pixels          pixel differences fail too
//   --settle <factor>        multiplies every wait (default 1)
// Env: CHROME_PATH.
//
// Two blank pages are not "identical": a page with too few painted elements, or almost all
// of one colour, is a surface not reached (MIN_PAINTED, MIN_INK).
//
// Exit code 0 = no difference anywhere; 1 = differences (see <out>/style-diff.tsv,
// <out>/report.json, <out>/<surface>.{a,b,diff}.png); 2 = usage.
//
// A base commit to compare against, served next to the branch (see README.md):
//   git worktree add --detach <tmp>/wardrobe-base <sha>
//   (link node_modules into it), then
//   node docs/screenshots/neumorphic/serve.mjs --root <tmp>/wardrobe-base --port <p> --data <demo>
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./cdp.mjs";
import { SURFACES } from "./surfaces.mjs";
import { preparePage, surfaceContext, pool } from "./capture.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const o = { devices: ["desktop", "phone"], parallel: 2, settle: 1, skin: "default" };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], next = () => argv[++i];
  if (a === "--a") o.a = next(); else if (a === "--b") o.b = next();
  else if (a === "--a-empty") o.aEmpty = next(); else if (a === "--b-empty") o.bEmpty = next();
  else if (a === "--out") o.out = next();
  else if (a === "--skin") o.skin = next();
  else if (a === "--device") o.devices = next().split(",");
  else if (a === "--area") o.area = new RegExp(next());
  else if (a === "--surface") o.surface = new RegExp(next());
  else if (a === "--parallel") o.parallel = Number(next());
  else if (a === "--inject-b") o.inject = next();
  else if (a === "--strict-pixels") o.strictPixels = true;
  else if (a === "--settle") o.settle = Number(next());
  else { console.error(`unknown option ${a}`); process.exit(2); }
}
if (!o.a || !o.b || !o.out) { console.error("usage: node compare-default.mjs --a <url> --b <url> --out <dir> [--a-empty <url> --b-empty <url>] [options]"); process.exit(2); }
if (!["default", "neumorphic"].includes(o.skin)) { console.error(`unknown skin ${o.skin}`); process.exit(2); }
mkdirSync(o.out, { recursive: true });
const sharp = createRequire(path.resolve(HERE, "../../../package.json"))("sharp");

// --- in the page ----------------------------------------------------------------
// Stops every animation at its end (infinite ones at their start), removes
// transitions and the caret, so two loads of the same page measure the same.
async function freeze() {
  const style = document.createElement("style");
  style.id = "bench-freeze";
  style.textContent = "*, *::before, *::after { transition: none !important; caret-color: transparent !important; }";
  document.head.append(style);
  for (const animation of document.getAnimations()) {
    try {
      const timing = animation.effect?.getComputedTiming?.();
      if (timing && Number.isFinite(timing.endTime)) animation.finish(); else { animation.pause(); animation.currentTime = 0; }
    } catch { /* not finishable */ }
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  return document.documentElement.dataset.skin || null;
}

function inject(css) {
  const style = document.createElement("style");
  style.id = "bench-inject";
  style.textContent = css;
  document.head.append(style);
}

// One record per element, values interned in a table to keep the transfer small.
function snapshot() {
  const origin = location.origin;
  const table = [], index = new Map();
  // React numbers the ids of useId in mount order: the number says nothing about the page.
  const unnumbered = (value) => value.replace(/_r_[0-9a-z]+_/g, "_r_");
  const intern = (value) => {
    const v = unnumbered(value.replaceAll(origin, "ORIGIN"));
    let i = index.get(v);
    if (i === undefined) { i = table.length; table.push(v); index.set(v, i); }
    return i;
  };
  const freezeSheet = document.getElementById("bench-freeze");
  const props = [...getComputedStyle(document.documentElement)].filter((p) => !p.startsWith("--"));
  const pseudoProps = props;
  const els = [];
  const classes = (node) => (node?.getAttribute?.("class") || "").trim().split(/\s+/).filter(Boolean);
  for (const el of [document.documentElement, ...document.body.querySelectorAll("*"), document.body]) {
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "link" || el === freezeSheet) continue;
    const cs = getComputedStyle(el);
    const values = props.map((p) => intern(cs.getPropertyValue(p)));
    const pseudo = {};
    for (const name of ["::before", "::after", "::marker", ...(tag === "input" || tag === "textarea" ? ["::placeholder"] : [])]) {
      const ps = getComputedStyle(el, name);
      if (name !== "::placeholder" && (ps.content === "none" || ps.content === "normal") && !(name === "::marker" && cs.display === "list-item")) continue;
      pseudo[name] = pseudoProps.map((p) => intern(ps.getPropertyValue(p)));
    }
    const r = el.getBoundingClientRect();
    const cls = classes(el), parent = el.parentElement;
    const id = unnumbered(el.id);
    const self = `${tag}${id ? `#${id}` : ""}${cls.length ? "." + cls.slice(0, 4).join(".") : ""}`;
    const slot = el.getAttribute("data-slot");
    els.push({
      desc: cls.length || el.id ? self : `${parent ? parent.tagName.toLowerCase() + (classes(parent).length ? "." + classes(parent).slice(0, 3).join(".") : "") : ""} > ${self}${slot ? `[data-slot=${slot}]` : ""}`,
      rect: [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 100) / 100).join(","),
      visible: r.width > 0 && r.height > 0 && cs.visibility !== "hidden",
      v: values, pseudo,
    });
  }
  return { props, table, els };
}

// --- in node ----------------------------------------------------------------------
function diff(a, b) {
  const out = { causes: [], moved: [] };
  if (a.els.length !== b.els.length || a.els.some((x, i) => x.desc !== b.els[i].desc)) {
    const i = a.els.findIndex((x, k) => x.desc !== b.els[k]?.desc);
    out.domChanged = `${a.els.length} -> ${b.els.length} elements; first change at ${i}: ${a.els[i]?.desc} -> ${b.els[i]?.desc}`;
    return out;
  }
  if (a.props.join() !== b.props.join()) { out.domChanged = "different property list (different Chrome?)"; return out; }
  for (let i = 0; i < a.els.length; i++) {
    const x = a.els[i], y = b.els[i];
    const compare = (va, vb, prefix) => {
      for (let k = 0; k < va.length; k++) {
        const from = a.table[va[k]], to = b.table[vb[k]];
        if (from !== to) out.causes.push({ desc: x.desc, prop: `${prefix}${a.props[k]}`, from, to, visible: x.visible || y.visible });
      }
    };
    compare(x.v, y.v, "");
    for (const name of new Set([...Object.keys(x.pseudo), ...Object.keys(y.pseudo)])) {
      if (!x.pseudo[name] || !y.pseudo[name]) { out.causes.push({ desc: x.desc, prop: name, from: x.pseudo[name] ? "present" : "absent", to: y.pseudo[name] ? "present" : "absent", visible: true }); continue; }
      compare(x.pseudo[name], y.pseudo[name], `${name} `);
    }
    if (x.rect !== y.rect && (x.visible || y.visible)) out.moved.push({ desc: x.desc, from: x.rect, to: y.rect });
  }
  return out;
}

// The emptiest real surface (wardrobe-empty on a phone) has 23 and 0.18; a blank page 0 and 0.
const MIN_PAINTED = 10;     // elements with a box in view that show text, an image, a fill or a border
const MIN_INK = 0.005;      // share of the pixels that are not the page's most common colour

// In the page.
function paintedElements() {
  const clear = (color) => color === "transparent" || /[,/] ?0\)$/.test(color);
  let count = 0;
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.opacity === "0") continue;
    if (/^(img|svg|canvas|video|input|textarea)$/i.test(el.tagName) || !clear(cs.backgroundColor) || cs.backgroundImage !== "none"
      || (parseFloat(cs.borderTopWidth) > 0 && !clear(cs.borderTopColor)) || [...el.childNodes].some((node) => node.nodeType === 3 && node.data.trim())) count++;
  }
  return count;
}

async function inkShare(shot) {
  const { data } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const colours = new Map();
  for (let i = 0; i < data.length; i += 3) { const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]; colours.set(key, (colours.get(key) || 0) + 1); }
  let most = 0;
  for (const n of colours.values()) if (n > most) most = n;
  return 1 - most / (data.length / 3);
}

async function pixelDiff(bufA, bufB, file) {
  const [ra, rb] = await Promise.all([bufA, bufB].map((buf) => sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  const { width, height } = ra.info;
  if (rb.info.width !== width || rb.info.height !== height) return -1;
  let count = 0;
  const mask = Buffer.alloc(width * height * 3);
  for (let i = 0; i < ra.data.length; i += 3) {
    const d = Math.max(Math.abs(ra.data[i] - rb.data[i]), Math.abs(ra.data[i + 1] - rb.data[i + 1]), Math.abs(ra.data[i + 2] - rb.data[i + 2]));
    if (d > 2) { count++; mask[i] = 255; } else mask[i] = mask[i + 1] = mask[i + 2] = Math.round((ra.data[i] + ra.data[i + 1] + ra.data[i + 2]) / 3 * 0.35 + 160);
  }
  if (count) await sharp(mask, { raw: { width, height, channels: 3 } }).png().toFile(file);
  return count;
}

const surfaces = SURFACES.filter((s) => (!o.area || o.area.test(s.area)) && (!o.surface || o.surface.test(s.name)));
const ctxA = surfaceContext({ skin: o.skin, settle: o.settle, demo: o.a, empty: o.aEmpty || o.a });
const ctxB = surfaceContext({ skin: o.skin, settle: o.settle, demo: o.b, empty: o.bEmpty || o.b });
const tasks = [];
const skipped = [];
for (const device of o.devices) for (const s of surfaces) {
  if (s.devices && !s.devices.includes(device)) continue;
  if (s.server === "empty" && !(o.aEmpty && o.bEmpty)) { skipped.push(`${device}-${s.name}`); continue; }
  tasks.push({ device, s });
}

const browser = await launch();
const report = [];
const started = Date.now();
try {
  await pool(tasks, o.parallel, async ({ device, s }) => {
    const entry = { surface: `${device}-${s.name}` };
    let pages = [];
    const measure = async () => {
      await Promise.all(pages.map((page) => page.close()));
      pages = await Promise.all([0, 1].map(() => preparePage(browser, { device, skin: o.skin, fakes: s.fakes || [] })));
      return Promise.all(pages.map(async (page, i) => {
        await s.run(page, i ? ctxB : ctxA);
        await page.settled();
        await page.wait(o.settle * 400);
        const skin = (await page.evaluate(freeze)) || "default";
        if (skin !== o.skin) throw new Error(`${i ? "B" : "A"} wears the "${skin}" skin instead of "${o.skin}"`);
        if (i && o.inject) { await page.evaluate(inject, o.inject); await page.wait(200); }
        const painted = await page.evaluate(paintedElements);
        const snap = await page.evaluate(snapshot), shot = await page.screenshot(), ink = await inkShare(shot);
        if (painted < MIN_PAINTED || ink < MIN_INK) throw new Error(`${i ? "B" : "A"} is blank: ${painted} painted elements (at least ${MIN_PAINTED}), ${(ink * 100).toFixed(2)}% of the pixels off the background (at least ${MIN_INK * 100}%)`);
        return { snap, shot, painted, ink };
      }));
    };
    try {
      // A pair that differs or fails is measured once more (timing under load);
      // only a difference that repeats is reported.
      let snaps;
      try { snaps = await measure(); } catch { snaps = null; }
      if (!snaps || diff(snaps[0].snap, snaps[1].snap).domChanged || diff(snaps[0].snap, snaps[1].snap).causes.length) { entry.retried = true; snaps = await measure(); }
      const [snapA, snapB] = snaps;
      Object.assign(entry, diff(snapA.snap, snapB.snap));
      entry.elements = snapA.snap.els.length;
      entry.painted = Math.min(snapA.painted, snapB.painted);
      entry.ink = Math.round(Math.min(snapA.ink, snapB.ink) * 1000) / 1000;
      entry.pixels = await pixelDiff(snapA.shot, snapB.shot, path.join(o.out, `${entry.surface}.diff.png`));
      if (entry.pixels) { writeFileSync(path.join(o.out, `${entry.surface}.a.png`), snapA.shot); writeFileSync(path.join(o.out, `${entry.surface}.b.png`), snapB.shot); }
      entry.failed = Boolean(entry.domChanged || entry.causes.length || entry.moved.length || (o.strictPixels && entry.pixels));
      console.log(entry.failed ? "DIFF" : "ok  ", entry.surface, entry.retried ? "(retried)" : "", `elements=${entry.elements}`, `painted=${entry.painted}`, `ink=${entry.ink}`, `style=${entry.causes.length}`, `moved=${entry.moved.length}`, `px=${entry.pixels}`, entry.domChanged || "");
    } catch (error) {
      entry.error = error.message.split("\n")[0];
      console.log("FAIL", entry.surface, entry.error);
    }
    report.push(entry);
    await Promise.all(pages.map((page) => page.close()));
  });
} finally {
  await browser.close();
}

const agg = new Map();
for (const entry of report) for (const c of entry.causes || []) {
  const key = `${c.prop}\t${c.desc}\t${c.from} -> ${c.to}`;
  const cur = agg.get(key) || { count: 0, visible: 0, surfaces: new Set() };
  cur.count++; if (c.visible) cur.visible++; cur.surfaces.add(entry.surface);
  agg.set(key, cur);
}
writeFileSync(path.join(o.out, "style-diff.tsv"), [...agg.entries()].sort().map(([key, v]) => `${key}\tn=${v.count} visible=${v.visible}\t${[...v.surfaces].slice(0, 4).join(",")}${v.surfaces.size > 4 ? ",…" : ""}`).join("\n") + "\n");
writeFileSync(path.join(o.out, "moved.tsv"), report.flatMap((e) => (e.moved || []).map((m) => `${e.surface}\t${m.desc}\t${m.from} -> ${m.to}`)).join("\n") + "\n");
report.sort((x, y) => x.surface.localeCompare(y.surface));
writeFileSync(path.join(o.out, "report.json"), JSON.stringify({ a: o.a, b: o.b, skin: o.skin, inject: o.inject || null, at: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), skipped, surfaces: report.map(({ causes, moved, ...rest }) => ({ ...rest, style: causes?.length ?? null, moved: moved?.length ?? null })) }, null, 2) + "\n");

const errors = report.filter((e) => e.error), failed = report.filter((e) => e.failed);
const pixelOnly = report.filter((e) => !e.failed && e.pixels);
console.log(`\n${report.length} surface pairs in ${Math.round((Date.now() - started) / 1000)}s: ${report.length - errors.length - failed.length} identical, ${failed.length} with differences, ${errors.length} not reached; distinct style differences ${agg.size}${pixelOnly.length ? `; pixels only (not failing): ${pixelOnly.map((e) => `${e.surface}=${e.pixels}`).join(", ")}` : ""}`);
for (const e of errors) console.log(`  not reached: ${e.surface}: ${e.error}`);
if (skipped.length) console.log(`  skipped (no --a-empty/--b-empty): ${skipped.join(", ")}`);
process.exitCode = failed.length || errors.length ? 1 : 0;
