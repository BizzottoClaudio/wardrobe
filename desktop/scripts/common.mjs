/**
 * Shared constants and helpers for the desktop build scripts
 * (bundle-server, install-native, fetch-node, prepare, smoke-sidecar).
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DESKTOP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_ROOT = path.resolve(DESKTOP_DIR, "..");
export const TAURI_DIR = path.join(DESKTOP_DIR, "src-tauri");
export const RESOURCES_DIR = path.join(TAURI_DIR, "resources");
export const SERVER_RESOURCES_DIR = path.join(RESOURCES_DIR, "server");
export const WEB_RESOURCES_DIR = path.join(RESOURCES_DIR, "web");
export const BINARIES_DIR = path.join(TAURI_DIR, "binaries");
export const DOWNLOAD_CACHE_DIR = path.join(DESKTOP_DIR, ".cache");

/**
 * Packages that esbuild leaves out of server.cjs and that install-native
 * installs per target into resources/server/node_modules. `@img/*` are the
 * sharp platform packages, which npm pulls in as sharp's optional dependencies.
 */
export const NATIVE_PACKAGES = Object.freeze(["sharp", "onnxruntime-node", "@huggingface/transformers"]);
export const ESBUILD_EXTERNALS = Object.freeze(["sharp", "@img/*", "onnxruntime-node", "@huggingface/transformers"]);

/**
 * Dependencies the native packages declare but never load here: the browser
 * runtime of transformers and the two libraries its build already contains,
 * and what onnxruntime-node's install script downloads GPU binaries with.
 */
const UNUSED_DEPENDENCIES = Object.freeze({
  "@huggingface/transformers": ["onnxruntime-web", "@huggingface/jinja", "@huggingface/tokenizers"],
  "onnxruntime-node": ["adm-zip", "global-agent"],
});

/** Parts of the native packages for browsers, for building or for installing. */
const UNUSED_PATHS = Object.freeze({
  sharp: ["src", "install"],
  "onnxruntime-node": ["script"],
  "@huggingface/transformers": ["src", "types"],
});
/** The one file of transformers' dist/ that Node imports. */
const TRANSFORMERS_ENTRY = "transformers.node.mjs";
/** Type declarations, TypeScript sources, source maps and readmes. Licenses stay. */
const UNUSED_FILE = /(?:\.[cm]?ts|\.map|^readme\.md)$/i;

/** The two supported Rust target triples and what they mean for npm and nodejs.org. */
export const TARGETS = Object.freeze({
  "aarch64-apple-darwin": Object.freeze({ os: "darwin", cpu: "arm64", nodeDist: "darwin-arm64", archive: "tar.gz", exe: "" }),
  "x86_64-pc-windows-msvc": Object.freeze({ os: "win32", cpu: "x64", nodeDist: "win-x64", archive: "zip", exe: ".exe" }),
});

export function targetInfo(triple) {
  const info = TARGETS[triple];
  if (!info) throw new Error(`Unsupported target ${JSON.stringify(triple)}. Supported: ${Object.keys(TARGETS).join(", ")}`);
  return { triple, ...info };
}

/** The target triple of the machine running the script. */
export function hostTarget(platform = process.platform, arch = process.arch) {
  for (const [triple, info] of Object.entries(TARGETS)) {
    if (info.os === platform && info.cpu === arch) return triple;
  }
  throw new Error(`No desktop target for this host (${platform}-${arch}). Pass --target ${Object.keys(TARGETS).join(" | ")}.`);
}

/** `--target <triple>` from argv, else the host target. */
export function targetFromArgv(argv = process.argv.slice(2)) {
  const index = argv.indexOf("--target");
  if (index >= 0) {
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error("--target needs a value");
    return targetInfo(value);
  }
  const inline = argv.find((arg) => arg.startsWith("--target="));
  if (inline) return targetInfo(inline.slice("--target=".length));
  return targetInfo(hostTarget());
}

