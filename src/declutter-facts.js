// The facts Declutter shows beside the photo (R1 · B), and the session queue.
// Pure functions, so the wording and the order are tested without a browser.

// Dates are spelled in English like every other word of these sentences:
// "Since mar 2025" on an Italian machine would mix two languages in one line.
const DEFAULT_LOCALE = "en-US";

function validDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Whole calendar months from `from` to `to`; never negative. */
export function monthsBetween(from, to) {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return Math.max(0, months);
}

/** "1 year 9 months", "2 years", "5 months", "Under a month". */
export function durationLabel(months) {
  if (!months || months < 1) return "Under a month";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return [years ? plural(years, "year") : "", rest ? plural(rest, "month") : ""].filter(Boolean).join(" ");
}

/**
 * Since when the piece is in the wardrobe. An archive from before dates were
 * kept has none: that is said plainly instead of guessed.
 */
export function ownedFact(addedAt, { now = new Date(), locale = DEFAULT_LOCALE } = {}) {
  const date = validDate(addedAt);
  if (!date) return { value: "Added date unknown", detail: "", known: false };
  const month = date.toLocaleDateString(locale, { month: "short", year: "numeric" });
  return { value: `Since ${month}`, detail: durationLabel(monthsBetween(date, now)), known: true };
}

function shortDate(date, now, locale) {
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(locale, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** How many times it was worn, and when last. */
export function wornFact(wearCount, lastWornAt, { now = new Date(), locale = DEFAULT_LOCALE } = {}) {
  const count = Number.isFinite(wearCount) && wearCount > 0 ? Math.floor(wearCount) : 0;
  if (!count) return { value: "Never worn", detail: "" };
  const last = validDate(lastWornAt);
  return {
    value: count === 1 ? "Worn once" : `Worn ${count} times`,
    detail: last ? `Last on ${shortDate(last, now, locale)}` : "",
  };
}

/** The outfits it is in; an unnamed outfit still counts and still opens. */
export function outfitsFact(outfits = []) {
  const list = (Array.isArray(outfits) ? outfits : [])
    .filter((outfit) => outfit && typeof outfit.id === "string")
    .map((outfit) => ({ id: outfit.id, name: (outfit.name || "").trim() || "Untitled outfit" }));
  if (!list.length) return { value: "In no outfits", outfits: [] };
  return { value: `In ${list.length} ${list.length === 1 ? "outfit" : "outfits"}`, outfits: list };
}

/**
 * The review order for this session: the server's order, with the pieces put
 * off by "Decide later" moved to the end in the order they were put off, and
 * the ones decided on in this session gone (before the refreshed list drops
 * them). Nothing of this is stored: closing the panel starts from the
 * server's order again, and nothing is lost because nothing was decided.
 */
export function reviewQueue(candidates = [], { laterIds = [], decidedIds = new Set() } = {}) {
  const decided = decidedIds instanceof Set ? decidedIds : new Set(decidedIds);
  const live = candidates.filter((entry) => entry && !decided.has(entry.id));
  const later = new Set(laterIds);
  const byId = new Map(live.map((entry) => [entry.id, entry]));
  const putOff = [...new Set(laterIds)].map((id) => byId.get(id)).filter(Boolean);
  return [...live.filter((entry) => !later.has(entry.id)), ...putOff];
}

/** `id` goes to the end of the put-off list (again, if it was already there). */
export function putOff(laterIds = [], id) {
  return [...laterIds.filter((other) => other !== id), id];
}

/**
 * Where the session stands. `position` counts the pieces decided on plus the
 * ones already put off, so "Decide later" moves the count forward like a
 * decision does; `endOfQueue` is true once only put-off pieces are left.
 */
export function reviewProgress(queue, { laterIds = [], decidedCount = 0 } = {}) {
  const later = new Set(laterIds);
  const putOffCount = queue.filter((entry) => later.has(entry.id)).length;
  const total = decidedCount + queue.length;
  const endOfQueue = queue.length > 0 && putOffCount === queue.length;
  return {
    total,
    putOffCount,
    endOfQueue,
    position: queue.length ? Math.min(total, decidedCount + putOffCount + 1) : total,
  };
}

/** The single-letter shortcuts of the deck, by decision. */
export const DECK_SHORTCUTS = { k: "keep", s: "sell", d: "donate", l: "later" };

/**
 * The deck's decision for a keydown, or null. Only bare letters count, never
 * with a modifier, a repeat or while typing in a field.
 */
export function shortcutFor(event) {
  if (!event || event.defaultPrevented || event.repeat) return null;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const target = event.target;
  const tag = target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return null;
  return DECK_SHORTCUTS[String(event.key || "").toLowerCase()] || null;
}
