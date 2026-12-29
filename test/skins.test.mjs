import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { DEAD, OWNERSHIP, SLOTS, STATES, ownerOf } from "./helpers/skin-ownership.mjs";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "skins", "neumorphic");
const ATTR = '[data-skin="neumorphic"]';
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const src = path.join(dir, "..", "..");
const files = (await readdir(dir)).filter((f) => f.endsWith(".css"));
const read = async (f) => strip(await readFile(path.join(dir, f), "utf8"));
function commas(t) { const o = []; let d = 0, s = 0; for (let i = 0; i < t.length; i++) { if (t[i] === "(") d++; else if (t[i] === ")") d--; else if (t[i] === "," && !d) { o.push(t.slice(s, i).trim()); s = i + 1; } } o.push(t.slice(s).trim()); return o; }
/** [{ sel, body, at: [enclosing at-rules] }] — style rules, whatever at-rule they sit in. */
function rules(css) {
  const out = [], stack = []; let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === ";" ) { if (!stack.length || stack.at(-1).startsWith("@")) start = i + 1; }
    else if (css[i] === "{") { stack.push(css.slice(start, i).trim()); start = i + 1; }
    else if (css[i] === "}") { const head = stack.pop(); if (!head.startsWith("@")) out.push({ sel: head, body: css.slice(start, i), at: [...stack] }); start = i + 1; }
  }
  return out;
}
test("the aggregator imports every file once, tokens first, and nothing else", async () => {
  const css = await read("index.css");
  const imports = [...css.matchAll(/@import "\.\/([\w-]+\.css)";/g)].map((m) => m[1]);
  assert.equal(imports[0], "tokens.css");
  assert.deepEqual([...imports].sort(), files.filter((f) => f !== "index.css").sort());
  assert.match(css, /^\s*@layer theme, base, legacy, components, utilities, skin\.shared, skin\.areas, skin\.a11y;\s*(@import "[^"]+";\s*)+$/, "a block before @import makes Vite drop the imports with only a warning");
});
test("every selector is scoped to the skin and every rule sits in a skin layer", async () => {
  for (const f of files.filter((f) => f !== "index.css")) {
    for (const { sel, at } of rules(await read(f))) {
      if (at.some((a) => /^@keyframes/.test(a))) { assert.ok(at.some((a) => /^@keyframes neu-/.test(a)), `${f}: @keyframes are global, prefix neu-`); continue; }
      if (f === "tokens.css") { assert.equal(sel, `:root${ATTR}`); assert.ok(!at.some((a) => a.startsWith("@layer")), "tokens are unlayered"); continue; }
      assert.match(at[0] ?? "", /^@layer skin\.(shared|areas|a11y)$/, `${f}: ${sel}`);
      for (const s of commas(sel)) assert.ok(s.startsWith(`${ATTR} `), `${f}: "${s}" is not scoped`);
    }
  }
});
// D22: a multi-argument :where() at the top of a selector makes every style recalc try
// each branch (N23: full recalcs 35-45% slower). Write one selector per element instead.
function topWheres(s) { const o = []; let d = 0; for (let i = 0; i < s.length; i++) { if (!d && s.startsWith(":where(", i)) { let e = i + 7, k = 1; for (; k; e++) k += s[e] === "(" ? 1 : s[e] === ")" ? -1 : 0; o.push(s.slice(i + 7, e - 1)); i = e - 1; continue; } if (s[i] === "(") d++; else if (s[i] === ")") d--; } return o; }
test("no top-level :where() groups several selectors (D22)", async () => {
  for (const f of files.filter((f) => f !== "index.css" && f !== "tokens.css")) {
    for (const { sel, at } of rules(await read(f))) {
      if (at.some((a) => /^@keyframes/.test(a))) continue;
      for (const s of commas(sel)) for (const arg of topWheres(s)) assert.equal(commas(arg).length, 1, `${f}: split "${s}" into one selector per :where() argument`);
    }
  }
});
test("no global at-rule besides neu-* keyframes", async () => {
  for (const f of files) assert.doesNotMatch(await read(f), /@(font-face|property|theme|utility|apply|source|custom-variant)\b/, `${f}: global or Tailwind at-rule`);
  const all = (await Promise.all(files.map(read))).join("\n");
  const frames = new Set([...all.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
  for (const [, n] of all.matchAll(/(?<![\w-])animation(?:-name)?\s*:[^;}]*?(neu-[\w-]+)/g)) assert.ok(frames.has(n), `@keyframes ${n} is not defined`);
});
test("colour literals live in tokens.css only and add no hue", async () => {
  for (const f of files.filter((f) => f !== "tokens.css")) assert.doesNotMatch(await read(f), /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/i, `${f}: use a token`);
  const css = await read("tokens.css");
  for (const m of css.matchAll(/#([0-9a-f]{6})\b|rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/gi)) {
    const [r, g, b] = m[1] ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : m.slice(2, 5).map(Number);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (d <= 4) continue; // grey, white, black
    const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    assert.ok(h <= 50, `${m[0]}: hue ${h.toFixed(0)} is outside the app's warm neutrals`);
  }
  // --error is the exception (D15): the skin gives it a red of its own, apart from the brand.
  for (const t of ["--brand", "--brand-warm", "--success"]) assert.doesNotMatch(css, new RegExp(`(^|[\\s;{])${t}\\s*:`), `${t} is the same in both skins`);
});
test("box-shadow on ui/ components keeps Tailwind's ring slots", async () => {
  for (const f of files.filter((f) => /^ui-|^ui\./.test(f))) for (const { sel, body } of rules(await read(f))) {
    const v = body.match(/(?<![\w-])box-shadow\s*:\s*([^;]+)/)?.[1];
    if (v) assert.match(v, /var\(--tw-inset-ring-shadow\)[^;]*var\(--tw-ring-shadow\)/, `${f}: ${sel} would erase the focus ring`);
  }
});

const matches = (name, pattern) => pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
const slotOwner = (n) => Object.keys(SLOTS).find((f) => f !== "ui-extra.css" && SLOTS[f].some((p) => matches(n, p))) ?? "ui-extra.css";
const owns = (f, bare) => {
  const names = [...bare.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]).filter((c) => !isState(c));
  const slots = [...bare.matchAll(/\[data-slot[\^~]?=["']?([\w-]+)["']?\]/g)].map((m) => m[1]);
  return names.some((c) => ownerOf(c).includes(f)) || slots.some((n) => slotOwner(n) === f)
    || (f === "shell.css" && bare.includes('[data-skin-part="page-header"]')) || (f === "ui.css" && bare.includes('[class~="group/button"]'));
};
const isState = (name) => name.startsWith("is-") || STATES.includes(name);
test("every selector belongs to the file that writes it", async () => {
  for (const f of files.filter((f) => !["index.css", "tokens.css"].includes(f))) {
    for (const { sel, at } of rules(await read(f))) {
      if (at.some((a) => a.startsWith("@keyframes"))) continue;
      for (const s of commas(sel)) {
        const bare = s.slice(ATTR.length);
        const names = [...bare.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]).filter((c) => !isState(c));
        const mine = owns(f, bare);
        assert.ok(mine, `${f}: "${s}" has no class or slot owned by this file`);
        for (const c of names) assert.ok(!DEAD.some((p) => matches(c, p)), `${f}: .${c} is dead CSS`);
      }
    }
  }
});
async function sources(d = src) {
  const out = [];
  for (const e of await readdir(d, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!["skins", "prototypes"].includes(e.name)) out.push(...await sources(path.join(d, e.name))); }
    else if (/\.(jsx?|css)$/.test(e.name)) out.push([e.name, await readFile(path.join(d, e.name), "utf8")]);
  }
  return out;
}
test("the ownership map covers every legacy class exactly once and the skin names no missing class", async () => {
  const all = await sources();
  const known = new Set();
  for (const [name, text] of all) {
    if (!name.endsWith(".css") || ["index.css", "legacy-compat.css"].includes(name)) continue;
    for (const [, sel] of strip(text).matchAll(/([^{};]+)\{/g)) if (!sel.trim().startsWith("@")) for (const [, c] of sel.matchAll(/\.([a-zA-Z][\w-]*)/g)) known.add(c);
  }
  for (const c of known) if (!isState(c) && !DEAD.some((p) => matches(c, p))) assert.equal(ownerOf(c).length, 1, `.${c}: exactly one owner, got [${ownerOf(c)}]`);
  const text = all.map(([, t]) => t).join("\n");
  for (const f of files) for (const { sel } of rules(await read(f))) for (const [, c] of sel.matchAll(/\.([a-zA-Z][\w-]*)/g)) assert.ok(new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(text), `${f}: .${c} does not exist in src/ any more`);
  for (const f of files) for (const { sel } of rules(await read(f))) for (const [, n] of sel.matchAll(/\[data-slot[~]?=["']?([\w-]+)/g)) assert.ok(new RegExp(`data-slot=(\\{?["'])${n}["']|slot: "${n}"`).test(text), `${f}: data-slot "${n}" does not exist`);
  assert.deepEqual(files.filter((f) => !["index.css", "tokens.css"].includes(f)).sort(), [...new Set([...Object.keys(OWNERSHIP), ...Object.keys(SLOTS)])].sort());
});

/** Classes and slots a selector really requires: :not() and :has() arguments do not count, and each :where()/:is() branch is its own selector. */
function branches(sel) {
  const s = sel.replace(/:(?:not|has)\((?:[^()]|\([^()]*\))*\)/g, "");
  const m = /:(?:where|is)\(((?:[^()]|\([^()]*\))*)\)/.exec(s);
  if (!m) return [s];
  return commas(m[1]).flatMap((b) => branches(`${s.slice(0, m.index)}${b}${s.slice(m.index + m[0].length)}`));
}
const SHARED = /^(shared-|ui)/;
const LOCKED = /\.(viewer|viewer-entry|deck-card|refine-composer__surface|bottom-nav|bottom-nav__[\w-]+|top-actions?|top-action__[\w-]+|popover-identity(?:__[\w-]+)?|import-popover|mirror-popover|overview-drawer)(?![\w-])/;
test("rules keep the template: constant specificity, right layer, no declaration the contract forbids", async () => {
  const tokens = new Set([...(await Promise.all(["src/styles.css", "src/index.css", "src/skins/neumorphic/tokens.css"].map((f) => readFile(path.join(src, "..", f), "utf8")))).join("\n").matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const f of files.filter((f) => !["index.css", "tokens.css"].includes(f))) {
    for (const { sel, body, at } of rules(await read(f))) {
      if (at.some((a) => a.startsWith("@keyframes"))) continue;
      const a11y = at[0] === "@layer skin.a11y";
      assert.ok(a11y || at[0] === `@layer skin.${SHARED.test(f) ? "shared" : "areas"}`, `${f}: ${sel} is in ${at[0]}`);
      if (a11y) assert.ok(at.some((a) => /^@media .*(forced-colors|prefers-)/.test(a)), `${f}: ${sel}: skin.a11y is only for forced-colors and prefers-* rules`);
      for (const s of commas(sel)) {
        const bare = s.slice(ATTR.length);
        let depth = 0, outside = "", inside = "";
        for (const ch of bare) { if (ch === "(") depth++; if (depth) inside += ch; else outside += ch; if (ch === ")") depth--; }
        assert.doesNotMatch(outside, /\.[a-zA-Z]/, `${f}: "${s}": classes go inside :where()`);
        assert.doesNotMatch(inside, /::/, `${f}: "${s}": a pseudo-element inside :where() is dropped silently`);
        assert.doesNotMatch(bare.replace('[class~="group/button"]', ""), /\[class/, `${f}: "${s}": write the class, not [class…]`);
        for (const b of branches(bare)) assert.ok(owns(f, b), `${f}: "${s}": the branch "${b.trim()}" has no class or slot of this file`);
      }
      assert.doesNotMatch(body, /!\s*important/, `${f}: ${sel}: !important inverts the layer order`);
      assert.doesNotMatch(body, /(?<![\w-])border\s*:\s*(0|none)\b/, `${f}: ${sel}: use border-color: transparent`);
      assert.doesNotMatch(body, /(?<![\w-])transition[\w-]*\s*:[^;]*(box-shadow|\ball\b)/, `${f}: ${sel}: never animate box-shadow`);
      assert.doesNotMatch(body, /(?<![\w-])(--(?!neu-|tw-)[\w-]+)\s*:/, `${f}: ${sel}: app tokens are redefined in tokens.css only`);
      assert.doesNotMatch(body, /(?<![\w-])(white|black|red|blue|green|gray|grey|beige|ivory|linen)(?![\w-])|(?<![\w-])color\(/i, `${f}: ${sel}: use a token`);
      for (const [, v] of body.matchAll(/(?<![\w-])box-shadow\s*:\s*([^;]+)/g)) if (commas(v).length > 1) assert.ok(!commas(v).includes("none"), `${f}: ${sel}: none inside a shadow list`);
      for (const [, v] of body.matchAll(/var\((--[\w-]+)/g)) assert.ok(v.startsWith("--tw-") || tokens.has(v), `${f}: ${sel}: ${v} is not defined`);
      const locked = commas(sel).flatMap((s) => branches(s.slice(ATTR.length))).map((b) => b.trim().split(/[\s>+~]+/).at(-1)).filter((subject) => LOCKED.test(subject) && !subject.includes("::"));
      // D18: a disabled top action may reset the legacy opacity; no gesture runs on it.
      const d18 = locked.length && locked.every((subject) => /^\.top-action[\w-]*:disabled$/.test(subject));
      if (locked.length) assert.doesNotMatch(body, d18 ? /(?<![\w-])(transition|transform|filter|clip-path|z-index)\s*:/ : /(?<![\w-])(transition|transform|filter|clip-path|opacity|z-index)\s*:/, `${f}: ${sel}: gestures write these`);
    }
  }
});
