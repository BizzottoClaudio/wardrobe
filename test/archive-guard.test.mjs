import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createServer as createTcpServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, it } from "node:test";
import { build, createServer, preview } from "vite";
import { archiveGuardApi } from "../scripts/archive-guard-api.mjs";
import { buildArchiveInventory, resolveArchiveFile } from "../scripts/archive-store.mjs";

const repoRoot = path.resolve(".");
const roots = new Set();
async function tempRoot(prefix = "wardrobe-guard-") {
  const dir = await mkdtemp(path.join(await realpath(tmpdir()), prefix));
  roots.add(dir);
  return dir;
}

async function unusedPort() {
  const socketServer = createTcpServer();
  await new Promise((resolve, reject) => {
    socketServer.once("error", reject);
    socketServer.listen(0, "127.0.0.1", resolve);
  });
  const { port } = socketServer.address();
  await new Promise((resolve) => socketServer.close(resolve));
  return port;
}

afterEach(async () => {
  await Promise.all([...roots].map((dir) => rm(dir, { recursive: true, force: true })));
  roots.clear();
});

async function start(server) {
  if (typeof server.listen === "function") await server.listen();
  else if (!server.httpServer.address()) {
    await new Promise((resolve, reject) => {
      server.httpServer.once("error", reject);
      server.httpServer.listen(resolve);
    });
  }
  const address = server.httpServer.address();
  return `http://127.0.0.1:${address.port}`;
}

it("keeps private control files outside the archive inventory and asset resolver", async () => {
  const root = await tempRoot();
  const dataDir = path.join(root, "data");
  for (const name of [".archive-control", ".local-backup", ".google-drive", ".cloudflare-r2"]) {
    await mkdir(path.join(dataDir, name), { recursive: true });
    await writeFile(path.join(dataDir, name, "private.json"), "inventory-private-marker");
  }
  const inventory = await buildArchiveInventory(dataDir);
  assert.deepEqual(inventory.files, []);
  await assert.rejects(resolveArchiveFile(dataDir, ".local-backup/private.json"), { status: 404 });
});

it("blocks private bytes through dev root, encoded, raw, /@fs/, and symlink paths", async () => {
  const root = await tempRoot("wardrobe-vite-dev-");
  const externalRoot = await tempRoot("wardrobe-vite-old-external-");
  const port = await unusedPort();
  const privateDir = path.join(root, "data", ".local-backup");
  const oldPrivateDir = path.join(root, "old-data", ".google-drive");
  const externalPrivateDir = path.join(externalRoot, ".google-drive");
  const publicDir = path.join(root, "public");
  await mkdir(privateDir, { recursive: true });
  await mkdir(oldPrivateDir, { recursive: true });
  await mkdir(externalPrivateDir, { recursive: true });
  await mkdir(path.join(publicDir, ".google-drive"), { recursive: true });
  await writeFile(path.join(privateDir, "connection.json"), "known-private-marker");
  await writeFile(path.join(oldPrivateDir, "connection.json"), "old-private-marker");
  await writeFile(path.join(externalPrivateDir, "connection.json"), "external-old-private-marker");
  await writeFile(path.join(publicDir, ".google-drive", "stale.json"), "direct-public-old-private-marker");
  await symlink(path.join(privateDir, "connection.json"), path.join(root, "public", "connection-alias.json"));
  await symlink(path.join(root, "data"), path.join(root, "public", "data-alias"));
  await symlink(path.join(oldPrivateDir, "connection.json"), path.join(publicDir, "old-root-connection.json"));
  await symlink(path.join(externalPrivateDir, "connection.json"), path.join(publicDir, "old-external-connection.json"));
  const server = await createServer({
    configFile: false,
    root,
    appType: "custom",
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    // No file watcher: these tests never edit files, and on Windows a watcher
    // closed while still starting leaves fs.watch handles that keep the
    // test process from exiting.
    server: { host: "127.0.0.1", port, strictPort: true, watch: null },
  });
  try {
    const base = await start(server);
    const fsPath = `/@fs/${path.join(privateDir, "connection.json").slice(1)}`;
    const targets = [
      "/data/.local-backup/connection.json",
      "/old-data/.google-drive/connection.json?raw",
      "/.google-drive/stale.json",
      "/data/%2Elocal-backup/connection.json?raw",
      "/data/.local-backup/connection.json?import&raw",
      fsPath,
      "/connection-alias.json?raw",
      "/old-root-connection.json?raw",
      "/old-external-connection.json?raw",
      "/data-alias/.local-backup/connection.json?raw",
      "/_ipx/f_webp/data/.local-backup/connection.json",
      "//connection-alias.json?raw",
    ];
    for (const target of targets) {
      const response = await fetch(`${base}${target}`, { redirect: "manual" });
      assert.notEqual(response.status, 200, `private URL was exposed: ${target}`);
      const body = await response.text();
      for (const marker of ["known-private-marker", "old-private-marker", "external-old-private-marker", "direct-public-old-private-marker"]) {
        assert.equal(body.includes(marker), false, `private bytes were exposed through ${target}`);
      }
    }
  } finally { await server.close(); }
});

