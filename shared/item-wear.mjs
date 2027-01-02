// A single garment's "Wear today" (the item sheet's bottom bar).
//
// Today's wear checkmarks in browser-state.json hold outfit ids, and this key
// for a garment: the prefix keeps the two apart in one list, so archives and
// exports made before garments could be worn load unchanged. The server turns
// a checkmark with this key into an `item_worn` signal naming that garment
// (scripts/browser-state-api.mjs), and the wear log counts it once per garment
// per day (deriveWearStats in scripts/preferences.mjs).

export const ITEM_WEAR_KEY_PREFIX = "item:";

/** The checkmark key for wearing one garment today. */
export function itemWearKey(itemId) {
  return `${ITEM_WEAR_KEY_PREFIX}${itemId}`;
}

/** The garment a checkmark key names, or null when it is an outfit's. */
export function itemIdFromWearKey(key) {
  return typeof key === "string" && key.startsWith(ITEM_WEAR_KEY_PREFIX) ? key.slice(ITEM_WEAR_KEY_PREFIX.length) : null;
}
