// On Windows a rename fails with EPERM/EACCES/EBUSY while any other handle
// (a request reading the file, the Vite watcher, an antivirus) has the source,
// the destination or a file inside a renamed folder open. Every rename in the
// server code goes through scripts/fs-durability.mjs, which rides that out;
// this guard keeps a plain fs rename from coming back unnoticed.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCANNED = ["scripts", "shared"];

// Files allowed to call fs rename directly, and why.
const ALLOWED = new Map([
  ["scripts/fs-durability.mjs", "the retrying helpers themselves"],
  ["shared/wardrobe-library.mjs", "stale-lock quarantine: each rename is verified immediately before it, so it must not be retried blindly; a busy folder is retried by the acquire loop"],
]);

const FS_MODULE = /^(?:node:)?fs(?:\/promises)?$/;

/** The plain fs rename uses in `source`, as short descriptions (empty when there are none). */
function plainRenameUses(source) {
  const found = [];
  const namespaces = [];
  const importPattern = /import\s+([^;]*?)\s+from\s+["']([^"']+)["']/gs;
  for (const match of source.matchAll(importPattern)) {
    if (!FS_MODULE.test(match[2])) continue;
    const clause = match[1];
    const named = clause.match(/\{([^}]*)\}/s);
    if (named) {
      for (const specifier of named[1].split(",")) {
        const imported = specifier.trim().split(/\s+as\s+/)[0];
        if (imported === "rename" || imported === "renameSync") found.push(`imports ${imported} from ${match[2]}`);
      }
    }
    const bare = clause.replace(/\{[^}]*\}/s, "").split(",").map((part) => part.trim()).filter(Boolean);
    for (const part of bare) namespaces.push(part.replace(/^\*\s+as\s+/, ""));
  }
  for (const name of new Set(["fs", "fsp", "fsPromises", ...namespaces])) {
    const call = new RegExp(`\\b${name}\\.(?:promises\\.)?rename(?:Sync)?\\s*\\(`, "g");
    for (const match of source.matchAll(call)) found.push(`calls ${match[0].replace(/\s*\($/, "")}`);
  }
  if (/\bpromises\.rename\s*\(/.test(source) && !found.some((use) => use.includes("promises.rename"))) found.push("calls promises.rename");
  return found;
}

async function moduleFiles(directory) {
  const files = [];
  for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) { if (entry.name !== "node_modules") files.push(...await moduleFiles(relative)); }
    else if (/\.(?:mjs|js|cjs)$/.test(entry.name)) files.push(relative);
  }
  return files;
}

test("the rename guard recognises every way of reaching fs rename", () => {
  assert.deepEqual(plainRenameUses(`import { rm, rename } from "node:fs/promises";`), ["imports rename from node:fs/promises"]);
  assert.deepEqual(plainRenameUses(`import {\n  mkdir,\n  rename as move,\n} from "fs/promises";`), ["imports rename from fs/promises"]);
  assert.deepEqual(plainRenameUses(`import { renameSync } from "node:fs";`), ["imports renameSync from node:fs"]);
  assert.deepEqual(plainRenameUses(`import * as disk from "node:fs/promises";\nawait disk.rename(a, b);`), ["calls disk.rename"]);
  assert.deepEqual(plainRenameUses(`import fs from "node:fs";\nfs.promises.rename(a, b);`), ["calls fs.promises.rename"]);
  assert.deepEqual(plainRenameUses(`import { promises } from "node:fs";\nawait promises.rename(a, b);`), ["calls promises.rename"]);
  assert.deepEqual(plainRenameUses(`import { renameWithRetry } from "./fs-durability.mjs";\nawait renameWithRetry(a, b); // rename(a, b)`), []);
  assert.deepEqual(plainRenameUses(`const renamed = items.map((item) => item.rename);`), []);
});

test("server code renames only through the Windows-safe helpers", async () => {
  const offenders = [];
  for (const directory of SCANNED) {
    for (const file of await moduleFiles(directory)) {
      if (ALLOWED.has(file)) continue;
      const uses = plainRenameUses(await readFile(path.join(root, file), "utf8"));
      if (uses.length) offenders.push(`${file}: ${uses.join(", ")}`);
    }
  }
  assert.deepEqual(offenders, [], "use renameWithRetry (catalog writes) or renameRetryingRaw (everything else) from scripts/fs-durability.mjs");
});

test("every allowed file still exists and still needs its exception", async () => {
  for (const file of ALLOWED.keys()) {
    const uses = plainRenameUses(await readFile(path.join(root, file), "utf8"));
    assert.ok(uses.length, `${file} no longer renames directly: drop it from ALLOWED`);
  }
});
