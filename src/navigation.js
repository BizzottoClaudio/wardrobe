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

/**
 * What the phone's single + creates on each page (N2): its accessible name.
 * The page's declared primary does the creating; these names hold even when
 * the page declares nothing, so the disabled + still says what it would do.
 */
export const PLUS_LABELS = {
  wardrobe: "Add clothes",
  outfits: "New outfit",
  sheets: "New cheat sheet",
  inspo: "Add an Inspo photo",
  travel: "New suitcase",
};

/**
 * The phone's + for a page (N2): it activates the page's declared primary.
 * With nothing to activate — a primary declared disabled, a page that declares
 * none (inside an open suitcase), the archive not ready yet — it stays in
 * place, disabled, with the reason it says when tapped.
 *
 * @param {object} options
 * @param {string} options.view  The page (PAGES).
 * @param {object|null} options.actions  The page's declaration (page-actions.jsx).
 * @param {"ready"|"loading"|"maintenance"} [options.archive]
 * @returns {{ label: string, disabled: boolean, reason: string, onActivate: ((event?: Event) => void)|null }}
 */
export function plusAction({ view, actions, archive = "ready" }) {
  const label = PLUS_LABELS[view] ?? "Add";
  const off = (reason) => ({ label, disabled: true, reason, onActivate: null });
  if (archive === "maintenance") return off("An archive operation is in progress. Try again when it finishes.");
  if (archive !== "ready") return off("The wardrobe is still loading.");
  const primary = actions?.primary;
  if (!primary) return off(view === "travel" ? "Go back to all suitcases to start a new one." : "Nothing to add on this page.");
  if (primary.disabled) return off(primary.hint || "Not available right now.");
  return { label, disabled: false, reason: "", onActivate: primary.onActivate };
}
