// Minimal Chrome DevTools Protocol driver, zero dependencies (Node >= 22:
// global WebSocket and fetch). Launches the installed Chrome headless with its
// own temporary profile and drives isolated browser contexts through one
// browser-level WebSocket in "flat" session mode.
//
//   const browser = await launch();                 // CHROME_PATH overrides the path
//   const page = await browser.newPage({ device: "phone" });
//   await page.goto("http://127.0.0.1:5504/");
//   await page.click(page.button("Overview"));
//   writeFileSync("x.png", await page.screenshot());
//   await page.close(); await browser.close();
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const DEFAULT_CHROME = {
  win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  linux: "/usr/bin/google-chrome",
}[process.platform];

export const DEVICES = {
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, touch: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, touch: true },
  // A desktop window made narrow, above the 860px phone breakpoint (--device narrow).
  narrow: { width: 1000, height: 760, deviceScaleFactor: 1, mobile: false, touch: false },
};

// Media emulation per capture mode. `contrast` is prefers-contrast: more.
export const MODES = {
  contrast: [{ name: "prefers-contrast", value: "more" }],
  "forced-colors": [{ name: "forced-colors", value: "active" }],
  "reduced-transparency": [{ name: "prefers-reduced-transparency", value: "reduce" }],
  "reduced-motion": [{ name: "prefers-reduced-motion", value: "reduce" }],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Every Chrome still open, by profile folder. Whatever ends the process (an error, a
// signal, process.exit) stops them and removes the folders; only a hard kill cannot.
const open = new Map();
let watching = false;
function watchExit() {
  if (watching) return;
  watching = true;
  process.on("exit", () => {
    for (const [profile, proc] of open) {
      if (process.platform === "win32" && proc.exitCode === null) spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      else proc.kill("SIGKILL");
      if (!removeProfile(profile)) removeLater(profile);
    }
  });
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.once(signal, () => process.exit(code));
}

function removeProfile(profile) {
  try { rmSync(profile, { recursive: true, force: true }); open.delete(profile); return true; } catch { return false; }
}

// Windows keeps the files of a killed Chrome locked for some seconds, and an exit handler
// cannot wait: a detached process tries again for up to a minute.
function removeLater(profile) {
  const script = `const { rmSync } = require("node:fs"); let left = 120;
    (function again() { try { rmSync(process.argv[1], { recursive: true, force: true }); } catch { if (left--) setTimeout(again, 500); } })();`;
  spawn(process.execPath, ["-e", script, profile], { detached: true, stdio: "ignore", windowsHide: true, cwd: tmpdir() }).unref();
}

export async function launch({ chromePath = process.env.CHROME_PATH || DEFAULT_CHROME, headless = true, args = [] } = {}) {
  if (!chromePath || !existsSync(chromePath)) throw new Error(`Chrome not found at ${chromePath}; set CHROME_PATH`);
  const profile = mkdtempSync(path.join(tmpdir(), "wardrobe-cdp-"));
  const proc = spawn(chromePath, [
    ...(headless ? ["--headless=new"] : []),
    "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync",
    "--disable-background-networking", "--disable-component-update", "--disable-default-apps",
    "--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb", "--font-render-hinting=none",
    // Several pages at once: the ones behind would be drawn once a second.
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    "--disable-features=Translate,MediaRouter,OptimizationHints,CalculateNativeWinOcclusion",
    ...args, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  open.set(profile, proc);
  watchExit();
  const wsUrl = await new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error("Chrome did not open its DevTools port in 20s")), 20_000);
    proc.stderr.on("data", (chunk) => {
      buffer += chunk;
      const match = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error(`Chrome exited with ${code}: ${buffer.slice(-500)}`)); });
  });
  const browser = new Browser(proc, profile);
  await browser.connect(wsUrl);
  return browser;
}

class Browser {
  constructor(proc, profile) {
    this.proc = proc; this.profile = profile;
    this.nextId = 1; this.pending = new Map(); this.sessions = new Map();
  }

