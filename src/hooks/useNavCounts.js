import { useEffect, useState } from "react";
import { api } from "../api.js";

// What each sidebar count reads. Inspo counts what its page counts: pins and
// wishlist pieces together.
const SOURCES = {
  sheets: [["/api/cheat-sheets"], ([payload]) => payload?.sheets?.length],
  inspo: [["/api/inspo", "/api/wishlist"], ([pins, wishlist]) => (Array.isArray(pins) && Array.isArray(wishlist) ? pins.length + wishlist.length : undefined)],
  travel: [["/api/suitcases"], ([suitcases]) => (Array.isArray(suitcases) ? suitcases.length : undefined)],
};

const idle = (callback) => {
  if (typeof window === "undefined") return () => {};
  if (window.requestIdleCallback) {
    const id = window.requestIdleCallback(callback, { timeout: 2000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(callback, 200);
  return () => window.clearTimeout(id);
};

/**
 * The sidebar's counts of the pages whose records App does not hold (N1):
 * cheat sheets, Inspo and suitcases. Wardrobe and Outfits come from App's own
 * state. Read once the first screen is up, and again on every page change, so
 * a sheet made in the meantime is counted; the page on screen publishes its
 * own live count through <PageActions count>, which wins.
 *
 * Silent on failure: a missing count is drawn as no count, like a page whose
 * answer has not arrived yet.
 *
 * @param {{ enabled: boolean, generation: number|null, view: string }} options
 * @returns {{ sheets?: number, inspo?: number, travel?: number }}
 */
export function useNavCounts({ enabled, generation, view }) {
  const [state, setState] = useState({ generation: null, counts: {} });

  useEffect(() => {
    if (!enabled || !generation) return undefined;
    let cancelled = false;
    const cancelIdle = idle(() => {
      for (const [key, [paths, pick]] of Object.entries(SOURCES)) {
        Promise.all(paths.map((path) => api(path, { cache: "no-store" })))
          .then((payloads) => {
            const count = pick(payloads);
            if (cancelled || !Number.isInteger(count)) return;
            setState((current) => ({
              generation,
              counts: { ...(current.generation === generation ? current.counts : {}), [key]: count },
            }));
          })
          .catch(() => {});
      }
    });
    return () => { cancelled = true; cancelIdle(); };
  }, [enabled, generation, view]);

  // Counts of another archive are never shown.
  return state.generation === generation ? state.counts : {};
}
