import { useEffect, useRef } from "react";
import { CaretDown, MagnifyingGlass, SortAscending, X } from "@phosphor-icons/react";

const editable = (element) => Boolean(element?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
// A dialog on screen owns the keyboard. Some stay mounted while closed, so only a visible one counts.
const dialogOpen = () => [...document.querySelectorAll("[role=dialog], [role=alertdialog], [aria-modal=true], dialog[open]")]
  .some((element) => (element.checkVisibility ? element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : element.getClientRects().length > 0));

/**
 * Wardrobe's one search row (G1): the search field and the sort, shared by the
 * Gallery and Pieces views. The field is Pieces' search field (.overview-search),
 * now above both views, so switching view keeps what was typed.
 *
 * "/" focuses the field from anywhere on the page when nothing else is being
 * typed in and no dialog is open; Escape clears it, and a second Escape leaves it.
 *
 * @param {object} props
 * @param {string} props.query
 * @param {(query: string) => void} props.onQuery
 * @param {string} props.sort
 * @param {{id: string, label: string}[]} props.sorts
 * @param {(sort: string) => void} props.onSort
 * @param {string} [props.status]  What the search found, for screen readers.
 * @param {boolean} [props.disabled]
 */
export function WardrobeToolbar({ query, onQuery, sort, sorts, onSort, status = "", disabled = false }) {
  const inputRef = useRef(null);
  const current = sorts.find((entry) => entry.id === sort) ?? sorts[0];

  useEffect(() => {
    const focusSearch = (event) => {
      if (event.key !== "/" || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (editable(event.target) || dialogOpen()) return;
      const input = inputRef.current;
      if (!input || input.disabled || !input.getClientRects().length) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const onKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (query) onQuery("");
    else event.currentTarget.blur();
  };

  return (
    <div className="gallery-toolbar">
      <div className="overview-search gallery-search" role="search">
        <MagnifyingGlass size={19} weight="regular" aria-hidden="true" />
        <label className="sr-only" htmlFor="wardrobe-search-input">Search your wardrobe</label>
        <input
          ref={inputRef}
          id="wardrobe-search-input"
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search by name, color, fabric…"
          aria-keyshortcuts="/"
          autoComplete="off"
          spellCheck="false"
          enterKeyHint="search"
          disabled={disabled}
        />
        {query && (
          <button type="button" className="overview-search__clear" aria-label="Clear search" onClick={() => { onQuery(""); inputRef.current?.focus(); }}>
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* The select lies over the whole pill: a phone opens its own picker, a
          keyboard gets a plain select, and the pill only draws the choice. */}
      <div className="gallery-sort" data-disabled={disabled || undefined}>
        <SortAscending className="gallery-sort__icon" size={17} weight="regular" aria-hidden="true" />
        <span className="gallery-sort__label" aria-hidden="true">{current.label}</span>
        <CaretDown className="gallery-sort__caret" size={12} weight="bold" aria-hidden="true" />
        <select
          className="gallery-sort__select"
          aria-label="Sort pieces"
          value={current.id}
          onChange={(event) => onSort(event.target.value)}
          disabled={disabled}
        >
          {sorts.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
    </div>
  );
}
