import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Guards of the shadcn migration (docs/shadcn-migration-plan.md, S06). Every
// hand-written stylesheet lives in the `legacy` cascade layer: a rule left
// outside it would silently beat every Tailwind utility and every other layer.
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const TAILWIND_ENTRY = "index.css";

async function cssFiles(dir = src) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (full !== path.join(src, "skins")) found.push(...await cssFiles(full)); }
    else if (entry.name.endsWith(".css")) found.push(full);
  }
  return found;
}

/** Top-level statements of a stylesheet, comments removed. */
function topLevel(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) { out.push(text.slice(start, i + 1).trim()); start = i + 1; } }
    else if (ch === ";" && depth === 0) { out.push(text.slice(start, i + 1).trim()); start = i + 1; }
  }
  if (text.slice(start).trim()) out.push(text.slice(start).trim());
  return out;
}

const themeValue = (css, name) => css.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, "m"))?.[1].trim();

test("every hand-written stylesheet is one @layer legacy block", async () => {
  const files = (await cssFiles()).filter((file) => path.relative(src, file) !== TAILWIND_ENTRY);
  assert.ok(files.length >= 20);
  for (const file of files) {
    const name = path.relative(src, file);
    const css = await readFile(file, "utf8");
    const statements = topLevel(css);
    const rest = statements.filter((statement) => !/^@import\s/.test(statement));
    assert.equal(rest.length, 1, `${name}: exactly one top-level block besides @import`);
    assert.match(rest[0], /^@layer legacy\s*\{/, `${name}: the block is @layer legacy`);
    assert.doesNotMatch(css, /@apply|@reference|@theme|@utility|@variant|@source|@tailwind|@plugin|@config|[^\w-]theme\(|--alpha\(|--spacing\(/, `${name}: no Tailwind syntax, or the Vite plugin would recompile the file`);
  }
});

test("the Tailwind entry declares the layer order, loads first and keeps the app's shadows and curves", async () => {
  const entry = (await readFile(path.join(src, TAILWIND_ENTRY), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(topLevel(entry)[0], "@layer theme, base, legacy, components, utilities;");
  assert.doesNotMatch(entry, /@import\s+["']\.{1,2}\//, "legacy stylesheets are never imported into the Tailwind entry");
  const main = await readFile(path.join(src, "main.jsx"), "utf8");
  assert.match(main, /^import "\.\/index\.css";/, "main.jsx imports the Tailwind entry before anything else");
  const styles = await readFile(path.join(src, "styles.css"), "utf8");
  for (const name of ["--shadow-xs", "--shadow-sm", "--shadow-md", "--shadow-lg", "--ease-out", "--ease-in-out", "--ease-drawer", "--ease-spring"]) {
    assert.ok(themeValue(styles, name), `${name} is defined in styles.css`);
    if (name.startsWith("--shadow-")) assert.equal(themeValue(entry, name), `var(${name})`, `${name}: the utility follows the app token at runtime`);
    else assert.equal(themeValue(entry, name), themeValue(styles, name), `${name} is the same in @theme and in :root`);
  }
});

// S07. Preflight resets what the hand-written CSS takes from the browser
// defaults; src/legacy-compat.css gives those defaults back inside `.legacy-ui`.
// It only works while every rule in it has zero specificity (a legacy rule in
// any file must keep winning) and stays scoped to `.legacy-ui`.
test("Preflight is in the base layer and the legacy compatibility sheet is scoped and has zero specificity", async () => {
  const entry = (await readFile(path.join(src, TAILWIND_ENTRY), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(entry, /@import\s+["']tailwindcss\/preflight\.css["']\s+layer\(base\);/, "Preflight is imported into the base layer");
  const main = await readFile(path.join(src, "main.jsx"), "utf8");
  assert.match(main, /^import "\.\/index\.css";\r?\nimport "\.\/legacy-compat\.css";/, "the compatibility sheet loads right after the Tailwind entry, before every other legacy stylesheet");
  const compat = (await readFile(path.join(src, "legacy-compat.css"), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
  const inner = compat.slice(compat.indexOf("{") + 1, compat.lastIndexOf("}"));
  const rules = [...inner.matchAll(/([^{}]+)\{[^{}]*\}/g)];
  assert.ok(rules.length >= 15);
  for (const [, selectorList] of rules) {
    for (const selector of topLevelCommas(selectorList)) {
      assert.ok(selector.startsWith(":where(.legacy-ui"), `${selector}: scoped to .legacy-ui inside :where()`);
      let depth = 0, end = -1;
      for (let i = 0; i < selector.length; i++) {
        if (selector[i] === "(") depth++;
        else if (selector[i] === ")" && --depth === 0) { end = i; break; }
      }
      assert.match(selector.slice(end + 1), /^(::[\w-]+)?$/, `${selector}: nothing but a pseudo-element outside :where()`);
    }
  }
});

// S08. shadcn/ui variables live in an unlayered :root of the Tailwind entry,
// mapped onto the app's tokens. They must never collide with a name a legacy
// stylesheet declares (an unlayered declaration beats every layer), there is
// no dark theme, the font stays Instrument Sans and `phone:`/`desktop:` follow
// the app's breakpoint.
test("the shadcn/ui theme maps onto the app's tokens, has no dark block and keeps the app's font and breakpoint", async () => {
  const entry = (await readFile(path.join(src, TAILWIND_ENTRY), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
  const root = entry.replace(/\/\*[\s\S]*?\*\//g, "").match(/^:root\s*\{([^}]*)\}/m)?.[1];
  assert.ok(root, "the Tailwind entry has a top-level :root block");
  const names = [...root.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]);
  for (const name of ["--background", "--foreground", "--card", "--popover", "--primary", "--secondary", "--muted", "--muted-foreground", "--accent", "--destructive", "--border", "--input", "--ring", "--radius", "--sidebar", "--sidebar-foreground", "--sidebar-primary", "--sidebar-accent", "--sidebar-border", "--sidebar-ring"]) {
    assert.ok(names.includes(name), `${name} is defined`);
  }
  const styles = await readFile(path.join(src, "styles.css"), "utf8");
  for (const [name, token] of [["--background", "--paper"], ["--foreground", "--ink-soft"], ["--card", "--paper-raised"], ["--primary", "--brand"], ["--secondary", "--surface-stage"], ["--muted-foreground", "--ink-muted"], ["--destructive", "--error"], ["--border", "--line"], ["--ring", "--brand-warm"]]) {
    assert.equal(themeValue(root, name), `var(${token})`, `${name} follows ${token}`);
    assert.ok(themeValue(styles, token), `${token} is an app token in styles.css`);
  }
  const legacy = (await cssFiles()).filter((file) => path.relative(src, file) !== TAILWIND_ENTRY);
  for (const file of legacy) {
    const css = (await readFile(file, "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const name of names) assert.doesNotMatch(css, new RegExp(`(^|[\\s;{])${name}\\s*:`), `${path.relative(src, file)} does not declare ${name}`);
  }
  assert.doesNotMatch(entry.replace(/\/\*[\s\S]*?\*\//g, ""), /^\s*\.dark\s*\{|prefers-color-scheme/m, "no dark theme");
  assert.equal(themeValue(entry, "--font-sans"), themeValue(styles, "font-family"), "--font-sans is the app's font stack");
  const { PHONE_QUERY } = await import("../src/hooks/useIsPhone.js");
  const width = PHONE_QUERY.match(/max-width:\s*(\d+)px/)[1];
  assert.match(entry, new RegExp(`@custom-variant phone \\(@media \\(width <= ${width}px\\)\\);`));
  assert.match(entry, new RegExp(`@custom-variant desktop \\(@media \\(width > ${width}px\\)\\);`));
});

function topLevelCommas(text) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
  }
  out.push(text.slice(start).trim());
  return out;
}
