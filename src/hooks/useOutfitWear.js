import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";

/**
 * When each outfit was last worn, from GET /api/preferences/wear (byOutfit,
 * derived from the wear log in scripts/preferences.mjs).
 *
 * `known` stays false until the log has answered, and after a failure: an
 * unanswered request must not read as "Never worn". Refetched whenever the
 * archive changes and after a wear is logged (refresh).
 */
export function useOutfitWear(archiveGeneration) {
  const [byOutfit, setByOutfit] = useState(null);
  // Only the newest request may write: a slow answer for the previous archive
  // must not overwrite the current one.
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const request = ++latest.current;
    return api("/api/preferences/wear", { cache: "no-store" })
      .then((profile) => {
        if (request === latest.current) setByOutfit(profile?.byOutfit && typeof profile.byOutfit === "object" ? profile.byOutfit : null);
      })
      .catch(() => {
        if (request === latest.current) setByOutfit(null);
      });
  }, []);

  useEffect(() => {
    refresh();
    return () => { latest.current += 1; };
  }, [refresh, archiveGeneration]);

  return {
    known: byOutfit !== null,
    lastWornAt: useCallback((id) => byOutfit?.[id]?.lastWornAt || null, [byOutfit]),
    refresh,
  };
}
