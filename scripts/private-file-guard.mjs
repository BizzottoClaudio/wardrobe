import { lstat, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";

// Private control directories inside the data folder: the archive coordination
// state (`.archive-control`), the local backup working area (hard links of an export in progress,
// import staging) and what older versions left there for their cloud backups
// (OAuth and sync state). None is ever archive content, served statically or
// copied by a build.
const PRIVATE_DIRECTORY_COMPONENTS = Object.freeze([".archive-control", ".local-backup", ".google-drive", ".cloudflare-r2"]);

/** True for lexical or real filesystem paths containing any reserved private state directory name (guards, audits). */
export function hasPrivateControlPathComponent(value) {
  return path.resolve(value).split(path.sep).some((component) => PRIVATE_DIRECTORY_COMPONENTS.includes(component.toLowerCase()));
}

function inside(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

async function prospectiveRealPath(filePath) {
  let current = path.resolve(filePath);
  const suffix = [];
  while (true) {
    try { return path.resolve(await realpath(current), ...suffix); }
    catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      suffix.unshift(path.basename(current));
      current = parent;
    }
  }
}

export async function privatePathUnderStaticRoot(privateDir, publicDir, buildDir) {
  const [privatePath, publicPath, outputPath] = await Promise.all([
    prospectiveRealPath(privateDir),
    prospectiveRealPath(publicDir),
    prospectiveRealPath(buildDir),
  ]);
  return hasPrivateControlPathComponent(publicDir)
    || hasPrivateControlPathComponent(publicPath)
    || hasPrivateControlPathComponent(buildDir)
    || hasPrivateControlPathComponent(outputPath)
    || inside(publicPath, privatePath)
    || inside(outputPath, privatePath);
}

function decodePath(value) {
  let result = String(value || "");
  for (let count = 0; count < 3; count += 1) {
    try {
      const decoded = decodeURIComponent(result);
      if (decoded === result) break;
      result = decoded;
    } catch { return null; }
  }
  return result.replaceAll("\\", "/");
}

function privateDirectoryCandidates(urlPath, root, publicDir, buildDir) {
  const decoded = decodePath(urlPath);
  if (!decoded) return [];
  const candidates = [];
  const add = (value) => { if (value && path.isAbsolute(value)) candidates.push(path.normalize(value)); };

  const pathValue = decoded.split(/[?#]/, 1)[0];
  if (pathValue.startsWith("/@fs/")) {
    let absolute = pathValue.slice("/@fs/".length);
    if (!absolute.startsWith("/")) absolute = `/${absolute}`;
    add(absolute);
  }

  const relative = pathValue.replace(/^\/+/, "");
  if (relative && !relative.startsWith("@")) {
    add(path.resolve(root, relative));
    add(path.resolve(publicDir, relative));
    add(path.resolve(buildDir, relative));
  }

  // IPX URLs encode transforms before the source path. Try each possible
  // source suffix so a private file remains denied before the IPX plugin runs.
  if (relative.startsWith("_ipx/")) {
    const segments = relative.split("/").slice(1);
    for (let start = 0; start < segments.length; start += 1) {
      const suffix = segments.slice(start).join("/");
      if (!suffix) continue;
      add(path.resolve(root, suffix));
      add(path.resolve(publicDir, suffix));
      add(path.resolve(buildDir, suffix));
    }
  }

  return candidates;
}

async function resolvesInsidePrivate(candidate, privateDir, privateRealPath) {
  if (hasPrivateControlPathComponent(candidate)) return true;
  if (inside(privateDir, candidate) || inside(privateRealPath, candidate)) return true;
  try {
    const resolved = await realpath(candidate);
    return hasPrivateControlPathComponent(resolved) || inside(privateRealPath, resolved) || inside(privateDir, resolved);
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
    return false;
  }
}

/** Middleware mounted before Vite and application middleware. */
export function createPrivateFileGuard({ root, privateDir, publicDir = path.join(root, "public"), buildDir = path.join(root, "dist") } = {}) {
  const resolvedRoot = path.resolve(root || process.cwd());
  const resolvedPrivate = path.resolve(privateDir || path.join(resolvedRoot, "data", ".archive-control"));
  const resolvedPublic = path.resolve(publicDir);
  const resolvedBuild = path.resolve(buildDir);

  return async function privateFileGuard(req, res, next) {
    let pathname;
    try { pathname = new URL(req.url || "/", "http://localhost").pathname; }
    catch { return next(); }
  let privateRealPath = resolvedPrivate;
  try { privateRealPath = await realpath(resolvedPrivate); }
  catch { /* The private directory is intentionally absent until something is stored in it. */ }
  try {
    const candidates = privateDirectoryCandidates(pathname, resolvedRoot, resolvedPublic, resolvedBuild);
    // A protocol-relative-looking request can be reinterpreted as an authority
    // by URL parsers. Also evaluate it as a root-relative path before Vite does.
    const rawPath = String(req.url || "/").split("?", 1)[0];
    if (rawPath.startsWith("//")) candidates.push(...privateDirectoryCandidates(rawPath.slice(1), resolvedRoot, resolvedPublic, resolvedBuild));
      for (const candidate of candidates) {
        if (await resolvesInsidePrivate(candidate, resolvedPrivate, privateRealPath)) {
          res.statusCode = 404;
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end("Not found");
          return;
        }
      }
    } catch {
      // If path resolution fails, fail closed for any request mentioning the
      // private control directory name. This does not reveal whether it exists.
      if (decodePath(pathname)?.includes(path.basename(resolvedPrivate))) {
        res.statusCode = 404;
        res.setHeader("Cache-Control", "no-store");
        res.end("Not found");
        return;
      }
    }
    return next();
  };
}

export async function auditPublicSymlinks(publicDir, privateDir) {
  if (hasPrivateControlPathComponent(publicDir)) throw new Error("The private state cannot be copied from publicDir");
  let privateReal = privateDir;
  try { privateReal = await realpath(privateDir); } catch { /* nothing stored yet */ }
  let publicInfo;
  try { publicInfo = await lstat(publicDir); }
  catch (error) { if (error.code === "ENOENT") return; throw error; }
  if (publicInfo.isSymbolicLink()) throw new Error("The private state cannot be reached through publicDir");
  if (!publicInfo.isDirectory()) return;
  const scannedDirectories = new Set();
  async function walk(dir, ancestors = new Set()) {
    if (hasPrivateControlPathComponent(dir)) throw new Error("The private state cannot be copied from publicDir");
    const resolvedDirectory = await realpath(dir);
    if (hasPrivateControlPathComponent(resolvedDirectory)) throw new Error("The private state cannot be copied from publicDir");
    if (ancestors.has(resolvedDirectory)) throw new Error("Directory symlink cycle under publicDir");
    if (scannedDirectories.has(resolvedDirectory)) return;
    scannedDirectories.add(resolvedDirectory);
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(resolvedDirectory);
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      if (hasPrivateControlPathComponent(file)) throw new Error("The private state cannot be copied from publicDir");
      let resolvedEntry;
      try { resolvedEntry = await realpath(file); }
      catch (error) { if (error.code === "ENOENT") continue; throw error; }
      if (hasPrivateControlPathComponent(resolvedEntry)) throw new Error("The private state cannot be copied from publicDir");
      if (entry.isSymbolicLink()) {
        const target = resolvedEntry;
        if (hasPrivateControlPathComponent(target)
            || inside(privateDir, target) || inside(privateReal, target) || inside(target, privateDir) || inside(target, privateReal)) {
          throw new Error("The private state is linked from publicDir");
        }
        let targetInfo;
        try { targetInfo = await stat(file); }
        catch (error) { if (error.code === "ENOENT") continue; throw error; }
        if (targetInfo.isDirectory()) await walk(file, nextAncestors);
      } else if (entry.isDirectory()) await walk(file, nextAncestors);
    }
  }
  await walk(publicDir);
}