  async connect(url) {
    this.ws = new WebSocket(url);
    await new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = () => reject(new Error("CDP WebSocket failed")); });
    // Without this a call sent to a Chrome that has gone would wait for ever, close() included.
    this.ws.onclose = () => {
      this.gone = true;
      for (const { reject, method } of this.pending.values()) reject(new Error(`${method}: Chrome closed the connection`));
      this.pending.clear();
    };
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id) {
        const waiter = this.pending.get(msg.id);
        if (!waiter) return;
        this.pending.delete(msg.id);
        if (msg.error) waiter.reject(new Error(`${waiter.method}: ${msg.error.message}`)); else waiter.resolve(msg.result);
      } else {
        const session = this.sessions.get(msg.sessionId);
        if (session) session.emit(msg.method, msg.params);
      }
    };
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      if (this.gone) { reject(new Error(`${method}: Chrome closed the connection`)); return; }
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  /** A page in a fresh, isolated browser context (own storage, cookies, cache). */
  async newPage({ device = "desktop", media = [], viewport } = {}) {
    const { browserContextId } = await this.send("Target.createBrowserContext", { disposeOnDetach: true });
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this, sessionId, targetId, browserContextId);
    this.sessions.set(sessionId, page);
    await page.init({ ...(DEVICES[device] || DEVICES.desktop), ...viewport }, media);
    return page;
  }

  async close() {
    try { await this.send("Browser.close"); } catch { /* already gone */ }
    if (this.proc.exitCode === null) await Promise.race([new Promise((resolve) => this.proc.once("exit", resolve)), sleep(3000)]);
    if (this.proc.exitCode === null) this.proc.kill();
    for (let i = 0; i < 10 && !removeProfile(this.profile); i++) await sleep(300);
    // Still locked (a busy machine): the exit handler above takes over.
  }
}

class Page {
  constructor(browser, sessionId, targetId, contextId) {
    Object.assign(this, { browser, sessionId, targetId, contextId });
    this.listeners = new Map();
    this.inflight = new Map();
    this.lastNetwork = Date.now();
    this.routes = [];
    this.blocked = [];
    this.log = [];
  }

  send(method, params) { return this.browser.send(method, params, this.sessionId); }

