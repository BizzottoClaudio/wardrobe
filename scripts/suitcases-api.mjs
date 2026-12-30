import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { atomicJson } from "./import-job-api.mjs";
import { isCatalogBusy, readFileWithRetry } from "./fs-durability.mjs";
import { createArchiveRequestHandler } from "./archive-coordinator.mjs";
import { SUITCASE_MAX_PIECES, SUITCASE_TITLE_LIMIT, SUITCASES_MAX } from "../shared/suitcases.mjs";

const API_ROOT = "/api/suitcases";
const MAX_BODY = 2 * 1024 * 1024;

const fail = (status, message) => Object.assign(new Error(message), { status });

function json(res, status, value) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(value));
}

/** The request's JSON object, refused when it holds anything but `allowed`. */
async function readBody(req, allowed) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw fail(413, "Request body too large");
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw fail(400, "Expected a JSON request body"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw fail(400, "Expected a JSON object");
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw fail(400, "Request contains unsupported fields");
  return value;
}

function cleanTitle(value) {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title || title.includes("\0")) throw fail(400, "Give the suitcase a title");
  if (title.length > SUITCASE_TITLE_LIMIT) throw fail(400, `The title can have at most ${SUITCASE_TITLE_LIMIT} characters`);
  return title;
}

// The archive validator's rule for an id (archive-store.mjs), not a stricter one:
// every piece the library accepts can be packed.
const isItemId = (value) => typeof value === "string" && value.length > 0 && value.length <= 512 && !/[\0\r\n]/.test(value);

function idList(value, label) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((id) => !isItemId(id))) throw fail(400, `${label} must be a list of wardrobe item ids`);
  return [...new Set(value)];
}

function decodeSegment(value) {
  try { return decodeURIComponent(value); }
  catch { throw fail(400, "Invalid address"); }
}

/**
 * Travel's suitcases (docs/travel-suitcases-plan.md): titles with a set of
 * wardrobe pieces, each packed or not. `data/suitcases.json` appears with the
 * first suitcase, never before, so an archive without any stays readable by
 * older builds.
 */
