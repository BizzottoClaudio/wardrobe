/**
 * A page's views as tabs (N1): Wardrobe's Gallery | Pieces everywhere, and the
 * phone's Outfits | Cheat sheets. Automatic activation: arrows, Home and End
 * select the tab they land on. The panel is the caller's, with
 * `id={panelId}`, `role="tabpanel"` and `aria-labelledby={tabId(current)}`.
 *
 * @param {object} props
 * @param {{id: string, label: string, count?: number|null}[]} props.tabs
 * @param {string} props.current
 * @param {(id: string) => void} props.onSelect
 * @param {string} props.label      The tablist's accessible name.
 * @param {string} props.idPrefix   Tab ids are `${idPrefix}-tab-${id}`.
 * @param {string} props.panelId
 */
export function SectionTabs({ tabs, current, onSelect, label, idPrefix, panelId, className = "" }) {
  const tabId = (id) => `${idPrefix}-tab-${id}`;
  const handleKeyDown = (event) => {
    const index = tabs.findIndex(({ id }) => id === current);
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    const { id } = tabs[next];
    onSelect(id);
    document.getElementById(tabId(id))?.focus();
  };

  return (
    <div className={`overview-subnav ${className}`.trim()} role="tablist" aria-label={label} onKeyDown={handleKeyDown}>
      {tabs.map(({ id, label: tabLabel, hint }) => {
        const active = id === current;
        return (
          <button
            key={id}
            id={tabId(id)}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            className={active ? "is-active" : ""}
            title={hint}
            onClick={() => onSelect(id)}
          >
            {tabLabel}
          </button>
        );
      })}
    </div>
  );
}

export const sectionTabId = (idPrefix, id) => `${idPrefix}-tab-${id}`;
