import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Broom, MagicWand, Palette, Plus } from "@phosphor-icons/react";
import { WardrobeImportFlow } from "./import-flow.jsx";
import { api } from "./api.js";
import { loadImportConfig } from "./import-config.js";
import { buildOutfitIndex } from "../shared/outfit-index.mjs";
import { Mirror } from "./mirror.jsx";
import { GalleryItem } from "./gallery-item.jsx";
import { deferred, preloadWhenIdle, whenLoaded } from "./deferred.js";
import { SEASONS, itemMatchesPalette } from "../shared/color-seasons.mjs";
import { WARDROBE_TYPES as TYPES, TYPE_MAP } from "./categories.js";
import { PageShell } from "./components/PageShell.jsx";
import { PageStatus } from "./components/PageStatus.jsx";
import { WardrobeToolbar } from "./wardrobe-toolbar.jsx";
import { DEFAULT_WARDROBE_SORT, availableWardrobeSorts, browseWardrobe, buildWardrobeIndex, resolveWardrobeSort } from "../shared/wardrobe-browse.mjs";
import { BottomNav } from "./components/BottomNav.jsx";
import { MobileCompactBar, MobileHeadRow, MobileMoreMenu, useMobileHeaderScroll } from "./components/MobileHeader.jsx";
import { useChromeScroll } from "./hooks/useChromeScroll.js";
import "./components/mobile-chrome.css";
import { RESUME_KEY as ONBOARDING_RESUME_KEY, SWITCHED_KEY as PROVIDER_SWITCHED_KEY } from "./onboarding-keys.js";
import { resolveOutfitPieces } from "../shared/wardrobe-model.mjs";
import { ensureBrowserStateReady, refreshBrowserState, updateBrowserState, useBrowserState } from "./browser-state.js";
import { SettingsModal, SettingsPanel } from "./settings-modal.jsx";
import { AppShell } from "./components/AppShell.jsx";
import { AppSidebar } from "./components/AppSidebar.jsx";
import { PageHeader } from "./components/PageHeader.jsx";
import { AiModeBadge } from "./components/AiModeBadge.jsx";
import { PageActionButtons, PageActions, PageActionsProvider, usePageActionsRegistry } from "./components/page-actions.jsx";
import { SectionTabs, sectionTabId } from "./components/SectionTabs.jsx";
import { useNavCounts } from "./hooks/useNavCounts.js";
import { useIsPhone } from "./hooks/useIsPhone.js";
import { WARDROBE_VIEWS, normalizeView, pageLabel, phoneTabOf, plusAction } from "./navigation.js";

// Everything that is not on the first screen, each in its own chunk.
// Outfits and Cheat sheets, and Wardrobe › Pieces (N1).
const Overview = deferred(() => import("./overview.jsx"), "Overview");
const WardrobePieces = deferred(() => import("./overview.jsx"), "WardrobePieces");
const Inspo = deferred(() => import("./inspo.jsx"), "Inspo");
const Travel = deferred(() => import("./travel.jsx"), "Travel");
const ItemViewer = deferred(() => import("./item-editor.jsx"), "ItemViewer");
// The garment sheet's "Add to outfit": the outfit composer, opened over the wardrobe.
const OutfitComposer = deferred(() => import("./outfits.jsx"), "OutfitPicker");
const ColorProfileModal = deferred(() => import("./color-profile.jsx"), "ColorProfileModal");
const DeclutterPanel = deferred(() => import("./declutter.jsx"), "DeclutterPanel");
const Onboarding = deferred(() => import("./onboarding.jsx"), "Onboarding");
// The code of each page (navigation.js); Wardrobe is in the first chunk.
const VIEWS = { outfits: Overview, sheets: Overview, inspo: Inspo, travel: Travel };
const DEFERRED = [ItemViewer, Overview, WardrobePieces, Inspo, Travel, SettingsPanel, ColorProfileModal, DeclutterPanel, Onboarding, OutfitComposer];

const EMPTY_OUTFIT_INDEX = { outfits: {}, byItem: {} };

// The page you are on, for this browser tab only: a phone that reloads the page
// after a screen lock comes back to it. A tab stored before N1 holds
// "overview", which opens Outfits.
const VIEW_KEY = "wardrobe:view";
function storedView() {
  try {
    return normalizeView(sessionStorage.getItem(VIEW_KEY));
  } catch { return "wardrobe"; }
}

/**
 * The scroll-driven phone chrome: the large title fading into the compact bar,
 * the bottom nav contracting and the relocated action row hiding as you
 * scroll. All no-ops above 860px. Rendered under the archive key, so its
 * effects restart with the nodes they write to.
 */
function ChromeScroll({ title, barRef, largeRef, navRef, actionsRef }) {
  useMobileHeaderScroll(title, { barRef, largeRef });
  useChromeScroll(navRef, actionsRef);
  return null;
}

/** The code of the tab this page opens on: main.jsx waits for it before the first render. */
export const preloadStoredView = () => VIEWS[storedView()]?.preload().catch(() => {
  try { sessionStorage.removeItem(VIEW_KEY); } catch { /* private mode */ }
});

