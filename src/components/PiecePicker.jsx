import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CaretUp, Check, Funnel, X } from "@phosphor-icons/react";
import { OptimizedImage } from "../OptimizedImage.jsx";
import { CATEGORY_LABEL, WARDROBE_TYPES } from "../categories.js";
import { useIsPhone } from "../hooks/useIsPhone.js";
import { ViewerPanel } from "./ViewerPanel.jsx";
import { ConfirmDialog } from "./ConfirmDialog.jsx";
import { blockedCoverages, blockedReason } from "../../shared/outfit-rules.mjs";
import { buildOverviewIndex, filterByPart, filterByTags, filterOverviewIndex, overviewSuggestions, overviewTagKey as tagKey } from "../../shared/overview-index.mjs";
import { normalizePieceSelection, selectionChanged } from "../../shared/piece-selection.mjs";
import { initialVariantForPiece, variantImage, variantOwnImage } from "../../shared/wardrobe-model.mjs";
import { categoryFacets, filterSummary, radioKeyIndex, tagFacets, trayFocusAfterRemoval } from "./piece-picker-filters.js";
import "./piece-picker.css";

// Below this width the composer's filter column folds into a drawer (O2 · B):
// the narrow bench window (1000px) and every phone. Kept in step with
// piece-picker.css, which hides the column at the same width.
export const COMPOSER_RAIL_QUERY = "(max-width: 1080px)";

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return undefined;
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/**
 * Full-screen picker for choosing wardrobe pieces (and how each is worn).
 *
 * Owns the selection, search, category and tag filters; knows nothing about
 * what the pieces are for beyond `rules`. The caller owns saving and its error
 * message: the picker never closes itself, so on success the caller unmounts
 * it, and a rejected `onConfirm` keeps it open (and opens the phone tray, where
 * the caller's footer lives).
 *
 * Props
 * ─────
 * title             string  – Heading and dialog label.
 * items             array   – Wardrobe items to choose from.
 * initialSelection  array   – [{ itemId, variantId }], read once at mount.
 *                             Unknown items are not shown and not counted.
 * rules             "outfit"|null – "outfit" greys out pieces the selection's
 *                             coverage rules out (see shared/outfit-rules.mjs).
 * renderPreview     fn      – (selectedPieces) => node; pieces carry variantId/image/thumbnail.
 * confirmLabel      string  – Confirm button label.
 * minPieces         number  – Confirm is disabled below this count.
 * maxPieces         number  – Once this many are picked, unpicked pieces are
 *                             blocked and a notice says why (default: no cap).
 * showVariants      bool    – Offer how to wear a picked piece (default). Off where
 *                             only the garment counts, like a suitcase; `onConfirm`
 *                             still yields a variantId, to be ignored.
 * notice            node    – Shown above the grid (e.g. why the selection
 *                             differs from what was saved).
 * footer            node    – Rendered under the preview (e.g. a name field and error);
 *                             in the composer layout, in the tray beside the confirm button.
 * layout            "panel"|"composer" – "panel" (default): filter chips above the
 *                             grid, preview in a side panel (cheat sheets, Travel).
 *                             "composer" (the outfit composer, O2 · B): categories and
 *                             tags in a column on the left with their counts, folding
 *                             into a drawer on a narrow window; the chosen pieces rest
 *                             in a tray at the bottom with the footer and the confirm
 *                             button. `renderPreview` is not used there.
 * emptyHint         string  – Composer tray, before anything is picked.
 * onConfirm         fn      – ([{ itemId, variantId }]) => maybe a promise.
 * onClose           fn      – Called once the picker may close.
 */