/** The pinned sidecar Node version from desktop/node-version.txt (without a leading v). */
export function readNodeVersion(file = path.join(DESKTOP_DIR, "node-version.txt")) {
  const version = readFileSync(file, "utf8").trim().replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`${file} must hold one version such as 24.11.1, got ${JSON.stringify(version)}`);
  return version;
}

/** The app version: the root package.json version (also what /api/health reports). */
export function readAppVersion(root = REPO_ROOT) {
  return JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
}

/** The sidecar binary path for a target, with the triple suffix Tauri's externalBin expects. */
export function nodeBinaryPath(triple) {
  return path.join(BINARIES_DIR, `node-${triple}${targetInfo(triple).exe}`);
}

/**
 * `{ name: version }` for the native packages, read from the root lockfile so
 * the sidecar ships exactly what `npm run dev` runs.
 */
export function nativeDependencyVersions(lock = JSON.parse(readFileSync(path.join(REPO_ROOT, "package-lock.json"), "utf8"))) {
  const out = {};
  for (const name of NATIVE_PACKAGES) {
    const version = lock?.packages?.[`node_modules/${name}`]?.version;
    if (!version) throw new Error(`${name} is not in the root package-lock.json. Run npm install at the repo root.`);
    out[name] = version;
  }
  return out;
}

/** The package.json written to resources/server. */
export function serverPackageJson({ appVersion, dependencies }) {
  return {
    name: "wardrobe-server",
    version: appVersion,
    private: true,
    description: "Wardrobe server bundle and its native modules, shipped inside the desktop app.",
    license: "MIT",
    main: "server.cjs",
    dependencies,
  };
}

/** Parses nodejs.org SHASUMS256.txt into a Map of file name → sha256 hex. */
export function parseShasums(text) {
  const sums = new Map();
  for (const line of String(text).split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+\*?(\S+)$/i.exec(line.trim());
    if (match) sums.set(match[2], match[1].toLowerCase());
  }
  return sums;
}

/** The nodejs.org archive for a version and target. */
export function nodeArchive(version, triple) {
  const info = targetInfo(triple);
  const base = `node-v${version}-${info.nodeDist}`;
  const file = `${base}.${info.archive}`;
  return {
    base,
    file,
    url: `https://nodejs.org/dist/v${version}/${file}`,
    shasumsUrl: `https://nodejs.org/dist/v${version}/SHASUMS256.txt`,
    // Path of the binary inside the archive.
    member: info.os === "win32" ? `${base}/node.exe` : `${base}/bin/node`,
  };
}

/**
 * What onnxruntime loads only for a GPU session (DirectML, and the shader
 * compiler of WebGPU). Background removal runs on the CPU, the default device
 * of `@huggingface/transformers` in Node: never set `device` to `dml`,
 * `webgpu`, `gpu` or `auto` without shipping these again.
 */
const GPU_RUNTIME_FILES = Object.freeze(["DirectML.dll", "dxcompiler.dll", "dxil.dll"]);

/** The package folders under `nodeModules` that NATIVE_PACKAGES can load, nested ones included. */
async function runtimePackages(nodeModules) {
  const found = new Set();
  const visit = async (name, from) => {
    // Node's lookup: the nearest node_modules on the way up.
    for (let dir = from; ; dir = path.dirname(dir)) {
      const folder = path.join(dir, "node_modules", name);
      if (path.basename(dir) !== "node_modules" && await exists(path.join(folder, "package.json"))) {
        if (found.has(folder)) return;
        found.add(folder);
        const { dependencies, optionalDependencies } = JSON.parse(await readFile(path.join(folder, "package.json"), "utf8"));
        for (const dependency of Object.keys({ ...dependencies, ...optionalDependencies })) {
          if (!UNUSED_DEPENDENCIES[name]?.includes(dependency)) await visit(dependency, folder);
        }
        return;
      }
      // Not installed: an optional dependency for another platform.
      if (dir === path.dirname(nodeModules)) return;
    }
  };
  for (const name of NATIVE_PACKAGES) {
    if (!await exists(path.join(nodeModules, name, "package.json"))) throw new Error(`${name} is not installed in ${nodeModules}`);
    await visit(name, path.dirname(nodeModules));
  }
  return found;
}