  on(method, fn) { (this.listeners.get(method) || this.listeners.set(method, []).get(method)).push(fn); }
  once(method, predicate = () => true, timeout = 30_000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { off(); reject(new Error(`timeout waiting for ${method}`)); }, timeout);
      const fn = (params) => { if (predicate(params)) { clearTimeout(timer); off(); resolve(params); } };
      const off = () => { const list = this.listeners.get(method) || []; list.splice(list.indexOf(fn), 1); };
      this.on(method, fn);
    });
  }
  emit(method, params) { for (const fn of [...(this.listeners.get(method) || [])]) fn(params); }

  async init(device, media) {
    this.device = device;
    this.on("Network.requestWillBeSent", ({ requestId, type }) => { if (type !== "EventSource" && type !== "WebSocket") { this.inflight.set(requestId, 1); this.lastNetwork = Date.now(); } });
    const done = ({ requestId }) => { this.inflight.delete(requestId); this.lastNetwork = Date.now(); };
    this.on("Network.loadingFinished", done);
    this.on("Network.loadingFailed", done);
    this.on("Runtime.exceptionThrown", ({ exceptionDetails }) => this.log.push(`exception: ${exceptionDetails.exception?.description || exceptionDetails.text}`.split("\n")[0]));
    this.on("Fetch.requestPaused", (event) => this.onPaused(event).catch((error) => this.log.push(`route error: ${error.message}`)));
    await Promise.all([this.send("Page.enable"), this.send("Network.enable"), this.send("Runtime.enable")]);
    await this.send("Emulation.setDeviceMetricsOverride", { width: device.width, height: device.height, deviceScaleFactor: device.deviceScaleFactor, mobile: device.mobile });
    if (device.touch) await this.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await this.emulateMedia(media);
  }

  /** features: [{ name, value }] or a mode name from MODES. */
  async emulateMedia(features = []) {
    const list = typeof features === "string" ? MODES[features] : features;
    if (!list) throw new Error(`unknown media mode ${features}`);
    await this.send("Emulation.setEmulatedMedia", { media: "", features: list });
  }

  async addInitScript(fn, ...args) {
    const source = typeof fn === "function" ? `(${fn})(...${JSON.stringify(args)})` : fn;
    await this.send("Page.addScriptToEvaluateOnNewDocument", { source });
  }

  // --- request interception -------------------------------------------------
  // route({ match: /regexp on URL/, method?, stage: "Request"|"Response", handle })
  //   Request stage: handle({ url, method, postData }) -> { status, json } | { status, body, contentType } | null (continue)
  //   Response stage: handle({ url, method, status, json }) -> patched json | null (continue)
  // blockWrites: every non-GET /api/ request that no route answers is refused with 409.
  // images: a Map shared by many pages: each archive image is asked of the server once
  // (the server reads them one at a time, and twenty pages would queue behind it).
  async setRoutes(routes, { blockWrites = true, allowWrites = [], images = null } = {}) {
    this.routes = routes; this.blockWrites = blockWrites; this.allowWrites = allowWrites; this.images = images;
    await this.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/*", requestStage: "Request" }, { urlPattern: "*/api/*", requestStage: "Response" }] });
  }

  async onPaused({ requestId, request, responseStatusCode, responseHeaders }) {
    const atResponse = responseStatusCode !== undefined;
    const route = this.routes.find((r) => (r.stage || "Request") === (atResponse ? "Response" : "Request") && r.match.test(request.url) && (!r.method || r.method === request.method));
    if (!atResponse) {
      if (route) {
        const reply = await route.handle({ url: request.url, method: request.method, postData: request.postData });
        if (reply) return this.fulfill(requestId, reply);
      }
      const writing = request.method !== "GET" && request.method !== "HEAD" && new URL(request.url).pathname.startsWith("/api/");
      if (writing && this.blockWrites && !this.allowWrites.some((re) => re.test(request.url))) {
        this.blocked.push(`${request.method} ${new URL(request.url).pathname}`);
        return this.fulfill(requestId, { status: 409, json: { error: "Blocked by the neumorphic test bench (read-only capture)", code: "capture_read_only" } });
      }
      if (this.images && request.method === "GET" && /\/api\/([\w-]+\/)?(library|assets)\//.test(request.url)) {
        if (!this.images.has(request.url)) this.images.set(request.url, fetch(request.url).then(async (r) => (r.ok ? { contentType: r.headers.get("content-type"), body: Buffer.from(await r.arrayBuffer()) } : null)).catch(() => null));
        const image = await this.images.get(request.url);
        if (image) return this.fulfill(requestId, image);
        this.images.delete(request.url);
      }
      return this.send("Fetch.continueRequest", { requestId });
    }
    if (route && responseStatusCode < 300) {
      const { body, base64Encoded } = await this.send("Fetch.getResponseBody", { requestId });
      let json = null;
      try { json = JSON.parse(base64Encoded ? Buffer.from(body, "base64").toString("utf8") : body); } catch { /* not JSON */ }
      const patched = await route.handle({ url: request.url, method: request.method, status: responseStatusCode, json });
      if (patched) return this.fulfill(requestId, { status: responseStatusCode, json: patched, headers: responseHeaders });
    }
    return this.send("Fetch.continueResponse", { requestId });
  }

  fulfill(requestId, { status = 200, json, body, contentType, headers }) {
    const payload = json !== undefined ? JSON.stringify(json) : body ?? "";
    const type = json !== undefined ? "application/json; charset=utf-8" : contentType || "text/plain";
    const kept = (headers || []).filter(({ name }) => !/^(content-length|content-type|content-encoding|transfer-encoding)$/i.test(name));
    return this.send("Fetch.fulfillRequest", {
      requestId, responseCode: status,
      responseHeaders: [...kept, { name: "Content-Type", value: type }, { name: "Cache-Control", value: "no-store" }],
      body: Buffer.from(payload).toString("base64"),
    });
  }

  // --- navigation and waiting -----------------------------------------------
  async goto(url, { idle = 500, timeout = 30_000 } = {}) {
    // Awaited together: a load that times out while the navigation hangs, or after it failed,
    // is an error of this page for the caller to catch, not an unhandled one that ends the run.
    await Promise.all([
      this.once("Page.loadEventFired", () => true, timeout).catch(() => { throw new Error(`${url} did not load in ${Math.round(timeout / 1000)}s`); }),
      this.send("Page.navigate", { url }).then(({ errorText }) => { if (errorText) throw new Error(`navigate ${url}: ${errorText}`); }),
    ]);
    await this.networkIdle({ idle, timeout });
  }

  async networkIdle({ idle = 500, timeout = 20_000 } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (this.inflight.size === 0 && Date.now() - this.lastNetwork >= idle) return;
      await sleep(50);
    }
    // Long-polling or a slow request: carry on rather than fail the surface.
  }

  wait(ms) { return sleep(ms); }

  /** Network idle, the DOM size unchanged twice in a row, images in view decoded. */
  async settled({ timeout = 12_000 } = {}) {
    const start = Date.now();
    let last = -1, same = 0;
    while (Date.now() - start < timeout) {
      await this.networkIdle({ idle: 300, timeout: Math.max(1000, timeout - (Date.now() - start)) });
      const { count, pending } = await this.evaluate(() => {
        const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
        return { count: document.getElementsByTagName("*").length, pending: [...document.images].filter((img) => inView(img) && !img.complete).length };
      });
      same = count === last && !pending ? same + 1 : 0;
      last = count;
      if (same >= 2) return;
      await sleep(250);
    }
  }

  async evaluate(fn, ...args) {
    const expression = typeof fn === "function" ? `(${fn})(...${JSON.stringify(args)})` : fn;
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(`evaluate: ${exceptionDetails.exception?.description || exceptionDetails.text}`.split("\n")[0]);
    return result.value;
  }

  /** Polls a page-side predicate (function or expression) until it is truthy. */
  async waitFor(fn, { timeout = 10_000, interval = 100, args = [] } = {}) {
    const start = Date.now();
    let last;
    while (Date.now() - start < timeout) {
      try { last = await this.evaluate(fn, ...args); if (last) return last; } catch (error) { last = error; }
      await sleep(interval);
    }
    throw new Error(`waitFor timed out: ${String(fn).slice(0, 120)}`);
  }

  // --- locating ---------------------------------------------------------------
  // A locator is { css, text?, exact?, label? }: the first VISIBLE element that
  // matches `css` and whose accessible name (aria-label, else text, else title)
  // equals `text` (exact) or contains/matches it.
  button(text, exact = true) { return { css: "button, [role=button], a[role=menuitem], [role=menuitem]", text, exact }; }
  tab(text) { return { css: "[role=tab]", text, exact: true }; }
  css(css, text, exact = false) { return { css, text, exact }; }

  async locate(locator, { timeout = 8000 } = {}) {
    try { return await this.waitFor(findInPage, { timeout, args: [serialize(locator)] }); }
    catch { throw new Error(`not found: ${locator.css}${locator.text != null ? ` named ${locator.text instanceof RegExp ? locator.text : JSON.stringify(locator.text)}` : ""}`); }
  }

  async exists(locator) { return Boolean(await this.evaluate(findInPage, serialize(locator))); }

  /** Real mouse click in the element's centre (scrolled into view first). */
  async click(locator, { timeout } = {}) {
    const box = await this.locate(typeof locator === "string" ? { css: locator } : locator, { timeout });
    await this.mouse(box.x, box.y);
  }

  async mouse(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }

  async hover(locator) {
    const box = await this.locate(typeof locator === "string" ? { css: locator } : locator);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y });
  }

  /** element.click() from script: for inputs hidden behind custom checkboxes. */
  async jsClick(locator) {
    await this.locate(typeof locator === "string" ? { css: locator } : locator);
    await this.evaluate(() => { window.__benchFound?.click(); });
  }

  async focus(locator) {
    await this.locate(typeof locator === "string" ? { css: locator } : locator);
    await this.evaluate(() => window.__benchFound?.focus({ focusVisible: true }));
  }

  async press(key) {
    const codes = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, " ": 32 };
    const base = { key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: codes[key] || key.toUpperCase().charCodeAt(0) };
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key.length === 1 ? { text: key } : {}) });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  }

  async type(text) { await this.send("Input.insertText", { text }); }

  async scrollIntoView(css) { await this.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: "center" }), css); }

  async screenshot({ format = "png", quality } = {}) {
    const { data } = await this.send("Page.captureScreenshot", { format, ...(quality ? { quality } : {}), captureBeyondViewport: false });
    return Buffer.from(data, "base64");
  }

  async close() {
    this.browser.sessions.delete(this.sessionId);
    try { await this.browser.send("Target.disposeBrowserContext", { browserContextId: this.contextId }); } catch { /* gone */ }
  }
}

function serialize(locator) {
  const text = locator.text;
  return { ...locator, text: text instanceof RegExp ? { re: text.source, flags: text.flags } : text };
}

// Runs in the page. Returns the centre of the first visible match, or null;
// leaves the element in window.__benchFound for jsClick/focus.
function findInPage(loc) {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") return false;
    return el.checkVisibility ? el.checkVisibility({ opacityProperty: false, visibilityProperty: true }) : true;
  };
  const name = (el) => (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || "").replace(/\s+/g, " ").trim();
  const matches = (el) => {
    if (loc.text == null) return true;
    const n = name(el);
    if (typeof loc.text === "object") return new RegExp(loc.text.re, loc.text.flags).test(n);
    return loc.exact ? n === loc.text : n.includes(loc.text);
  };
  for (const el of document.querySelectorAll(loc.css)) {
    if (!visible(el) || !matches(el)) continue;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect();
    window.__benchFound = el;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return null;
}
