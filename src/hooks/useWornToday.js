import { useCallback, useMemo, useRef, useState } from "react";
import { updateWornTodayMembership, useBrowserState } from "../browser-state.js";
import { itemWearKey } from "../../shared/item-wear.mjs";

/** Local midnight, so "today" means the user's today and not UTC's. */
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Today's checkmarks, and a way to add one. The wear signal is history; browser
 * state keeps today's cross-browser checkmarks: outfit ids, and `item:<id>` for
 * a single garment (shared/item-wear.mjs).
 */
function useTodayCheckmarks() {
  const [error, setError] = useState("");
  const browserState = useBrowserState();
  const pending = useRef(new Set());
  const worn = useMemo(() => browserState.state?.wornToday.day === today()
    ? new Set(browserState.state.wornToday.ids)
    : new Set(), [browserState.state?.wornToday]);

  // Resolves true once this call logged the wear, false otherwise (never rejects).
  const check = useCallback(async (key, signal) => {
    if (!browserState.ready || pending.current.has(key)) return false;
    if (browserState.state?.wornToday.day === today() && browserState.state.wornToday.ids.includes(key)) return false;
    pending.current.add(key);
    setError("");
    try {
      await updateWornTodayMembership(key, today(), true, signal);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      pending.current.delete(key);
    }
  }, [browserState.ready, browserState.state]);

  return { worn, check, error: error || browserState.error?.message || "", ready: browserState.ready };
}

/** "Wore it" on an outfit. */
export function useWornToday() {
  const { worn, check, error, ready } = useTodayCheckmarks();
  const logWear = useCallback(
    (outfit) => (outfit?.itemIds?.length ? check(outfit.id, { itemIds: outfit.itemIds, name: outfit.name }) : Promise.resolve(false)),
    [check],
  );
  return {
    isWornToday: useCallback((id) => worn.has(id), [worn]),
    logWear,
    error,
    ready,
  };
}

/**
 * "Wear today" on one garment. Like "Wore it", there is no undo: the wear is
 * history the moment it is logged, and the button then reads "Worn today".
 *
 * A piece also counts as worn today when an outfit it is in was logged today
 * (`outfitIds`: the outfits that contain it), so the sheet never offers to log
 * a wear the log already has — the server would count it once anyway.
 */
export function useItemWornToday() {
  const { worn, check, error, ready } = useTodayCheckmarks();
  const logItemWear = useCallback(
    (item) => (item?.id ? check(itemWearKey(item.id), { name: item.name }) : Promise.resolve(false)),
    [check],
  );
  const isItemWornToday = useCallback(
    (itemId, outfitIds = []) => worn.has(itemWearKey(itemId)) || outfitIds.some((id) => worn.has(id)),
    [worn],
  );
  return { isItemWornToday, logItemWear, error, ready };
}
