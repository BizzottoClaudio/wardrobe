// Starts the Vite dev server of a checkout on a private port, data dir and
// caches, through vite.skin.config.mjs. Stays in the foreground (Ctrl+C stops it).
//
//   node docs/screenshots/neumorphic/serve.mjs --port 5504 --data <demoDir> [--root <checkout>] [--cache <dir>] [--dist <dir>]
//
// With --dist <dir> it serves a production build through the checkout's own
// scripts/server.mjs instead: the only way to see lazy chunks, the service worker
// and the cache headers as a user gets them.
//
// --root defaults to the current directory. Provider keys and WARDROBE_*
// overrides are removed from the child's environment, so nothing can call an AI
// provider even if the shell has them set; the
// checkout's `.env` is still read by the repo config (the bench worktrees have none).
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const port = opt("port");
const data = opt("data");
if (!port || !data) { console.error("usage: node serve.mjs --port <port> --data <dataDir> [--root <checkout>] [--cache <dir>] [--dist <dir>]"); process.exit(2); }
if ([4173, 5173, 5183, 5191, 5192].includes(Number(port))) { console.error(`port ${port} is reserved`); process.exit(2); }
const root = path.resolve(opt("root", process.cwd()));
const cache = path.resolve(opt("cache", path.join(tmpdir(), `wardrobe-bench-cache-${port}`)));
mkdirSync(cache, { recursive: true });

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/(_API_KEY(_TEST|_PROD)?|^AI_PROVIDER|^WARDROBE_|^OPENAI_|^GEMINI_|^OPENROUTER_|^MINIMAX_)/.test(name)));
Object.assign(env, {
  WARDROBE_DATA_DIR: path.resolve(data),
  WARDROBE_CACHE_DIR: cache,
  WARDROBE_VITE_ROOT: root,
  WARDROBE_VITE_CACHE: path.join(tmpdir(), `wardrobe-vite-${port}`),
});
const config = path.join(path.dirname(fileURLToPath(import.meta.url)), "vite.skin.config.mjs");
const dist = opt("dist");
const child = dist ? spawn(process.execPath, [path.join(root, "scripts", "server.mjs"), "--port", port, "--root", root, "--data-dir", path.resolve(data), "--cache-dir", cache, "--dist", path.resolve(dist), "--watch-stdin", "off"], { cwd: root, env, stdio: "inherit" })
  : spawn(process.execPath, [path.join(root, "node_modules", "vite", "bin", "vite.js"), "--config", config, "--host", "127.0.0.1", "--port", port, "--strictPort"], { cwd: root, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