it("protects a publicDir reached through an ancestor alias into a reserved state path", async () => {
  const root = await tempRoot("wardrobe-vite-ancestor-public-");
  const externalRoot = await tempRoot("wardrobe-vite-ancestor-state-");
  const port = await unusedPort();
  const reservedParent = path.join(externalRoot, ".google-drive");
  const publicTarget = path.join(reservedParent, "subdir");
  const publicAlias = path.join(root, "ancestor-alias");
  const publicDir = path.join(publicAlias, "subdir");
  await mkdir(publicTarget, { recursive: true });
  await writeFile(path.join(publicTarget, "connection.json"), "ancestor-alias-private-marker");
  await symlink(reservedParent, publicAlias);
  assert.equal((await stat(publicDir)).isDirectory(), true, "the publicDir leaf is a regular directory below an aliased ancestor");

  const env = { WARDROBE_DATA_DIR: "data-new" };
  const server = await createServer({
    configFile: false,
    root,
    publicDir,
    appType: "custom",
    plugins: [archiveGuardApi({ env })],
    // No file watcher: these tests never edit files, and on Windows a watcher
    // closed while still starting leaves fs.watch handles that keep the
    // test process from exiting.
    server: { host: "127.0.0.1", port, strictPort: true, watch: null },
  });
  try {
    const base = await start(server);
    const response = await fetch(`${base}/connection.json`, { redirect: "manual" });
    assert.notEqual(response.status, 200);
    assert.equal((await response.text()).includes("ancestor-alias-private-marker"), false);
  } finally { await server.close(); }

  await assert.rejects(build({
    configFile: false,
    root,
    publicDir,
    plugins: [archiveGuardApi({ env })],
    build: { outDir: "dist-ancestor-private", emptyOutDir: true },
  }), /cannot be stored under Vite publicDir or build.outDir/);
  await assert.rejects(readFile(path.join(root, "dist-ancestor-private", "connection.json")), { code: "ENOENT" });
});

