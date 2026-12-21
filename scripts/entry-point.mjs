import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Whether the module whose `import.meta.url` is given is the script Node was
 * started with (`node scripts/x.mjs`), as opposed to being imported.
 *
 * Comparing `import.meta.url` with `file://${process.argv[1]}` breaks on
 * Windows (`file:///C:/…` against `C:\…`), on paths that need percent-encoding
 * (spaces, non-ASCII) and through symlinks or junctions, and a CLI that fails
 * this check exits 0 having done nothing. `import.meta.main` would fix it but
 * does not exist before Node 22.18, where it is `undefined` and fails the same
 * silent way.
 *
 * The loader puts the real path in `import.meta.url`, so argv[1] is compared
 * both as given (covers `--preserve-symlinks-main`, and an 8.3 short name,
 * which the loader keeps as typed) and through `realpathSync` (covers
 * symlinks and junctions). On Windows the comparison ignores case, which
 * covers a different drive-letter or folder case. The non-native realpath is
 * deliberate: the native one also expands short names and canonicalises case,
 * which the loader does not, so it would stop matching those.
 */
export function isEntryPoint(moduleUrl, argv1 = process.argv[1]) {
  if (typeof moduleUrl !== "string" || !argv1) return false;
  let modulePath;
  try { modulePath = fileURLToPath(moduleUrl); }
  catch { return false; }
  const same = (candidate) => process.platform === "win32"
    ? candidate.toLowerCase() === modulePath.toLowerCase()
    : candidate === modulePath;
  const resolved = path.resolve(argv1);
  if (same(resolved)) return true;
  try { return same(realpathSync(resolved)); }
  catch { return false; }
}
