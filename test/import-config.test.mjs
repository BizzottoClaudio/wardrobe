import assert from "node:assert/strict";
import test from "node:test";
import { loadImportConfig } from "../src/import-config.js";

test("callers share the import config request in flight, and the next one asks again", async (t) => {
  const answers = [];
  t.mock.method(globalThis, "fetch", (url, options) => new Promise((resolve) => {
    assert.equal(url, "/api/import/config");
    assert.equal(options.cache, "no-store");
    answers.push((value, ok = true) => resolve({ ok, json: async () => value }));
  }));

  const first = loadImportConfig();
  const second = loadImportConfig();
  assert.equal(answers.length, 1);
  answers[0]({ ready: false });
  assert.deepEqual(await Promise.all([first, second]), [{ ready: false }, { ready: false }]);

  const later = loadImportConfig();
  assert.equal(answers.length, 2, "a finished request is not reused");
  answers[1]({ error: "busy" }, false);
  await assert.rejects(later, /busy/);

  const afterError = loadImportConfig();
  assert.equal(answers.length, 3, "a failed request is not reused");
  answers[2]({ ready: true });
  assert.deepEqual(await afterError, { ready: true });
});
