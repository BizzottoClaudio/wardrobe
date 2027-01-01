import { CoatHanger, Images, Notebook, Suitcase, TShirt } from "@phosphor-icons/react";

/**
 * The app's view model (N1). One list, read by the desktop sidebar, the phone
 * bottom bar, the page titles and the stored tab.
 *
 * Pages (the `view` App keeps):
 *   wardrobe  Wardrobe, with two views of its own (WARDROBE_VIEWS):
 *             "gallery" (browse) and "pieces" (tidy up: search, select, tag)
 *   outfits   Outfits
 *   sheets    Cheat sheets
 *   inspo     Inspo
 *   travel    Travel
 *
 * The desktop sidebar lists every page, each with its count. The phone bar has
 * four entries: Outfits holds the `outfits` and `sheets` pages as two tabs.
 *
 * Each page declares its own primary action with <PageActions> (see
 * components/page-actions.jsx); Wardrobe's is the import chip, Add clothes.
 */
export const PAGES = [
  { id: "wardrobe", label: "Wardrobe", Icon: TShirt },
  { id: "outfits", label: "Outfits", Icon: CoatHanger },
  { id: "sheets", label: "Cheat sheets", Icon: Notebook },
  { id: "inspo", label: "Inspo", Icon: Images },
  { id: "travel", label: "Travel", Icon: Suitcase },
];

export const PAGE_IDS = PAGES.map((page) => page.id);

/** The two views of Wardrobe. Search and filters will be shared by both (G1). */
export const WARDROBE_VIEWS = [
  { id: "gallery", label: "Gallery" },
  { id: "pieces", label: "Pieces" },
];

/**
 * The phone bottom bar. `pages` are the pages an entry stands for: the entry
 * is current on any of them, and opens the first.
 */
export const PHONE_TABS = [
  { id: "wardrobe", label: "Wardrobe", Icon: TShirt, pages: ["wardrobe"] },
  { id: "outfits", label: "Outfits", Icon: CoatHanger, pages: ["outfits", "sheets"] },
  { id: "inspo", label: "Inspo", Icon: Images, pages: ["inspo"] },
  { id: "travel", label: "Travel", Icon: Suitcase, pages: ["travel"] },
];

/** The tabs inside the phone's Outfits entry (desktop lists them in the sidebar). */
export const OUTFITS_TABS = PAGES.filter((page) => page.id === "outfits" || page.id === "sheets");

/** The phone bar entry a page belongs to. */
export function phoneTabOf(view) {
  return PHONE_TABS.find((tab) => tab.pages.includes(view)) ?? PHONE_TABS[0];
}

export function pageLabel(view) {
  return PAGES.find((page) => page.id === view)?.label ?? "Wardrobe";
}

/**
 * A stored or requested view, made valid. "overview" is the page before N1:
 * its first section was Outfits.
 */
export function normalizeView(view) {
  if (view === "overview") return "outfits";
  return PAGE_IDS.includes(view) ? view : "wardrobe";
}