export function suitcasesApi(options = {}) {
  let dataDir;
  let file;
  let mutationQueue = Promise.resolve();
  const setting = (name, fallback = "") => options.env?.[name] || process.env[name] || fallback;

  const serialize = (operation) => {
    const next = mutationQueue.then(operation, operation);
    mutationQueue = next.catch(() => {});
    return next;
  };

  async function readCatalog(target) {
    let text;
    try { text = await readFileWithRetry(target, "utf8"); }
    catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
    let value = null;
    try { value = JSON.parse(text); } catch { /* reported below */ }
    // Never treated as empty: the next save would overwrite what is there.
    if (!Array.isArray(value)) throw fail(409, `${path.basename(target)} is damaged. Restore it from a backup.`);
    return value;
  }

  /** Runs `change(suitcase)` on one stored suitcase and saves it when it returns true. */
  const update = (id, change) => serialize(async () => {
    const suitcases = await readCatalog(file);
    const suitcase = suitcases.find((entry) => entry.id === id);
    if (!suitcase) throw fail(404, "This suitcase no longer exists");
    if (await change(suitcase)) await atomicJson(file, suitcases);
    return suitcase;
  });

  const create = (title) => serialize(async () => {
    const suitcases = await readCatalog(file);
    if (suitcases.length >= SUITCASES_MAX) throw fail(400, `You can keep at most ${SUITCASES_MAX} suitcases`);
    const now = new Date().toISOString();
    const suitcase = { id: randomUUID(), title, createdAt: now, updatedAt: now, pieces: [] };
    await mkdir(dataDir, { recursive: true });
    await atomicJson(file, [suitcase, ...suitcases]);
    return suitcase;
  });

  const remove = (id) => serialize(async () => {
    const suitcases = await readCatalog(file);
    const rest = suitcases.filter((entry) => entry.id !== id);
    if (rest.length === suitcases.length) throw fail(404, "This suitcase no longer exists");
    await atomicJson(file, rest);
  });

  const changePieces = (id, add, removed) => update(id, async (suitcase) => {
    const gone = new Set(removed);
    const kept = suitcase.pieces.filter((piece) => !gone.has(piece.itemId));
    const present = new Set(suitcase.pieces.map((piece) => piece.itemId));
    const added = add.filter((itemId) => !present.has(itemId) && !gone.has(itemId));
    if (!added.length && kept.length === suitcase.pieces.length) return false;
    if (added.length) {
      const known = new Set((await readCatalog(path.join(dataDir, "library.json"))).map((item) => item?.id));
      if (added.some((itemId) => !known.has(itemId))) throw fail(400, "A piece you picked is no longer in your wardrobe. Reload the page and try again.");
      if (kept.length + added.length > SUITCASE_MAX_PIECES) throw fail(400, `A suitcase can hold at most ${SUITCASE_MAX_PIECES} pieces`);
    }
    suitcase.pieces = [...kept, ...added.map((itemId) => ({ itemId, packed: false }))];
    suitcase.updatedAt = new Date().toISOString();
    return true;
  });

  // A tick is not an edit: `updatedAt` stays.
  const setPacked = (id, itemId, packed) => update(id, (suitcase) => {
    const piece = suitcase.pieces.find((entry) => entry.itemId === itemId);
    if (!piece) throw fail(404, "This piece is no longer in the suitcase");
    if (piece.packed === packed) return false;
    piece.packed = packed;
    return true;
  });

  async function route(req, res, segments) {
    const { method } = req;
    const notAllowed = () => json(res, 405, { error: "Method not allowed" });
    if (!segments.length) {
      if (method === "GET") {
        const suitcases = await readCatalog(file);
        return json(res, 200, suitcases.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
      }
      if (method === "POST") return json(res, 201, { suitcase: await create(cleanTitle((await readBody(req, ["title"])).title)) });
      return notAllowed();
    }
    const [id, collection, itemId, ...rest] = segments;
    if (collection === undefined) {
      if (method === "PATCH") {
        const title = cleanTitle((await readBody(req, ["title"])).title);
        const suitcase = await update(id, (entry) => {
          if (entry.title === title) return false;
          Object.assign(entry, { title, updatedAt: new Date().toISOString() });
          return true;
        });
        return json(res, 200, { suitcase });
      }
      if (method === "DELETE") {
        await remove(id);
        return json(res, 200, { deleted: true });
      }
      return notAllowed();
    }
    if (collection !== "pieces" || rest.length) return json(res, 404, { error: "Not found" });
    if (itemId === undefined) {
      if (method !== "POST") return notAllowed();
      const body = await readBody(req, ["add", "remove"]);
      return json(res, 200, { suitcase: await changePieces(id, idList(body.add, "add"), idList(body.remove, "remove")) });
    }
    if (method !== "PATCH") return notAllowed();
    const { packed } = await readBody(req, ["packed"]);
    if (typeof packed !== "boolean") throw fail(400, "packed must be true or false");
    await setPacked(id, itemId, packed);
    // The piece only: a full suitcase here could undo a newer tick on the client.
    return json(res, 200, { itemId, packed });
  }

  async function handler(req, res, next) {
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname !== API_ROOT && !pathname.startsWith(`${API_ROOT}/`)) return next();
    try {
      return await route(req, res, pathname.slice(API_ROOT.length).split("/").slice(1).map(decodeSegment));
    } catch (error) {
      const status = error.status || 500;
      // A busy catalog is the one 5xx whose message helps: it says to retry.
      return json(res, status, { error: status >= 500 && !isCatalogBusy(error) ? "Internal server error" : error.message });
    }
  }

  return {
    name: "wardrobe-suitcases-api",
    apply: "serve",
    configResolved(config) {
      dataDir = path.resolve(config.root, setting("WARDROBE_DATA_DIR", "data"));
      file = path.join(dataDir, "suitcases.json");
    },
    configureServer(server) { server.middlewares.use(createArchiveRequestHandler(dataDir, handler)); },
    configurePreviewServer(server) { server.middlewares.use(createArchiveRequestHandler(dataDir, handler)); },
  };
}