export function PiecePicker({
  title,
  items,
  initialSelection = [],
  rules = null,
  renderPreview,
  confirmLabel = "Done",
  minPieces = 1,
  maxPieces = Infinity,
  showVariants = true,
  notice,
  footer,
  layout = "panel",
  emptyHint = "Nothing picked yet.",
  onConfirm,
  onClose,
}) {
  const isPhone = useIsPhone();
  const composer = layout === "composer";
  const railFolds = useMediaQuery(COMPOSER_RAIL_QUERY) && composer;
  const [railOpen, setRailOpen] = useState(false);
  const railId = useId();
  const railToggleRef = useRef(null);
  const railRef = useRef(null);
  const trayListRef = useRef(null);
  const trayHintRef = useRef(null);
  const trayFocusRef = useRef(null);
  const categoryRefs = useRef(new Map());
  // A snapshot: the caller may re-render with fresh objects (outfit polling),
  // and re-seeding from them would wipe what the user has picked so far.
  const [baseline] = useState(() => normalizePieceSelection(initialSelection, items));
  const [selected, setSelected] = useState(() => new Map(baseline.map((piece) => [piece.itemId, piece.variantId])));
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [activeTags, setActiveTags] = useState([]);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const searchRef = useRef(null);
  const closeRef = useRef(null);
  const returnFocusRef = useRef(null);
  const mountedRef = useRef(false);
  const trayId = useId();

  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const index = useMemo(() => buildOverviewIndex(items), [items]);
  const visible = useMemo(
    () => filterByTags(filterByPart(filterOverviewIndex(index, query), category), activeTags),
    [index, query, category, activeTags],
  );
  const tagSuggestions = useMemo(() => overviewSuggestions(items), [items]);
  // Active chips first, in the order they were turned on. One that no longer
  // matches any piece still shows (count 0), or it could never be turned off.
  const tagChips = useMemo(() => {
    const byKey = new Map(tagSuggestions.map((chip) => [tagKey(chip.tag), chip]));
    const activeKeys = new Set(activeTags.map(tagKey));
    return [
      ...activeTags.map((tag) => byKey.get(tagKey(tag)) || { tag, count: 0 }),
      ...tagSuggestions.filter((chip) => !activeKeys.has(tagKey(chip.tag))),
    ];
  }, [tagSuggestions, activeTags]);

  // The composer's column: counts that say what tapping would show.
  const searched = useMemo(() => (composer ? filterOverviewIndex(index, query) : null), [composer, index, query]);
  const categories = useMemo(
    () => (composer ? categoryFacets(WARDROBE_TYPES, index, searched, activeTags, category) : null),
    [composer, index, searched, activeTags, category],
  );
  const tagCounts = useMemo(
    () => (composer ? tagFacets(tagChips, searched, category, activeTags) : null),
    [composer, tagChips, searched, category, activeTags],
  );
  const filtersOn = category !== "all" || activeTags.length > 0 || query.trim() !== "";
  const summary = filterSummary({
    categoryLabel: category === "all" ? "" : WARDROBE_TYPES.find((type) => type.id === category)?.label || "",
    tags: activeTags,
    query,
  });

  const selectedPieces = useMemo(() => [...selected].flatMap(([itemId, variantId]) => {
    const item = itemsById.get(itemId);
    if (!item) return [];
    const image = variantImage(item, variantId);
    return [{ ...item, variantId, image, thumbnail: image }];
  }), [selected, itemsById]);
  const count = selectedPieces.length;
  const pieces = useMemo(() => selectedPieces.map(({ id, variantId }) => ({ itemId: id, variantId })), [selectedPieces]);
  const hasChanges = selectionChanged(baseline, pieces);
  const coverage = rules === "outfit" ? blockedCoverages(selectedPieces) : null;
  const atLimit = count >= maxPieces;
  const canConfirm = !pending && count >= minPieces && count <= maxPieces;

  const focusDefault = () => {
    // On a phone the close button, so opening the picker doesn't pop the
    // keyboard; never leave focus on the trigger behind this modal. A folded
    // composer column hides the search, so there the Filters toggle.
    const target = isPhone ? closeRef : railFolds && !railOpen ? railToggleRef : searchRef;
    target.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    mountedRef.current = true;
    const frame = requestAnimationFrame(focusDefault);
    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(frame);
    };
    // Mount only: later breakpoint changes must not steal focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (item) => {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.set(item.id, initialVariantForPiece(item));
      return next;
    });
  };

  // From the tray: the piece leaves, and focus stays in the tray (the piece
  // that took its place, else the one before, else the empty hint).
  const removeFromTray = (itemId, index) => {
    trayFocusRef.current = trayFocusAfterRemoval(index, selectedPieces.length);
    setSelected((current) => {
      const next = new Map(current);
      next.delete(itemId);
      return next;
    });
  };

  useEffect(() => {
    const target = trayFocusRef.current;
    if (target == null) return;
    trayFocusRef.current = null;
    const node = target < 0 ? trayHintRef.current : trayListRef.current?.querySelectorAll(".piece-picker__tray-piece")[target];
    node?.focus({ preventScroll: true });
  }, [selected]);

  // The folded column opens as a drawer over the grid: focus goes in, and
  // comes back to the toggle when it closes.
  const openRail = () => {
    setRailOpen(true);
    requestAnimationFrame(() => {
      const checked = railRef.current?.querySelector('[role="radio"][aria-checked="true"]');
      (searchRef.current || checked)?.focus({ preventScroll: true });
    });
  };
  const closeRail = ({ restoreFocus = true } = {}) => {
    setRailOpen(false);
    if (restoreFocus) requestAnimationFrame(() => railToggleRef.current?.focus({ preventScroll: true }));
  };
  // Widening the window unfolds the column: nothing left to close.
  useEffect(() => {
    if (!railFolds) setRailOpen(false);
  }, [railFolds]);

  const pickCategory = (id) => setCategory(id);
  const onCategoryKeyDown = (event, position) => {
    const next = radioKeyIndex(event.key, position, categories.length);
    if (next == null) return;
    event.preventDefault();
    const id = categories[next].id;
    setCategory(id);
    categoryRefs.current.get(id)?.focus();
  };

  const selectVariant = (itemId, variantId) => setSelected((current) => new Map(current).set(itemId, variantId));

  const toggleTag = (tag) => {
    const key = tagKey(tag);
    setActiveTags((current) => current.some((active) => tagKey(active) === key)
      ? current.filter((active) => tagKey(active) !== key)
      : [...current, tag]);
  };

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setActiveTags([]);
    focusDefault();
  };

  const confirm = async () => {
    if (!canConfirm) return;
    setPending(true);
    try {
      await onConfirm(pieces);
    } catch {
      // The caller's error lives in the footer, which a collapsed phone tray hides.
      if (mountedRef.current) setTrayOpen(true);
    } finally {
      if (mountedRef.current) setPending(false);
    }
  };

  // Shared by the X, the overlay (through ViewerPanel) and Escape.
  const requestClose = () => {
    if (pending || confirmOpen) return false;
    if (hasChanges) {
      returnFocusRef.current = document.activeElement;
      setConfirmOpen(true);
      return false;
    }
    return true;
  };

  const keepPicking = () => {
    setConfirmOpen(false);
    requestAnimationFrame(() => {
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (target?.isConnected && target.closest(".piece-picker-panel")) target.focus({ preventScroll: true });
      else focusDefault();
    });
  };

  const discard = () => {
    setConfirmOpen(false);
    onClose();
  };

  // ViewerPanel has no Escape handling, and useViewerKeyboard would close
  // without asking. Window capture + stopImmediatePropagation so a panel
  // underneath (the cheat sheet editor) never sees the key.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (confirmOpen) keepPicking();
      // An open filter drawer is the innermost layer: Escape closes it first.
      else if (railFolds && railOpen) closeRail();
      else if (!pending && requestClose()) onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmOpen, pending, hasChanges, isPhone, onClose, railFolds, railOpen]);

  const hasSide = Boolean(renderPreview || footer);

  const confirmButton = (
    <button
      type="button"
      className="primary-button piece-picker__confirm"
      onClick={confirm}
      disabled={!canConfirm}
      aria-busy={pending || undefined}
    >
      {confirmLabel}
    </button>
  );

  const searchField = (
    <input
      ref={searchRef}
      className="piece-picker__search"
      type="search"
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      aria-label="Search pieces"
      placeholder={composer ? "Search…" : "Search by name, color, fabric, tag…"}
      enterKeyHint="search"
      autoComplete="off"
    />
  );

  /* Always mounted, so the limit notice is announced when it appears. */
  const notices = (
    <div className="piece-picker__notices" aria-live="polite">
      {notice}
      {atLimit && (
        <p className="piece-picker__notice">
          {count > maxPieces
            ? `That’s more than the limit of ${maxPieces} pieces. Remove ${count - maxPieces} to save.`
            : `That’s the limit of ${maxPieces} pieces. Remove one to pick another.`}
        </p>
      )}
    </div>
  );

  const gridPane = (
    <section className="piece-picker__grid-pane" aria-label="Wardrobe pieces">
      {visible.length ? (
        <div className="piece-picker__grid">
          {visible.map(({ item }) => {
            const isSelected = selected.has(item.id);
            // Only unselected pieces are ever blocked: a picked piece must
            // never grey itself out (see shared/outfit-rules.mjs).
            const reason = isSelected ? null
              : (coverage && blockedReason(item, coverage)) || (atLimit ? `already ${maxPieces} pieces picked` : null);
            const blocked = Boolean(reason);
            const variantId = selected.get(item.id) ?? item.defaultVariantId;
            return (
              <div key={item.id} className={`piece-picker__card${isSelected ? " is-selected" : ""}${blocked ? " is-blocked" : ""}`}>
                <button
                  type="button"
                  className="piece-picker__card-button"
                  aria-pressed={isSelected}
                  aria-disabled={blocked || undefined}
                  title={blocked ? `${item.name} — ${reason}` : item.name}
                  onClick={() => !blocked && toggle(item)}
                >
                  <span className="piece-picker__art" data-part={item.part}>
                    <OptimizedImage src={variantImage(item, variantId)} alt="" sizes="(max-width: 860px) 33vw, 160px" />
                    <span className="piece-picker__check" aria-hidden="true"><Check size={13} weight="bold" /></span>
                  </span>
                  <span className="piece-picker__label">
                    <span className="piece-picker__name">{item.name || "Untitled piece"}</span>
                    <span className="piece-picker__type">{CATEGORY_LABEL[item.part] || "Other"}</span>
                  </span>
                </button>
                {/* Outside the card button: nested buttons are invalid. */}
                {showVariants && isSelected && item.variants?.length > 1 && (
                  <div className="piece-picker__variants" role="group" aria-label={`How to wear ${item.name}`}>
                    {item.variants.map((variant) => {
                      const thumbnail = variantOwnImage(item, variant.id);
                      const active = selected.get(item.id) === variant.id;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          className={active ? "is-active" : ""}
                          aria-pressed={active}
                          title={variant.name}
                          aria-label={variant.name}
                          onClick={() => selectVariant(item.id, variant.id)}
                        >
                          {thumbnail
                            ? <OptimizedImage src={thumbnail} alt="" sizes="40px" />
                            : <span className="piece-picker__variant-pending" aria-hidden="true">{variant.name?.slice(0, 1)}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="piece-picker__empty">
          <p>No pieces match</p>
          <button type="button" className="secondary-button" onClick={clearFilters}>Clear filters</button>
        </div>
      )}
    </section>
  );

  const confirmDialog = confirmOpen && (
    <ConfirmDialog
      eyebrow="Unsaved changes"
      title="Discard this selection?"
      description="Your changes to the selected pieces haven’t been saved."
      keepLabel="Keep picking"
      discardLabel="Discard changes"
      onKeep={keepPicking}
      onDiscard={discard}
    />
  );

  const panelProps = {
    ariaLabel: title,
    onClose,
    onRequestClose: requestClose,
    closeRef,
    overlayClassName: "piece-picker-overlay",
    entryClassName: "piece-picker-entry",
    panelClassName: `piece-picker-panel${composer ? " is-composer" : ""}`,
    focusTrap: true,
    swipeToClose: false,
    closeDisabled: pending || confirmOpen,
  };

  if (composer) {
    const railHidden = railFolds && !railOpen;
    const railTitleId = `${railId}-title`;
    const categoriesTitleId = `${railId}-categories`;
    const tagsTitleId = `${railId}-tags`;
    const summaryText = summary || "All pieces";
    return (
      <ViewerPanel {...panelProps}>
        <div className="piece-picker piece-picker--composer" inert={confirmOpen || undefined}>
          <header className="piece-picker__header">
            <h2 className="piece-picker__title">{title}</h2>
            <span className="piece-picker__close-spacer" aria-hidden="true" />
          </header>

          <div className={`piece-picker__workspace${railFolds ? " is-folded" : ""}${railOpen ? " is-rail-open" : ""}`}>
            {/* The filter column. On a narrow window it folds into a drawer
                opened by the toggle above the grid, which keeps the active
                filter in view. */}
            <div
              ref={railRef}
              id={railId}
              className="piece-picker__rail"
              role="region"
              aria-labelledby={railTitleId}
              hidden={railHidden}
            >
              <div className="piece-picker__rail-head">
                <h3 className="piece-picker__rail-title" id={railTitleId}>Filters</h3>
                {railFolds && (
                  <button type="button" className="piece-picker__rail-close" aria-label="Close filters" onClick={() => closeRail()}>
                    <X size={16} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </div>
              {searchField}
              <p className="piece-picker__rail-heading" id={categoriesTitleId}>Categories</p>
              <div className="piece-picker__categories" role="radiogroup" aria-labelledby={categoriesTitleId}>
                {categories.map((entry, position) => {
                  const checked = category === entry.id;
                  return (
                    <button
                      key={entry.id}
                      ref={(node) => { if (node) categoryRefs.current.set(entry.id, node); else categoryRefs.current.delete(entry.id); }}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={checked ? 0 : -1}
                      className={`piece-picker__category${checked ? " is-active" : ""}`}
                      aria-label={`${entry.label}, ${entry.count} ${entry.count === 1 ? "piece" : "pieces"}`}
                      onClick={() => pickCategory(entry.id)}
                      onKeyDown={(event) => onCategoryKeyDown(event, position)}
                    >
                      <span className="piece-picker__category-label">{entry.label}</span>
                      <span className="piece-picker__category-count" aria-hidden="true">{entry.count}</span>
                    </button>
                  );
                })}
              </div>
              {tagCounts.length > 0 && (
                <>
                  <p className="piece-picker__rail-heading" id={tagsTitleId}>Tags</p>
                  <div className="piece-picker__rail-tags" role="group" aria-labelledby={tagsTitleId}>
                    {tagCounts.map((chip) => {
                      const active = activeTags.some((tag) => tagKey(tag) === tagKey(chip.tag));
                      return (
                        <button
                          key={tagKey(chip.tag)}
                          type="button"
                          className={`piece-picker__chip${active ? " is-active" : ""}`}
                          aria-pressed={active}
                          onClick={() => toggleTag(chip.tag)}
                        >
                          #{chip.tag} <span className="piece-picker__chip-count">{chip.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              {filtersOn && (
                <button type="button" className="piece-picker__rail-clear" onClick={clearFilters}>Clear filters</button>
              )}
            </div>
            {railFolds && railOpen && <div className="piece-picker__rail-scrim" aria-hidden="true" onClick={() => closeRail()} />}

            {/* Behind an open drawer nothing is reachable: the drawer closes by its X, Escape or the scrim. */}
            <div className="piece-picker__main" inert={(railFolds && railOpen) || undefined}>
              {railFolds && (
                <div className="piece-picker__toolbar">
                  <button
                    ref={railToggleRef}
                    type="button"
                    className={`piece-picker__rail-toggle${filtersOn ? " is-filtered" : ""}`}
                    aria-label={`Filters, ${summary || "all pieces"}`}
                    aria-expanded={railOpen}
                    aria-controls={railId}
                    onClick={() => (railOpen ? closeRail() : openRail())}
                  >
                    <Funnel size={16} weight={filtersOn ? "fill" : "regular"} aria-hidden="true" />
                    <span className="piece-picker__rail-toggle-label">Filters</span>
                    <span className="piece-picker__rail-toggle-summary">{summaryText}</span>
                  </button>
                  <span className="piece-picker__visible-count">{visible.length} {visible.length === 1 ? "piece" : "pieces"}</span>
                </div>
              )}
              {notices}
              {gridPane}
            </div>
          </div>

          {/* The tray: what the outfit is made of, where you finish it. */}
          <section className="piece-picker__tray" aria-label="Chosen pieces" inert={(railFolds && railOpen) || undefined}>
            <div className="piece-picker__tray-pieces">
              {selectedPieces.length ? (
                <ul className="piece-picker__tray-list" ref={trayListRef}>
                  {selectedPieces.map((piece, index) => (
                    <li key={piece.id}>
                      <button
                        type="button"
                        className="piece-picker__tray-piece"
                        aria-label={`Remove ${piece.name || "Untitled piece"}`}
                        title={`Remove ${piece.name || "Untitled piece"}`}
                        onClick={() => removeFromTray(piece.id, index)}
                      >
                        <OptimizedImage src={piece.image} alt="" sizes="56px" />
                        <span className="piece-picker__tray-remove" aria-hidden="true"><X size={10} weight="bold" /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="piece-picker__tray-hint" ref={trayHintRef} tabIndex={-1}>{emptyHint}</p>
              )}
              {/* Always mounted (a live region); silent beside the empty hint, which already says it. */}
              <span className="piece-picker__tray-count" aria-live="polite">{count ? `${count} ${count === 1 ? "piece" : "pieces"}` : ""}</span>
            </div>
            <div className="piece-picker__tray-finish">
              {footer && <div className="piece-picker__tray-footer">{footer}</div>}
              {confirmButton}
            </div>
          </section>
        </div>
        {confirmDialog}
      </ViewerPanel>
    );
  }

  return (
    <ViewerPanel {...panelProps}>
      <div className="piece-picker" inert={confirmOpen || undefined}>
        <header className="piece-picker__header">
          <h2 className="piece-picker__title">{title}</h2>
          <span className="piece-picker__count" aria-live="polite">{count} selected</span>
          {confirmButton}
          <span className="piece-picker__close-spacer" aria-hidden="true" />
        </header>

        <div className="piece-picker__filters">
          {searchField}
          <div className="piece-picker__chips" role="group" aria-label="Filter by category">
            {WARDROBE_TYPES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`piece-picker__chip${category === entry.id ? " is-active" : ""}`}
                aria-pressed={category === entry.id}
                onClick={() => setCategory(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          {tagChips.length > 0 && (
            <div className="piece-picker__chips piece-picker__tags" role="group" aria-label="Filter by tag">
              {tagChips.map((chip) => {
                const active = activeTags.some((tag) => tagKey(tag) === tagKey(chip.tag));
                return (
                  <button
                    key={tagKey(chip.tag)}
                    type="button"
                    className={`piece-picker__chip${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => toggleTag(chip.tag)}
                  >
                    #{chip.tag} <span className="piece-picker__chip-count">{chip.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {notices}

        <div className="piece-picker__body">
          {gridPane}

          {hasSide && (
            <aside className={`piece-picker__side${trayOpen ? " is-open" : ""}`}>
              {isPhone && (
                <button
                  type="button"
                  className="piece-picker__tray-toggle"
                  aria-expanded={trayOpen}
                  aria-controls={trayId}
                  onClick={() => setTrayOpen((open) => !open)}
                >
                  <span>{count} selected</span>
                  <CaretUp size={16} weight="bold" aria-hidden="true" className="piece-picker__tray-caret" />
                </button>
              )}
              <div id={trayId} className="piece-picker__side-content" hidden={isPhone && !trayOpen}>
                {renderPreview && <div className="piece-picker__preview">{renderPreview(selectedPieces)}</div>}
                {footer && <div className="piece-picker__footer">{footer}</div>}
              </div>
            </aside>
          )}
        </div>
      </div>

      {confirmDialog}
    </ViewerPanel>
  );
}