it("blocks private bytes in preview and rejects public symlink copies during build", async () => {
  const root = await tempRoot("wardrobe-vite-preview-");
  const previewPort = await unusedPort();
  const privateDir = path.join(root, "data", ".local-backup");
  const oldPrivateDir = path.join(root, "old-data", ".google-drive");
  const externalRoot = await tempRoot("wardrobe-vite-preview-external-");
  const externalPrivateDir = path.join(externalRoot, ".google-drive");
  await mkdir(privateDir, { recursive: true });
  await mkdir(oldPrivateDir, { recursive: true });
  await mkdir(externalPrivateDir, { recursive: true });
  await mkdir(path.join(root, "public"), { recursive: true });
  await writeFile(path.join(root, "index.html"), "<!doctype html><html><body>ok</body></html>");
  await writeFile(path.join(privateDir, "connection.json"), "preview-private-marker");
  await writeFile(path.join(oldPrivateDir, "connection.json"), "preview-old-private-marker");
  await writeFile(path.join(externalPrivateDir, "connection.json"), "preview-external-old-private-marker");
  await build({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    build: { outDir: "dist", emptyOutDir: true },
  });
  const builtPrivateDir = path.join(root, "dist", ".google-drive");
  await mkdir(builtPrivateDir, { recursive: true });
  await writeFile(path.join(builtPrivateDir, "stale.json"), "preview-direct-output-private-marker");
  await symlink(path.join(oldPrivateDir, "connection.json"), path.join(root, "dist", "old-root-connection.json"));
  await symlink(path.join(externalPrivateDir, "connection.json"), path.join(root, "dist", "old-external-connection.json"));
  const server = await preview({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    preview: { host: "127.0.0.1", port: previewPort, strictPort: true },
  });
  try {
    const base = await start(server);
    const response = await fetch(`${base}/data/.local-backup/connection.json`);
    assert.notEqual(response.status, 200);
    assert.equal((await response.text()).includes("preview-private-marker"), false);
    for (const target of ["/.google-drive/stale.json", "/old-root-connection.json", "/old-external-connection.json"]) {
      const stale = await fetch(`${base}${target}`, { redirect: "manual" });
      assert.notEqual(stale.status, 200, `stale private output was served: ${target}`);
      const body = await stale.text();
      assert.equal(body.includes("preview-direct-output-private-marker"), false);
      assert.equal(body.includes("preview-old-private-marker"), false);
      assert.equal(body.includes("preview-external-old-private-marker"), false);
    }
  } finally { await server.close(); }

  const publicDir = path.join(root, "public");
  const publicPrivateDir = path.join(publicDir, ".google-drive");
  await mkdir(publicPrivateDir, { recursive: true });
  await writeFile(path.join(publicPrivateDir, "stale.json"), "old-public-private-marker");
  await assert.rejects(build({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    build: { outDir: "dist-stale-direct", emptyOutDir: true },
  }), /cannot be copied from publicDir/);
  await assert.rejects(readFile(path.join(root, "dist-stale-direct", ".google-drive", "stale.json")), { code: "ENOENT" });
  await rm(publicPrivateDir, { recursive: true, force: true });

  await symlink(path.join(oldPrivateDir, "connection.json"), path.join(publicDir, "old-root-connection.json"));
  await assert.rejects(build({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    build: { outDir: "dist-stale-root-alias", emptyOutDir: true },
  }), /private state .*publicDir/i);
  await assert.rejects(readFile(path.join(root, "dist-stale-root-alias", "old-root-connection.json")), { code: "ENOENT" });
  await rm(path.join(publicDir, "old-root-connection.json"), { force: true });

  await symlink(path.join(externalPrivateDir, "connection.json"), path.join(publicDir, "old-external-connection.json"));
  await assert.rejects(build({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    build: { outDir: "dist-stale-external-alias", emptyOutDir: true },
  }), /private state .*publicDir/i);
  await assert.rejects(readFile(path.join(root, "dist-stale-external-alias", "old-external-connection.json")), { code: "ENOENT" });
  await rm(path.join(publicDir, "old-external-connection.json"), { force: true });

  const externalDirectory = path.join(root, "external-assets");
  await mkdir(externalDirectory, { recursive: true });
  await symlink(privateDir, path.join(externalDirectory, "nested-private"));
  await symlink(externalDirectory, path.join(root, "public", "outer-assets"));
  await assert.rejects(build({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    build: { outDir: "dist", emptyOutDir: true },
  }), /private state .*publicDir/i);

  await rm(path.join(externalDirectory, "nested-private"), { force: true });
  await symlink(path.join(root, "public", "outer-assets"), path.join(externalDirectory, "cycle"));
  await assert.rejects(build({
    configFile: false,
    root,
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: "data" } })],
    build: { outDir: "dist", emptyOutDir: true },
  }), /cycle under publicDir/);
});

it("does not create private controls, recover journals, or change archive bytes during Vite build", async () => {
  const temporary = await tempRoot();
  const dataDir = path.join(temporary, "data");
  await mkdir(dataDir, { recursive: true });
  const archiveBytes = Buffer.from("{invalid-but-must-remain-unread-during-build\n");
  await writeFile(path.join(dataDir, "library.json"), archiveBytes);
  await build({
    configFile: false, envFile: false, root: repoRoot, logLevel: "silent",
    // vite.config.mjs is skipped, so repeat its `@/` alias for src/.
    resolve: { alias: { "@": path.join(repoRoot, "src") } },
    plugins: [archiveGuardApi({ env: { WARDROBE_DATA_DIR: dataDir } })],
    build: { outDir: path.join(temporary, "dist"), emptyOutDir: true },
  });
  assert.deepEqual(await readFile(path.join(dataDir, "library.json")), archiveBytes);
  await assert.rejects(lstat(path.join(dataDir, ".archive-control")), { code: "ENOENT" });
});
