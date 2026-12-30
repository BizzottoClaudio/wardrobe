// First screen of the app as a browser loads it: bytes, requests, times and memory.
//
//   node docs/screenshots/neumorphic/measure-client.mjs --url http://127.0.0.1:5512/ [options]
//
// Options:
//   --against <url>          a second build, measured in alternate loads with the first
//   --cold                   only the first visit
//   --runs N                 loads per case, the median is reported (default 5)
//   --device desktop,phone   (default both; phone = CPU 4x slower and a 20 Mbit/s, 40 ms link)
//   --view <name>            tab to open on (wardrobe, overview, inspo, travel; default wardrobe)
//   --dpr N                  device pixel ratio (default: 1 desktop, 3 phone)
//   --json <file>            also writes the numbers
//
// Cases: "cold" is a new browser profile, "warm" the reload that follows.
//   fcp        first contentful paint
//   ready      the page shows its content and every image in view is decoded
//   script     main-thread JavaScript until 5 s after navigation (1.5 s after ready, if later); task = all the main-thread work
//   longest, long    longest task and total of the tasks over 50 ms, until 5 s after navigation
//   js/css/img/api   KB received (0 = from the browser's cache)
// Env: CHROME_PATH.
import { writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i < 0 ? fallback : argv[i + 1]; };
const url = opt("url");
if (!url) { console.error("usage: node measure-client.mjs --url <url> [--runs N] [--device desktop,phone] [--view v] [--dpr N] [--json file]"); process.exit(2); }
const runs = Number(opt("runs", 5));
const urls = [url, opt("against")].filter(Boolean);
const view = opt("view", "wardrobe");

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const kind = ({ type, url: address }) => /\/api\//.test(address) && type !== "Image" ? "api" : { Script: "js", Stylesheet: "css", Image: "img", Font: "font", Document: "html" }[type] || "other";

async function load(page, go) {
  const requests = new Map();
  page.trace = requests;
  await go();
  const ready = await page.waitFor(() => {
    const content = document.querySelector(".gallery-item, .outfit-card, [data-slot=suitcase-list], .empty, [data-slot=empty]");
    if (!content) return 0;
    const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
    if ([...document.images].some((img) => inView(img) && !(img.complete && img.naturalWidth))) return 0;
    return window.__ready ||= performance.now();
  }, { timeout: 60_000, interval: 25 });
  await page.wait(1500);
  await page.waitFor(() => performance.now() > 5000);
  const tasks = await page.evaluate(() => window.__long);
  const { metrics } = await page.send("Performance.getMetrics");
  const m = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
  const fcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0);
  const out = { fcp, ready, longest: Math.max(0, ...tasks), long: tasks.reduce((sum, ms) => sum + ms, 0), script: m.ScriptDuration * 1000, task: m.TaskDuration * 1000, heapMB: m.JSHeapUsedSize / 1e6, requests: 0, js: 0, css: 0, img: 0, api: 0 };
  const seen = new Map();
  for (const r of requests.values()) {
    if (r.cached || r.bytes === undefined) continue;
    out.requests++;
    out[kind(r)] = (out[kind(r)] || 0) + r.bytes / 1000;
    if (kind(r) === "api") seen.set(`${r.method} ${new URL(r.url).pathname}`, (seen.get(`${r.method} ${new URL(r.url).pathname}`) || 0) + 1);
  }
  out.repeated = [...seen].filter(([, n]) => n > 1).map(([path, n]) => `${path} x${n}`);
  return out;
}

const browser = await launch();
const report = {};
try {
  for (const device of opt("device", "desktop,phone").split(",")) {
    const phone = device === "phone";
    const results = {};
    for (let run = 0; run < runs; run++) for (const target of run % 2 ? [...urls].reverse() : urls) {
      const side = urls.length > 1 ? "AB"[urls.indexOf(target)] : "";
      const save = (name, row) => (results[`${side}${name}`] ||= []).push(row);
      const page = await browser.newPage({ device, viewport: { deviceScaleFactor: Number(opt("dpr", phone ? 3 : 1)) } });
      page.on("Network.requestWillBeSent", ({ requestId, request, type }) => page.trace?.set(requestId, { url: request.url, method: request.method, type }));
      page.on("Network.requestServedFromCache", ({ requestId }) => { const r = page.trace?.get(requestId); if (r) r.cached = true; });
      page.on("Network.responseReceived", ({ requestId, response }) => { const r = page.trace?.get(requestId); if (r && (response.fromDiskCache || response.fromServiceWorker)) r.cached = true; });
      page.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => { const r = page.trace?.get(requestId); if (r) r.bytes = encodedDataLength; });
      await page.send("Performance.enable");
      await page.addInitScript((value) => { try { sessionStorage.setItem("wardrobe:view", value); } catch { /* blocked storage */ }
        window.__long = [];
        new PerformanceObserver((list) => { for (const { duration, startTime } of list.getEntries()) if (startTime < 5000) window.__long.push(duration); }).observe({ type: "longtask", buffered: true });
      }, view);
      if (phone) {
        await page.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await page.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 10e6 / 8 });
      }
      save("cold", await load(page, () => page.send("Page.navigate", { url: target })));
      if (!argv.includes("--cold")) save("warm", await load(page, async () => { const loaded = page.once("Page.loadEventFired"); await page.send("Page.reload"); await loaded; }));
      await page.close();
    }
    for (const [name, list] of Object.entries(results).sort()) {
      const row = { repeated: list[0].repeated };
      for (const key of ["fcp", "ready", "longest", "long", "script", "task", "heapMB", "requests", "js", "css", "img", "api"]) row[key] = Math.round(median(list.map((r) => r[key])) * 10) / 10;
      report[`${device}-${name}`] = row;
      console.log(`${device}-${name}`.padEnd(14), Object.entries(row).filter(([key]) => key !== "repeated").map(([key, value]) => `${key}=${value}`).join(" "), row.repeated.length ? `repeated: ${row.repeated.join(", ")}` : "");
    }
  }
} finally { await browser.close(); }
if (opt("json")) writeFileSync(opt("json"), JSON.stringify({ url, against: opt("against"), view, runs, at: new Date().toISOString(), report }, null, 2) + "\n");
