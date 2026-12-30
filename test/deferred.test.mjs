import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { deferred, whenLoaded } from "../src/deferred.js";

const tick = () => new Promise((resolve) => setImmediate(resolve));
function chunk(name) {
  const requests = [];
  const component = deferred(() => new Promise((resolve, reject) => requests.push({ arrive: () => resolve({ [name]: () => name }), fail: () => reject(new Error("offline")) })), name);
  return { component, requests };
}

test("the action waits for the code, then runs at once from the second time on", async () => {
  const { component, requests } = chunk("View");
  const done = [];
  assert.equal(component({}), null);
  whenLoaded(component, () => done.push(1));
  assert.deepEqual(done, []);
  requests[0].arrive();
  await tick();
  assert.deepEqual(done, [1]);
  whenLoaded(component, () => done.push(2));
  assert.deepEqual(done, [1, 2], "synchronous once loaded");
  assert.equal(requests.length, 1);
  assert.equal(typeof component({}).type, "function");
});

test("only the last choice opens, whatever order the files arrive in", async () => {
  const slow = chunk("Slow"), quick = chunk("Quick");
  const opened = [];
  whenLoaded(slow.component, () => opened.push("slow"));
  whenLoaded(quick.component, () => opened.push("quick"));
  quick.requests[0].arrive();
  await tick();
  slow.requests[0].arrive();
  await tick();
  assert.deepEqual(opened, ["quick"]);

  const late = chunk("Late");
  whenLoaded(late.component, () => opened.push("late"));
  whenLoaded(null, () => opened.push("wardrobe"));
  late.requests[0].arrive();
  await tick();
  assert.deepEqual(opened, ["quick", "wardrobe"], "a view that is always loaded counts as a choice too");
});

test("a file that cannot be had changes nothing, and the next click asks again", async () => {
  const { component, requests } = chunk("View");
  const done = [];
  whenLoaded(component, () => done.push(1));
  requests[0].fail();
  await tick();
  assert.deepEqual(done, []);
  whenLoaded(component, () => done.push(2));
  assert.equal(requests.length, 2);
  requests[1].arrive();
  await tick();
  assert.deepEqual(done, [2]);
});

test("the stylesheets of the deferred views are all in feature-styles.js", async () => {
  // One left out would arrive with its view, after styles.css, and win ties it must lose.
  const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
  const styles = (file, code) => [...code.matchAll(/^import "(\.[^"]+\.css)";/gm)].map(([, target]) => path.resolve(path.dirname(file), target));
  const read = async (file) => styles(file, await readFile(file, "utf8"));
  const listed = new Set(await read(path.join(src, "feature-styles.js")));
  const outside = /^(main\.jsx|.*entry\.jsx|prototypes[\\/].*)$/;
  for (const name of (await readdir(src, { recursive: true })).filter((file) => /\.jsx?$/.test(file) && !outside.test(file))) {
    const file = path.join(src, name);
    for (const target of await read(file)) assert.ok(listed.has(target), `${name} imports ${path.basename(target)}`);
  }
});
