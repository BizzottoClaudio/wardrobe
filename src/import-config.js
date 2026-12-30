import { api } from "./api.js";

const CONFIG_API = "/api/import/config";
let pending = null;

/**
 * The import setup (provider, keys present, reference photos). Callers that ask
 * while a request is on its way share it; the next caller asks the server again.
 * After changing the setup, use a request of its own: a shared one may have left
 * before the change.
 */
export function loadImportConfig() {
  pending ??= api(CONFIG_API, { cache: "no-store" }).finally(() => { pending = null; });
  return pending;
}
