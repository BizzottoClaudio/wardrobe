import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

import { isEntryPoint } from "../scripts/entry-point.mjs";

const execFile = promisify(execFileCallback);
const helperUrl = pathToFileURL(path.resolve("scripts/entry-point.mjs")).href;

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "wardrobe entry point "));
  t.after(() => rm(root, { recursive: true, force: true }));
  const realDir = path.join(root, "real dir àè");
  await mkdir(realDir, { recursive: true });
  const script = path.join(realDir, "cli.mjs");
  await writeFile(script, `import { isEntryPoint } from ${JSON.stringify(helperUrl)};\nconsole.log(isEntryPoint(import.meta.url) ? "main" : "imported");\n`);
  const importer = path.join(root, "importer.mjs");
  await writeFile(importer, `import ${JSON.stringify(pathToFileURL(script).href)};\n`);
  return { root, realDir, script, importer };
}

// A CLI whose entry check fails exits 0 having done nothing, so these run a
// real child rather than only calling the function.
test("a script started directly sees itself as the entry point, even from a path with spaces and accents", async (t) => {
  const { script } = await fixture(t);
  assert.equal((await execFile(process.execPath, [script])).stdout.trim(), "main");
  const relative = path.relative(process.cwd(), script);
  assert.equal((await execFile(process.execPath, [relative])).stdout.trim(), "main");
});

test("a script reached through a directory link still sees itself as the entry point", async (t) => {
  const { root, realDir } = await fixture(t);
  const linked = path.join(root, "linked dir");
  await symlink(realDir, linked, process.platform === "win32" ? "junction" : "dir");
  assert.equal((await execFile(process.execPath, [path.join(linked, "cli.mjs")])).stdout.trim(), "main");
});

test("on Windows a different case of the same path is the same entry point", { skip: process.platform !== "win32" && "paths are case-sensitive here" }, async (t) => {
  const { script } = await fixture(t);
  // Only the folders: Node refuses an upper-case `.MJS` extension.
  const recased = path.join(path.dirname(script).toUpperCase(), path.basename(script));
  assert.equal((await execFile(process.execPath, [recased])).stdout.trim(), "main");
});

test("an imported script is not the entry point", async (t) => {
  const { importer } = await fixture(t);
  assert.equal((await execFile(process.execPath, [importer])).stdout.trim(), "imported");
});

test("isEntryPoint refuses missing or malformed inputs", () => {
  assert.equal(isEntryPoint(helperUrl, undefined), false);
  assert.equal(isEntryPoint(helperUrl, ""), false);
  assert.equal(isEntryPoint(undefined, "scripts/entry-point.mjs"), false);
  assert.equal(isEntryPoint("https://example.invalid/x.mjs", "x.mjs"), false);
  assert.equal(isEntryPoint(helperUrl, path.join(os.tmpdir(), "does-not-exist", "entry-point.mjs")), false);
  assert.equal(isEntryPoint(helperUrl, "scripts/entry-point.mjs"), true);
});