export function App() {
  const [view, showView] = useState(storedView);
  const setView = useCallback((next) => whenLoaded(VIEWS[next], () => showView(next)), []);
  const barRef = useRef(null);
  const largeRef = useRef(null);
  const bottomNavRef = useRef(null);
  const topActionsRef = useRef(null);
  const [items, setItems] = useState([]);
  // Wardrobe's own views (N1): "gallery" to browse, "pieces" to tidy up.
  const [wardrobeView, setWardrobeView] = useState("gallery");
  const [piecesSelectionCount, setPiecesSelectionCount] = useState(0);
  const [pageActions, publishPageActions] = usePageActionsRegistry();
  const isPhone = useIsPhone();
  const importActivateRef = useRef(null);
  const mirrorOpenRef = useRef(null);
  const [activeType, setActiveType] = useState("all");
  // Wardrobe's search and sort (G1), shared by Gallery and Pieces like the
  // category: switching view keeps all three. Kept for the session, as the
  // category always was; nothing is stored.
  const [wardrobeQuery, setWardrobeQuery] = useState("");
  const [wardrobeSort, setWardrobeSort] = useState(DEFAULT_WARDROBE_SORT);
  const [selectedId, setSelectedId] = useState(null);
  // The card the viewer should grow out of. The element itself, not its
  // coordinates — opening the viewer reflows the page behind it, so the rect is
  // read later, once that has settled. See useExpandOrigin.
  const [openedFrom, setOpenedFrom] = useState(null);
  // Which variant the card was showing when it was tapped, so a peeked variant
  // is the one the sheet opens on. Null means "whatever the item's default is".
  const [openedVariantId, setOpenedVariantId] = useState(null);
  // Stable, so memo(GalleryItem) can skip every card whose `selected` did not change.
  const openItem = useCallback((id, element, variantId = null) => {
    whenLoaded(ItemViewer, () => {
      setOpenedFrom(element);
      setOpenedVariantId(variantId);
      setSelectedId(id);
    });
  }, []);
  const [loading, setLoading] = useState(true);
  const [loadedArchiveGeneration, setLoadedArchiveGeneration] = useState(null);
  const [error, setError] = useState("");
  const [colorProfile, setColorProfile] = useState(null);
  const browserStateSnapshot = useBrowserState();
  const browserState = browserStateSnapshot.state;
  const [showColorQuiz, setShowColorQuiz] = useState(false);
  const [onlyMatches, setOnlyMatches] = useState(false);
  const [aiSetup, setAiSetup] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // Which Settings tab is open ("ai" | "local" | "appearance"), or null when Settings is closed.
  const [settingsTab, setSettingsTab] = useState(null);
  const [settingsReturnToWizard, setSettingsReturnToWizard] = useState(false);
  const [archiveMaintenanceActive, setArchiveMaintenanceActive] = useState(false);
  const [showInspoImporter, setShowInspoImporter] = useState(false);
  // Which saved outfits use each piece. Lives here rather than in the Outfits
  // page because the wardrobe grid is the surface that asks the question, and
  // that view must not have to mount Outfits (or wait on the full outfit list)
  // to answer it. Refetched on every page change so an outfit built in the
  // meantime is reflected, in the grid and in the sidebar's count.
  const [outfitIndex, setOutfitIndex] = useState(EMPTY_OUTFIT_INDEX);
  const [openOutfitId, setOpenOutfitId] = useState(null);
  // Pieces triaged out of the wardrobe. Held apart from `items` so that every
  // existing consumer of `items` keeps meaning "the wardrobe you dress from"
  // without a single call site having to learn about status.
  const [retiredItems, setRetiredItems] = useState([]);
  const [wear, setWear] = useState(null);
  const [showDeclutter, setShowDeclutter] = useState(false);
  // A new outfit started from a garment's sheet: { itemId, variantId }, or null.
  const [composeFrom, setComposeFrom] = useState(null);
  const observedArchiveGeneration = useRef(null);
  const initialArchiveLoadStarted = useRef(false);
  const currentArchiveGeneration = useRef(browserState?.archiveGeneration ?? 0);
  currentArchiveGeneration.current = browserState?.archiveGeneration ?? 0;
  // Learning which generation the page opened on is not an archive change: the
  // key of the archive's subtree moves only from the second one on.
  const archiveGeneration = browserState?.archiveGeneration ?? null;
  const openedArchiveGeneration = useRef(null);
  openedArchiveGeneration.current ??= archiveGeneration;
  const archiveKey = archiveGeneration === openedArchiveGeneration.current ? "opened" : archiveGeneration;
  const archiveReady = browserStateSnapshot.status === "ready" && !loading && !archiveMaintenanceActive
    && loadedArchiveGeneration === (browserState?.archiveGeneration ?? 0);

  // The rest of the code comes once the first screen is up.
  useEffect(() => { if (!loading) preloadWhenIdle(DEFERRED); }, [loading]);

  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, view); } catch { /* private mode: the tab is just not remembered */ }
  }, [view]);

  // Leaving Wardrobe ends Pieces: it opens on the gallery again, as Overview
  // used to open on its first section.
  useEffect(() => {
    if (view !== "wardrobe") {
      setPiecesSelectionCount(0);
      setWardrobeView("gallery");
    }
  }, [view, browserState?.archiveGeneration]);

  useEffect(() => {
    // Travel opens the same item sheet, which lists the outfits too, and the
    // sidebar counts them on every page. Nothing shows before the archive
    // generation is known, and an answer asked without it would be dropped.
    if (!browserState?.archiveGeneration) return undefined;
    let cancelled = false;
    // Silent on failure: the count is an enrichment, and a piece with no
    // outfits looks exactly like a piece whose index didn't load — neither is
    // an error worth putting in front of someone.
    const generation = currentArchiveGeneration.current;
    api("/api/outfits/index")
      .then((payload) => { if (!cancelled && generation === currentArchiveGeneration.current) setOutfitIndex(buildOutfitIndex(payload.outfits)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [view, browserState?.archiveGeneration]);

  // Refetched whenever it is missing — on mount, on returning to the wardrobe,
  // and after a triage decision nulls it. Silent on failure: the hot card simply
  // does not appear, which is the same thing the user sees when there is nothing
  // to say, and neither is an error worth interrupting them for.
  const refreshWear = useCallback(() => {
    const generation = currentArchiveGeneration.current;
    return api("/api/preferences/wear")
      .then((profile) => { if (generation === currentArchiveGeneration.current) setWear(profile); })
      .catch(() => {});
  }, []);

  // Any page: Declutter is in the sidebar's Tools on every page (N1).
  useEffect(() => {
    if (wear || !browserState?.archiveGeneration) return undefined;
    refreshWear();
    return undefined;
  }, [wear, refreshWear, browserState?.archiveGeneration]);

  useEffect(() => {
    loadImportConfig()
      .then(setAiSetup)
      .catch(() => {});
  }, []);

  // Opened by the page, not by a click: no later click may cancel these.
  useEffect(() => {
    if (!aiSetup || loading) return;
    // A provider switch reloads the page mid-Settings; bring Settings back so
    // the switch can be confirmed where it was made. The picker clears the key.
    if (sessionStorage.getItem(PROVIDER_SWITCHED_KEY)) {
      SettingsPanel.preload().then(() => setSettingsTab("ai"), () => {});
      return;
    }
    if (aiSetup.ready) return;
    const resuming = sessionStorage.getItem(ONBOARDING_RESUME_KEY) === "1";
    const dismissed = browserState?.onboardingDismissed === true;
    if (resuming || (!dismissed && items.length === 0)) Onboarding.preload().then(() => setShowOnboarding(true), () => {});
  }, [aiSetup, loading, items.length, browserState]);

  const setAiMode = useCallback(async (mode) => {
    const response = await fetch("/api/import/mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    if (!response.ok) return;
    const configResponse = await fetch("/api/import/config", { cache: "no-store" });
    if (configResponse.ok) setAiSetup(await configResponse.json());
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureBrowserStateReady();
      if (cancelled) return;
      if (initialArchiveLoadStarted.current) return;
      initialArchiveLoadStarted.current = true;
      const generation = currentArchiveGeneration.current;
      const loadedItems = await api("/api/import/wardrobe", { cache: "no-store" });
      if (cancelled || generation !== currentArchiveGeneration.current) return;
      setItems(loadedItems.filter((item) => !item.status || item.status === "active"));
      setRetiredItems(loadedItems.filter((item) => item.status && item.status !== "active"));
      setLoadedArchiveGeneration(generation);
    })()
      .catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [browserState?.archiveGeneration]);

  // Sync color profile from server database on mount
  useEffect(() => {
    if (!browserState) return undefined;
    let cancelled = false;
    const generation = browserState.archiveGeneration;
    fetch("/api/color-profile/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || generation !== currentArchiveGeneration.current) return;
        if (data?.hasProfile && data.profile?.season) {
          const resolvedSeason = SEASONS[data.profile.season] || SEASONS[data.profile.parentSeason] || SEASONS["autumn-deep"];
          const fullProfile = {
            ...data.profile,
            season: resolvedSeason.id,
            parentSeason: resolvedSeason.parentSeason,
            palette: Array.isArray(data.profile.palette) && data.profile.palette.length ? data.profile.palette : (resolvedSeason.palette || []),
          };
          setColorProfile(fullProfile);
        } else setColorProfile(null);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [browserState?.revision, browserState?.archiveGeneration]);

  useEffect(() => {
    const generation = browserState?.archiveGeneration;
    if (!generation) return undefined;
    if (observedArchiveGeneration.current === null) {
      observedArchiveGeneration.current = generation;
      return undefined;
    }
    if (observedArchiveGeneration.current === generation) return undefined;
    observedArchiveGeneration.current = generation;
    // Local state can include references to records that no longer exist in
    // the selected archive. Clear every domain cache and open surface before
    // reloading so no dialog or background closure can keep rendering it.
    setItems([]);
    setLoading(true);
    setError("");
    setLoadedArchiveGeneration(null);
    setRetiredItems([]);
    setOutfitIndex(EMPTY_OUTFIT_INDEX);
    setWear(null);
    setColorProfile(null);
    setSelectedId(null);
    setOpenedFrom(null);
    setOpenedVariantId(null);
    setOpenOutfitId(null);
    setComposeFrom(null);
    setOnlyMatches(false);
    setPiecesSelectionCount(0);
    setShowColorQuiz(false);
    setShowDeclutter(false);
    setShowInspoImporter(false);
    // A backup imported from the setup wizard: closing Settings shows it.
    setShowOnboarding(false);
    setSettingsReturnToWizard(false);
    let cancelled = false;
    Promise.all([
      api("/api/import/wardrobe", { cache: "no-store" }),
      api("/api/outfits/index", { cache: "no-store" }),
      api("/api/preferences/wear", { cache: "no-store" }),
    ]).then(([loadedItems, outfitPayload, wearProfile]) => {
      if (cancelled || generation !== currentArchiveGeneration.current) return;
      setItems(loadedItems.filter((item) => !item.status || item.status === "active"));
      setRetiredItems(loadedItems.filter((item) => item.status && item.status !== "active"));
      setOutfitIndex(buildOutfitIndex(outfitPayload.outfits));
      setWear(wearProfile);
      setLoadedArchiveGeneration(generation);
      setLoading(false);
      setSelectedId(null);
      setOpenOutfitId(null);
    }).catch((requestError) => { if (!cancelled) { setError(requestError.message); setLoading(false); } });
    return () => { cancelled = true; };
  }, [browserState?.archiveGeneration]);

  // Travel also opens pieces set aside: they can still be in a suitcase.
  const selectedItem = [...items, ...retiredItems].find((item) => item.id === selectedId) || null;

  const itemsById = useMemo(() => Object.fromEntries(items.map((item) => [item.id, item])), [items]);
  // Declutter is the one surface that has to see both: a candidate still in the
  // wardrobe, and a piece already moved to a pile whose photo it still renders.
  const declutterItemsById = useMemo(
    () => Object.fromEntries([...items, ...retiredItems].map((item) => [item.id, item])),
    [items, retiredItems],
  );

  // Resolved here (not in the viewer) because the piece images the thumbnails
  // are built from are already in this component's state — the index only
  // carries ids.
  const selectedItemOutfits = useMemo(() => {
    if (!selectedId) return [];
    return (outfitIndex.byItem[selectedId] || [])
      .map((id) => outfitIndex.outfits[id])
      .filter(Boolean)
      .map((outfit) => ({ ...outfit, pieces: resolveOutfitPieces(outfit, itemsById) }));
  }, [selectedId, outfitIndex, itemsById]);

  // Add to outfit: the sheet steps aside for the composer, with the garment (in
  // the way of wearing it that was on screen) already picked, and comes back —
  // showing the new outfit — once the composer closes, saved or not.
  const startOutfitWith = useCallback((item, variantId) => {
    whenLoaded(OutfitComposer, () => {
      setComposeFrom({ itemId: item.id, variantId: variantId || item.defaultVariantId || null });
      setSelectedId(null);
    });
  }, []);

  const closeComposer = useCallback(() => {
    if (composeFrom) {
      setOpenedFrom(null);
      setOpenedVariantId(composeFrom.variantId);
      setSelectedId(composeFrom.itemId);
    }
    setComposeFrom(null);
  }, [composeFrom]);

  const saveComposedOutfit = useCallback(async (draft) => {
    const generation = currentArchiveGeneration.current;
    await api("/api/outfits", { method: "POST", body: JSON.stringify(draft) });
    if (generation !== currentArchiveGeneration.current) return;
    // The sheet lists the outfits the piece is in; a failed refresh only means
    // the new one shows up on the next visit.
    await api("/api/outfits/index", { cache: "no-store" })
      .then((payload) => { if (generation === currentArchiveGeneration.current) setOutfitIndex(buildOutfitIndex(payload.outfits)); })
      .catch(() => {});
    closeComposer();
  }, [closeComposer]);

  const openOutfit = useCallback((outfitId) => {
    whenLoaded(Overview, () => {
      setSelectedId(null);
      setOpenOutfitId(outfitId);
      showView("outfits");
    });
  }, []);

  const chooseWardrobeView = useCallback((next) => {
    if (next === "pieces") whenLoaded(WardrobePieces, () => setWardrobeView("pieces"));
    else setWardrobeView("gallery");
  }, []);

  // The tools (N1): How do I look?, My colours and Declutter. On desktop they
  // are the sidebar's Tools group, on a phone the "⋯" of the title row (N2),
  // on every page. The label stays short; the longer sentence lives in the
  // tooltip (desktop) or under the label (the phone's menu).
  const colorShortcut = useMemo(() => {
    const season = colorProfile && (SEASONS[colorProfile.season] || SEASONS[colorProfile.parentSeason]);
    return {
      id: "colors",
      icon: <Palette size={17} weight="bold" style={season ? { color: season.accent } : undefined} />,
      label: season ? season.label : "My colours",
      hint: season ? `Your palette: ${season.label}` : "Find your colours — match every suggestion to your skin tone.",
      onOpen: () => whenLoaded(ColorProfileModal, () => setShowColorQuiz(true)),
    };
  }, [colorProfile]);

  // Declutter shows in both states. Locked, it says how far off it is; unlocked,
  // it is the way into the deck. With nothing to review it does not render.
  const declutterShortcut = useMemo(() => {
    if (!wear) return null;
    const retired = retiredItems.length;
    const base = { id: "declutter", icon: <Broom size={17} weight="bold" />, label: "Declutter", onOpen: () => whenLoaded(DeclutterPanel, () => setShowDeclutter(true)) };

    if (wear.unlocked) {
      const unworn = wear.candidates.length;
      if (!unworn) {
        return retired ? { ...base, hint: `${retired} ${retired === 1 ? "piece" : "pieces"} set aside. Nothing else is going unworn right now.` } : null;
      }
      return { ...base, count: unworn, hint: `${unworn} ${unworn === 1 ? "piece you haven't" : "pieces you haven't"} worn — decide what to keep, sell, or give away.` };
    }

    // An empty wardrobe does not need to be told it is not being worn.
    if (!wear.provisional.length && !wear.loggedDays) return null;
    return { ...base, hint: `Learning what you actually wear: ${wear.loggedDays} / ${wear.daysNeeded} days logged.` };
  }, [wear, retiredItems.length]);

  const sidebarTools = [
    { id: "mirror", hint: "A photo in, honest advice out.", onOpen: (from) => mirrorOpenRef.current?.(from) },
    { id: "colors", hint: colorShortcut.hint, onOpen: colorShortcut.onOpen },
    declutterShortcut && { id: "declutter", hint: declutterShortcut.hint, count: declutterShortcut.count, onOpen: declutterShortcut.onOpen },
  ].filter(Boolean).map((tool) => ({ ...tool, disabled: !archiveReady || archiveMaintenanceActive }));

  // The same tools in the phone's "⋯" (N2), with what the tooltip says on
  // desktop written under the label where it tells something: your palette,
  // or how far Declutter is from unlocking.
  const phoneSeason = colorProfile && (SEASONS[colorProfile.season] || SEASONS[colorProfile.parentSeason]);
  const phoneTools = [
    { id: "mirror", label: "How do I look?", icon: <MagicWand size={18} />, onOpen: (from) => mirrorOpenRef.current?.(from) },
    { id: "colors", label: "My colours", icon: colorShortcut.icon, detail: phoneSeason ? phoneSeason.label : undefined, onOpen: colorShortcut.onOpen },
    declutterShortcut && {
      id: "declutter", label: "Declutter", icon: declutterShortcut.icon, count: declutterShortcut.count,
      detail: wear && !wear.unlocked ? `${wear.loggedDays} / ${wear.daysNeeded} days logged` : undefined,
      onOpen: declutterShortcut.onOpen,
    },
  ].filter(Boolean).map((tool) => ({ ...tool, disabled: !archiveReady || archiveMaintenanceActive }));

  // The phone's + (N2): the page's declared primary, or the reason it has none.
  const plus = plusAction({
    view,
    actions: pageActions,
    archive: archiveMaintenanceActive ? "maintenance" : archiveReady ? "ready" : "loading",
  });

  // The sidebar's counts: Wardrobe and Outfits from this component's state, the
  // others read apart; the page on screen publishes its own live count.
  const navCounts = useNavCounts({ enabled: archiveReady, generation: browserState?.archiveGeneration ?? null, view });
  const pageCounts = archiveReady ? {
    ...navCounts,
    wardrobe: items.length,
    ...(outfitIndex !== EMPTY_OUTFIT_INDEX && { outfits: Object.keys(outfitIndex.outfits).length }),
    ...(Number.isInteger(pageActions?.count) && { [view]: pageActions.count }),
  } : {};
  const title = pageLabel(view);
  // The phone names the bar's entry: Outfits also over its Cheat sheets tab.
  const phoneTitle = phoneTabOf(view).label;

  const paletteFilter = useCallback(
    (item) => itemMatchesPalette(item, colorProfile),
    [colorProfile],
  );
  // The field answers every key at once; the grid follows a beat behind when
  // a large wardrobe makes a render slow (React drops the stale ones).
  const searchQuery = useDeferredValue(wardrobeQuery);
  const wardrobeIndex = useMemo(() => buildWardrobeIndex(items), [items]);
  const wearByItem = wear?.byItem ?? null;
  const sortOptions = useMemo(() => availableWardrobeSorts({ hasWear: Boolean(wearByItem) }), [wearByItem]);
  const sort = resolveWardrobeSort(wardrobeSort, { hasWear: Boolean(wearByItem) });
  const extraFilter = onlyMatches && colorProfile ? paletteFilter : null;
  const browse = useMemo(
    () => browseWardrobe(wardrobeIndex, { query: searchQuery, type: activeType, extraFilter, sort, wearByItem }),
    [wardrobeIndex, searchQuery, activeType, extraFilter, sort, wearByItem],
  );
  const visibleItems = browse.items;
  const searching = Boolean(searchQuery.trim());
  const paletteLabel = colorProfile ? (SEASONS[colorProfile.season] || SEASONS[colorProfile.parentSeason])?.label || "palette" : "palette";
  const searchStatus = searching ? `${visibleItems.length} ${visibleItems.length === 1 ? "piece matches" : "pieces match"} “${searchQuery.trim()}”` : "";
  const clearWardrobeFilters = useCallback(() => {
    setWardrobeQuery("");
    setActiveType("all");
    setOnlyMatches(false);
  }, []);

  // The vocabulary covers garments this wardrobe may not own (nobody's closet
  // has every category), so a type only earns a filter pill once something is
  // filed under it — otherwise widening the vocabulary just adds dead chips.
  // "All", and whatever is currently selected, always stay so the nav can't
  // drop the pill you're standing on.
  const availableTypes = useMemo(() => {
    const filled = new Set(items.map((item) => item.part));
    return TYPES.filter((type) => type.id === "all" || type.id === activeType || filled.has(type.id));
  }, [items, activeType]);

  const chooseType = (typeId) => {
    setActiveType(typeId);
    setSelectedId(null);
  };

  const saveItem = async (updatedItem) => {
    const generation = currentArchiveGeneration.current;
    try {
      const response = await fetch(`/api/wardrobe/items/${encodeURIComponent(updatedItem.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: updatedItem.name, part: updatedItem.part, color: updatedItem.color, secondaryColor: updatedItem.secondaryColor, tags: updatedItem.tags }) });
      const value = await response.json().catch(() => ({}));
      // The server's reason (for instance a catalog still in use) beats a generic one.
      if (!response.ok) throw new Error((typeof value.error === "string" ? value.error : value.error?.message) || "Could not save wardrobe item.");
      updatedItem = value;
    } catch (requestError) {
      if (generation === currentArchiveGeneration.current) setError(requestError.message);
      return;
    }
    if (generation !== currentArchiveGeneration.current) return;
    const replaceItem = (current) => current.map((item) => item.id === updatedItem.id ? updatedItem : item);
    setItems(replaceItem);
    setRetiredItems(replaceItem);
  };

  const applyBulkItemUpdates = useCallback((updatedItems) => {
    if (currentArchiveGeneration.current !== (browserState?.archiveGeneration ?? 0)) return;
    const updates = new Map(updatedItems.map((item) => [item.id, item]));
    setItems((current) => current.map((item) => updates.has(item.id) ? updates.get(item.id) : item));
  }, [browserState?.archiveGeneration]);

  const deleteItem = async (id) => {
    const generation = currentArchiveGeneration.current;
    try {
      await api(`/api/wardrobe/items/${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch (requestError) {
      if (generation === currentArchiveGeneration.current) setError(requestError.message);
      return;
    }
    if (generation !== currentArchiveGeneration.current) return;
    setItems((current) => current.filter((item) => item.id !== id));
    setRetiredItems((current) => current.filter((item) => item.id !== id));
    setSelectedId(null);
  };

  const dismissOnboarding = useCallback(async () => {
    try {
      await updateBrowserState("onboardingDismissed", true);
      setShowOnboarding(false);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  // The sidebar's Settings entry (AI) and its sub-entries open one tab each;
  // the phone header's gear opens AI.
  const openSettingsTab = useCallback((tab) => {
    whenLoaded(SettingsPanel, () => {
      setSettingsReturnToWizard(false);
      setShowOnboarding(false);
      setSettingsTab(tab);
    });
  }, []);
  const openSettings = useCallback(() => openSettingsTab("ai"), [openSettingsTab]);

  const openBackupFromWizard = useCallback(() => {
    whenLoaded(SettingsPanel, () => {
      setSettingsReturnToWizard(true);
      setSettingsTab("local");
    });
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsTab(null);
    setShowOnboarding(settingsReturnToWizard);
    setSettingsReturnToWizard(false);
  }, [settingsReturnToWizard]);

  const onArchiveChanged = useCallback(async () => {
    setError("");
    if (loadedArchiveGeneration === null || error) {
      initialArchiveLoadStarted.current = false;
      setLoading(true);
    }
    try { await refreshBrowserState(); } catch { /* The settings surface keeps the safe status error visible. */ }
  }, [loadedArchiveGeneration, error]);

  const onArchiveMaintenanceChange = useCallback((active) => {
    setArchiveMaintenanceActive(active);
    if (active) setError("");
  }, []);

  /**
   * Move a piece between the wardrobe and a pile. Never deletes: the photos stay
   * on disk and every outfit the piece appears in is left exactly as it was,
   * because those outfits are history and history does not change when you sell
   * a jacket. Reversible in one tap from the piles.
   */
  const setItemStatus = useCallback(async (id, status) => {
    const generation = currentArchiveGeneration.current;
    let updated;
    try {
      updated = await api(`/api/import/wardrobe/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
    } catch (requestError) {
      if (generation === currentArchiveGeneration.current) setError(requestError.message);
      // Declutter keeps the piece on screen and says so beside its buttons.
      return false;
    }
    if (generation !== currentArchiveGeneration.current) return false;

    const active = !updated.status || updated.status === "active";
    // Local edits are an overlay the server knows nothing about, so they have to
    // be re-applied here or a rename would silently revert on the way to a pile.
    const merged = updated;

    setItems((current) => {
      const without = current.filter((item) => item.id !== id);
      return active ? [...without, merged] : without;
    });
    setRetiredItems((current) => {
      const without = current.filter((item) => item.id !== id);
      return active ? without : [...without, merged];
    });
    // Advance the deck now rather than after a round trip, then reconcile. The
    // previous version nulled `wear` to force a refetch, which pulled the state
    // out from under the panel still rendering it.
    setWear((current) => (current ? {
      ...current,
      candidates: current.candidates.filter((entry) => entry.id !== id),
      provisional: current.provisional.filter((entry) => entry.id !== id),
    } : current));
    refreshWear();
    return true;
  }, [refreshWear]);

  const addImportedItem = useCallback((newItem) => {
    if (currentArchiveGeneration.current !== (browserState?.archiveGeneration ?? 0)) return;
    setItems((current) => current.some((item) => item.id === newItem.id) ? current : [...current, newItem]);
  }, [browserState?.archiveGeneration]);

  const generateModeledPhoto = useCallback(async (item, tier, prompt, variantId = item.defaultVariantId) => {
    const generation = currentArchiveGeneration.current;
    const response = await fetch(`/api/wardrobe/items/${encodeURIComponent(item.id)}/variants/${encodeURIComponent(variantId)}/modeled`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier, prompt }),
    });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(value.error || "Could not start generating a model photo.");
    if (generation !== currentArchiveGeneration.current) return;
    const mergeItem = (current) => current.map((existing) => existing.id === item.id
      ? { ...existing, ...value, variants: value.variants || existing.variants }
      : existing);
    setItems(mergeItem);
    setRetiredItems(mergeItem);
  }, []);

  // Pieces imported or deleted on another device: Travel asks for this when a
  // suitcase holds a piece this page has never seen.
  const reloadItems = useCallback(async () => {
    const generation = currentArchiveGeneration.current;
    const loadedItems = await api("/api/import/wardrobe", { cache: "no-store" });
    if (generation !== currentArchiveGeneration.current) return;
    setItems(loadedItems.filter((item) => !item.status || item.status === "active"));
    setRetiredItems(loadedItems.filter((item) => item.status && item.status !== "active"));
  }, []);

  useEffect(() => {
    if (![...items, ...retiredItems].some((item) => item.modeledStatus === "processing" || item.variants?.some((variant) => variant.modeledStatus === "processing" || variant.processingStatus === "processing"))) return undefined;
    const timer = setInterval(() => {
      fetch("/api/import/wardrobe", { cache: "no-store" })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not refresh the wardrobe.")))
        .then((freshItems) => {
          const freshById = Object.fromEntries(freshItems.map((item) => [item.id, item]));
          const refreshItems = (current) => current.map((item) => {
            const fresh = freshById[item.id];
            return fresh ? { ...item, ...fresh, variants: fresh.variants || item.variants } : item;
          });
          setItems(refreshItems);
          setRetiredItems(refreshItems);
        })
        .catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [items, retiredItems]);

  const premiumAllowed = !aiSetup || aiSetup.provider !== "gemini" || aiSetup.mode === "prod";

  return (
    <AppShell
      sidebar={(
        <AppSidebar
          view={view}
          onSelectView={setView}
          counts={pageCounts}
          tools={sidebarTools}
          aiSetup={aiSetup}
          settingsTab={settingsTab}
          onOpenSettings={openSettingsTab}
        />
      )}
      // Outside the archive key: Settings and its local backup controller keep
      // running across an archive change.
      overlays={(
        <SettingsModal
          open={settingsTab !== null}
          tab={settingsTab ?? "ai"}
          onTabChange={setSettingsTab}
          onClose={closeSettings}
          aiSetup={aiSetup}
          aiBadge={<AiModeBadge setup={aiSetup} />}
          onAiSetupChange={setAiSetup}
          onAiModeChange={setAiMode}
          onArchiveChanged={onArchiveChanged}
          onMaintenanceChange={onArchiveMaintenanceChange}
        />
      )}
    >
      {/* Everything that belongs to one archive. The key remounts it on every
          archive change, which resets the state its components keep (Inspo's
          pins, the Pieces selection, an outfit draft); App's own state is reset
          by hand (see the archive-generation effect). Nothing here shows archive
          data before the first generation arrives, so that one keeps the subtree. */}
      <div key={archiveKey} className={`app-shell legacy-ui${selectedItem ? " has-selection" : ""}`}>
        <PageActionsProvider publish={publishPageActions} actions={pageActions}>
        <ChromeScroll
          title={phoneTitle}
          barRef={barRef}
          largeRef={largeRef}
          navRef={bottomNavRef}
          actionsRef={topActionsRef}
        />
        <MobileCompactBar
          title={phoneTitle}
          barRef={barRef}
        />
        {/* Title and the page's actions (D3, N1). Navigation, Settings and, on
            desktop, the tools are in the sidebar (S11), so nothing here is
            needed during archive maintenance: the actions go, the title stays. */}
        <PageHeader title={title} count={pageActions?.countInTitle === false ? undefined : pageActions?.count}>
          {/* The .top-actions row. Desktop: the page's actions, its one primary
              last (Add clothes is the import chip itself, on Wardrobe only; on
              the other pages the chip shows only while an import has something
              to say). The import stays mounted on every page for the
              window-wide drop and paste, and Mirror for its panel, opened from
              the sidebar. At phone width (N2) mobile-chrome.css puts this row
              in the title row, left of the "⋯": the import's chip only while
              it has something to say (a photo being read, pieces to review,
              Setup required), and the page's secondary actions with their
              names (Suggest on Outfits). The primary is the bottom bar's +. */}
          {!archiveMaintenanceActive && <div className="top-actions border-r-0 pr-0 desktop:ml-auto" ref={topActionsRef} data-hidden="false" data-overview-selection={view === "wardrobe" && wardrobeView === "pieces" && piecesSelectionCount > 0 ? "true" : "false"}>
            <WardrobeImportFlow
              onGarmentApproved={addImportedItem}
              externalSetup={aiSetup}
              // Phone: Add clothes is the +, so the chip is there only for the
              // import's progress, and for Setup required (red) until it is done.
              quiet={isPhone ? aiSetup?.ready !== false : view !== "wardrobe"}
              activateRef={importActivateRef}
            />
            <PageActionButtons actions={pageActions} variant={isPhone ? "phone" : "header"} />
            {/* Remounts on every view change (key={view}) so the spark
                animation replays on arrival. Opened from the sidebar's Tools
                (desktop) or the "⋯" (phone). */}
            <Mirror key={view} items={items} hideTrigger openRef={mirrorOpenRef} />
          </div>}
        </PageHeader>

        <div className="app-shell__page">
          <MobileHeadRow
            title={phoneTitle}
            largeRef={largeRef}
            actionsRef={topActionsRef}
            actionsKey={`${archiveMaintenanceActive}:${isPhone}`}
            more={isPhone && <MobileMoreMenu tools={phoneTools} onSettings={openSettings} badge={<AiModeBadge setup={aiSetup} />} />}
          />

          {!archiveReady ? (
            <PageStatus
              loading={!archiveMaintenanceActive && !error}
              error={error}
              empty={archiveMaintenanceActive}
              emptyMessage="An archive operation is in progress: the wardrobe comes back as soon as it finishes. Details in Settings › Export and import."
              noun="archive"
            />
          ) : view === "outfits" || view === "sheets" ? (
            <Overview
              items={items}
              premiumAllowed={premiumAllowed}
              provider={aiSetup?.provider ?? null}
              section={view}
              onSectionChange={setView}
              colorProfile={colorProfile}
              onOpenColorQuiz={() => whenLoaded(ColorProfileModal, () => setShowColorQuiz(true))}
              openOutfitId={openOutfitId}
              onOutfitOpened={() => setOpenOutfitId(null)}
              archiveGeneration={browserState?.archiveGeneration}
            />
          ) : view === "inspo" ? (
            <>
              <PageActions primary={{ id: "add-inspo", label: "Add Inspo", icon: Plus, haspopup: "dialog", onActivate: () => setShowInspoImporter(true) }} />
              <Inspo showImporter={showInspoImporter} onImporterClose={() => setShowInspoImporter(false)} />
            </>
          ) : view === "travel" ? (
            <Travel
              items={items}
              retiredItems={retiredItems}
              archiveGeneration={browserState?.archiveGeneration ?? 0}
              onOpenItem={openItem}
              onReloadItems={reloadItems}
            />
          ) : (
            <>
              {/* The phone's + (N2); on desktop the import chip draws it. */}
              <PageActions primary={{ id: "add-clothes", label: "Add clothes", icon: Plus, inHeader: false, onActivate: () => importActivateRef.current?.() }} />
              <div className="px-(--page-x) pt-3 phone:pt-2">
                <SectionTabs
                  tabs={WARDROBE_VIEWS.map((entry) => entry.id === "pieces" ? { ...entry, hint: "Search, select several pieces and tag them" } : entry)}
                  current={wardrobeView}
                  onSelect={chooseWardrobeView}
                  label="Wardrobe views"
                  idPrefix="wardrobe"
                  panelId="wardrobe-panel"
                />
              </div>
              <div id="wardrobe-panel" role="tabpanel" aria-labelledby={sectionTabId("wardrobe", wardrobeView)}>
                {/* One header for both views (G1): search and sort, then the
                    categories with their counts. Pieces keeps its own layout below. */}
                <PageShell
                  count={items.length}
                  noun="piece"
                  toolbar={items.length > 0 && (
                    <WardrobeToolbar
                      query={wardrobeQuery}
                      onQuery={setWardrobeQuery}
                      sort={sort}
                      sorts={sortOptions}
                      onSort={setWardrobeSort}
                      status={searchStatus}
                    />
                  )}
                  categories={items.length > 0 ? availableTypes : undefined}
                  activeCategory={activeType}
                  onCategory={chooseType}
                  renderCategory={(cat) => (
                    <>
                      {cat.label}{" "}
                      <span className="category-nav__count">{browse.counts[cat.id] ?? 0}</span>
                    </>
                  )}
                  navLabel="Filter wardrobe by item type"
                  navExtra={colorProfile && (
                    <button
                      type="button"
                      className={`color-filter-btn${onlyMatches ? " active" : ""}`}
                      onClick={() => setOnlyMatches((current) => !current)}
                      aria-pressed={onlyMatches}
                      title={onlyMatches ? "Show all pieces" : `Show only pieces matching your ${paletteLabel}`}
                    >
                      <span
                        className="season-dot"
                        style={{ backgroundColor: (SEASONS[colorProfile.season] || SEASONS[colorProfile.parentSeason])?.accent }}
                        aria-hidden="true"
                      />
                      Matches my colors
                    </button>
                  )}
                >
                  {wardrobeView === "pieces" ? (
                    <WardrobePieces
                      items={items}
                      loading={loading}
                      error={error}
                      selectedItemId={selectedId}
                      onOpenItem={openItem}
                      onItemsUpdated={applyBulkItemUpdates}
                      onSelectionChange={setPiecesSelectionCount}
                      query={searchQuery}
                      part={activeType}
                      extraFilter={extraFilter}
                      sort={sort}
                      wearByItem={wearByItem}
                      onClearFilters={clearWardrobeFilters}
                    />
                  ) : (
                    <>
                      <PageStatus
                        loading={loading}
                        error={error}
                        empty={!items.length}
                        emptyMessage="Drop, paste, or add a photo to import your first piece."
                        noun="wardrobe"
                      />

                      {!!items.length && (
                        visibleItems.length === 0 ? (
                          <div className="overview-no-results gallery-empty">
                            {searching ? (
                              <>
                                <p>
                                  No {activeType === "all" ? "pieces" : (TYPE_MAP[activeType]?.label || "pieces").toLocaleLowerCase("en")} match <q className="gallery-empty__query">{searchQuery.trim()}</q>
                                  {extraFilter ? ` and your ${paletteLabel} palette` : ""}.
                                </p>
                                <button type="button" onClick={() => setWardrobeQuery("")}>Clear search</button>
                              </>
                            ) : extraFilter ? (
                              <p>No pieces match your {paletteLabel} palette.</p>
                            ) : (
                              <p>No {(TYPE_MAP[activeType]?.label || "pieces").toLocaleLowerCase("en")} in your wardrobe yet.</p>
                            )}
                          </div>
                        ) : (
                          <section className="gallery-grid gallery-grid--dense" aria-label={`${TYPE_MAP[activeType]?.label || "All"} wardrobe items`}>
                            {visibleItems.map((item, index) => (
                              <GalleryItem
                                key={item.id}
                                item={item}
                                index={index}
                                selected={selectedId === item.id}
                                outfitCount={outfitIndex.byItem[item.id]?.length || 0}
                                onOpen={openItem}
                              />
                            ))}
                          </section>
                        )
                      )}
                    </>
                  )}
                </PageShell>
              </div>
            </>
          )}
        </div>

        <BottomNav view={view} onSelect={setView} navRef={bottomNavRef} plus={plus} />

        {archiveReady && selectedItem && (() => {
          // Only a piece still in the wardrobe is worn or styled: Travel also opens set-aside ones.
          const active = !selectedItem.status || selectedItem.status === "active";
          return <ItemViewer item={selectedItem} openedFrom={openedFrom} initialVariantId={openedVariantId} onClose={() => setSelectedId(null)} onSave={saveItem} onDelete={deleteItem} onGenerateModeled={generateModeledPhoto} premiumAllowed={premiumAllowed} provider={aiSetup?.provider ?? null} outfits={selectedItemOutfits} onOpenOutfit={openOutfit} wearable={active} onWorn={refreshWear} onAddToOutfit={active ? startOutfitWith : undefined} />;
        })()}
        {archiveReady && composeFrom && (
          <OutfitComposer
            items={items}
            outfit={null}
            initialPieces={[composeFrom]}
            onCancel={closeComposer}
            onSave={saveComposedOutfit}
          />
        )}
        {archiveReady && showColorQuiz && (
          <ColorProfileModal
            initialProfile={colorProfile}
            onClose={() => setShowColorQuiz(false)}
            onSave={(profile) => { setColorProfile(profile); setShowColorQuiz(false); }}
          />
        )}
        {archiveReady && showDeclutter && (
          <DeclutterPanel
            wear={wear}
            itemsById={declutterItemsById}
            retiredItems={retiredItems}
            onSetStatus={setItemStatus}
            onClose={() => setShowDeclutter(false)}
            onGoToOutfits={() => { setShowDeclutter(false); setView("outfits"); }}
            onOpenOutfit={(outfitId) => { setShowDeclutter(false); openOutfit(outfitId); }}
          />
        )}

        {(showOnboarding || settingsReturnToWizard) && (
          <Onboarding
            setup={aiSetup}
            onSetupChange={setAiSetup}
            onModeChange={setAiMode}
            onClose={dismissOnboarding}
            onOpenBackup={openBackupFromWizard}
            active={showOnboarding && !settingsTab}
          />
        )}
        </PageActionsProvider>
      </div>
    </AppShell>
  );
}