/**
 * Leaves in `nodeModules` only what the packaged server can load: the native
 * packages and their real dependencies, without the onnxruntime-node binaries
 * of every other platform and CPU, the GPU runtime of the target's own
 * (GPU_RUNTIME_FILES), and the files listed above. The smoke test then uses
 * each package, so a file removed by mistake fails the build.
 * Returns the removed binaries and packages, relative to nodeModules.
 */
export async function pruneNativeModules(nodeModules, triple) {
  const { os, cpu } = targetInfo(triple);
  const removed = [];
  const remove = async (relative) => {
    await rm(path.join(nodeModules, relative), { recursive: true, force: true });
    removed.push(relative.split(path.sep).join("/"));
  };
  const napi = path.join("onnxruntime-node", "bin", "napi-v6");
  for (const platformDir of await listDirs(path.join(nodeModules, napi))) {
    if (platformDir !== os) { await remove(path.join(napi, platformDir)); continue; }
    for (const cpuDir of await listDirs(path.join(nodeModules, napi, platformDir))) {
      if (cpuDir !== cpu) { await remove(path.join(napi, platformDir, cpuDir)); continue; }
      for (const file of GPU_RUNTIME_FILES) {
        const relative = path.join(napi, platformDir, cpuDir, file);
        if (await exists(path.join(nodeModules, relative))) await remove(relative);
      }
    }
  }
  const keep = await runtimePackages(nodeModules);
  for (const name of await listDirs(nodeModules)) {
    const names = name.startsWith("@") ? (await listDirs(path.join(nodeModules, name))).map((child) => path.join(name, child)) : [name];
    for (const item of names) if (!keep.has(path.join(nodeModules, item))) await remove(item);
  }
  for (const [name, paths] of Object.entries(UNUSED_PATHS)) {
    for (const item of paths) await rm(path.join(nodeModules, name, item), { recursive: true, force: true });
  }
  const dist = path.join(nodeModules, "@huggingface", "transformers", "dist");
  for (const file of await readdir(nodeModules, { withFileTypes: true, recursive: true })) {
    if (!file.isFile()) continue;
    if (UNUSED_FILE.test(file.name) || (file.parentPath === dist && file.name !== TRANSFORMERS_ENTRY)) await rm(path.join(file.parentPath, file.name));
  }
  return removed;
}

async function listDirs(dir) {
  try {
    return (await readdir(dir, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

export async function exists(file) {
  try { await stat(file); return true; } catch { return false; }
}

/** Total size in bytes of a file tree (symlinks are not followed). */
export async function treeSize(dir) {
  let total = 0;
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return 0; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await treeSize(full);
    else if (entry.isFile()) total += (await stat(full)).size;
  }
  return total;
}

export function formatBytes(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Runs a command, inheriting stdio. Rejects on a non-zero exit. */
export function run(command, args, { cwd = REPO_ROOT, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    // npm is npm.cmd on Windows, which needs a shell.
    const shell = process.platform === "win32" && /^(npm|npx)$/.test(command);
    const child = spawn(command, args, { cwd, env, stdio: "inherit", shell });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} failed (${signal || `exit ${code}`}) in ${cwd}`));
    });
  });
}

export function log(message) {
  process.stdout.write(`[desktop] ${message}\n`);
}

/** True when the module at `url` is the script node was started with. */
export function isMain(url) {
  if (!process.argv[1]) return false;
  const a = path.resolve(process.argv[1]);
  const b = fileURLToPath(url);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}
