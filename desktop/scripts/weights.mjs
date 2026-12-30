#!/usr/bin/env node
/**
 * Weighs what Wardrobe builds and installs: the web build, the root
 * dependencies, the desktop resources, the app binary and the installer.
 * It only reads; a part that has not been built is reported as null.
 *
 *   node desktop/scripts/weights.mjs [--out <file.json>] [--compare <before.json>]
 *
 * Build first what you want weighed: `npm run build`, `npm run prepare:app`
 * and `npm run tauri build` (in desktop/).
 */
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { REPO_ROOT, SERVER_RESOURCES_DIR, TAURI_DIR, WEB_RESOURCES_DIR, exists, hostTarget, isMain, nodeBinaryPath, treeSize } from "./common.mjs";

async function filesUnder(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  return entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));
}

async function fileSize(file) {
  return (await exists(file)) ? (await stat(file)).size : null;
}

/** Raw, gzip and brotli bytes of a list of text files. */
async function compressed(files) {
  const total = { files: files.length, raw: 0, gzip: 0, brotli: 0 };
  for (const file of files) {
    const bytes = await readFile(file);
    total.raw += bytes.length;
    total.gzip += gzipSync(bytes, { level: 9 }).length;
    total.brotli += brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  }
  return total;
}

/** The scripts and styles index.html asks for before any lazy chunk. */
export function initialAssets(html) {
  const urls = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    if (tag.startsWith("<link") && !/rel="(?:stylesheet|modulepreload)"/.test(tag)) continue;
    const url = /(?:src|href)="(\/[^"]+\.(?:js|css))"/.exec(tag)?.[1];
    if (url) urls.push(url);
  }
  return [...new Set(urls)];
}

async function webWeights(dist) {
  if (!await exists(path.join(dist, "index.html"))) return null;
  const files = await filesUnder(dist);
  const initial = initialAssets(await readFile(path.join(dist, "index.html"), "utf8")).map((url) => path.join(dist, url));
  const ofType = (list, extension) => list.filter((file) => file.endsWith(extension));
  return {
    total: await treeSize(dist),
    files: files.length,
    initialJs: await compressed(ofType(initial, ".js")),
    initialCss: await compressed(ofType(initial, ".css")),
    allJs: await compressed(ofType(files, ".js")),
    allCss: await compressed(ofType(files, ".css")),
    seasons: await treeSize(path.join(dist, "seasons")),
  };
}

/** Size and package count of a full and of a production-only install. */
async function dependencyWeights(root) {
  const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
  const bytes = new Map();
  await Promise.all((await filesUnder(path.join(root, "node_modules"))).map(async (file) => {
    const relative = path.relative(root, file).split(path.sep).join("/");
    // The innermost package that holds the file: nested node_modules are entries of their own.
    const location = /^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/.exec(relative)?.[0];
    if (!location) return;
    const { size } = await stat(file);
    bytes.set(location, (bytes.get(location) ?? 0) + size);
  }));
  const out = { all: { packages: 0, bytes: 0 }, production: { packages: 0, bytes: 0 } };
  for (const [location, size] of bytes) {
    const entry = lock.packages[location];
    if (!entry) continue;
    for (const group of entry.dev ? [out.all] : [out.all, out.production]) {
      group.packages += 1;
      group.bytes += size;
    }
  }
  return out;
}

async function desktopWeights() {
  const modules = path.join(SERVER_RESOURCES_DIR, "node_modules");
  const packages = {};
  if (await exists(modules)) {
    for (const name of await readdir(modules)) {
      if (name.startsWith(".")) continue;
      const names = name.startsWith("@") ? (await readdir(path.join(modules, name))).map((child) => `${name}/${child}`) : [name];
      for (const item of names) packages[item] = await treeSize(path.join(modules, item));
    }
  }
  const release = path.join(TAURI_DIR, "target", "release");
  const installers = (await filesUnder(path.join(release, "bundle"))).filter((file) => /(?:-setup\.exe|\.dmg)$/.test(file));
  return {
    web: await exists(WEB_RESOURCES_DIR) ? await treeSize(WEB_RESOURCES_DIR) : null,
    server: await exists(modules) ? await treeSize(SERVER_RESOURCES_DIR) : null,
    serverFiles: (await filesUnder(SERVER_RESOURCES_DIR)).length,
    serverBundle: await fileSize(path.join(SERVER_RESOURCES_DIR, "server.cjs")),
    serverBundleMap: await fileSize(path.join(SERVER_RESOURCES_DIR, "server.cjs.map")),
    nodeModules: await exists(modules) ? await treeSize(modules) : null,
    packages: Object.fromEntries(Object.entries(packages).sort((a, b) => b[1] - a[1])),
    node: await fileSize(nodeBinaryPath(hostTarget())),
    app: await fileSize(path.join(release, process.platform === "win32" ? "wardrobe-desktop.exe" : "wardrobe-desktop")),
    installers: Object.fromEntries(await Promise.all(installers.map(async (file) => [path.basename(file), await fileSize(file)]))),
  };
}

function flatten(value, prefix = "", out = {}) {
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) flatten(child, prefix ? `${prefix} › ${key}` : key, out);
  } else out[prefix] = value;
  return out;
}

function show(key, value) {
  if (value === null || value === undefined) return "-";
  return /(?:files|packages|serverFiles)$/.test(key) ? String(value) : `${(value / 1024).toFixed(1)} KiB`;
}

export async function weigh() {
  const [web, dependencies, desktop] = await Promise.all([
    webWeights(path.join(REPO_ROOT, "dist")), dependencyWeights(REPO_ROOT), desktopWeights(),
  ]);
  return { web, dependencies, desktop };
}

if (isMain(import.meta.url)) {
  const option = (name) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : undefined; };
  const now = await weigh();
  if (option("--out")) await writeFile(option("--out"), `${JSON.stringify(now, null, 2)}\n`);
  const after = flatten(now);
  const before = option("--compare") ? flatten(JSON.parse(await readFile(option("--compare"), "utf8"))) : null;
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after)])) {
    if (!before) { console.log(`${key}\t${show(key, after[key])}`); continue; }
    if (before[key] === after[key]) continue;
    const change = before[key] && after[key] != null ? `${((after[key] / before[key] - 1) * 100).toFixed(1)}%` : "";
    console.log(`${key}\t${show(key, before[key])}\t${show(key, after[key])}\t${change}`);
  }
}
