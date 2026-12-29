import { useEffect } from "react";
import { OverviewPieces } from "./overview-pieces.jsx";
import { OutfitsSection } from "./outfits.jsx";
import { CheatSheetsArea } from "./cheat-sheets.jsx";
import { useSidebar } from "@/components/ui/sidebar";
import { OVERVIEW_SECTIONS as SECTIONS } from "./overview-sections.js";
import "./overview.css";

// Overview is the home of everything that groups pieces. App owns which section
// is active; it is chosen in the sidebar, or with the tabs here when the sidebar
// does not list the sections (phone, or collapsed to icons). Inactive
// sections unmount, except CheatSheetsArea, which stays rendered with an
// `active` flag so an open editor (and its unsaved draft) survives a switch.
export function Overview({
  items,
  premiumAllowed = true,
  provider = null,
  loading = false,
  error = "",
  selectedItemId = null,
  onOpenItem,
  onItemsUpdated,
  onSelectionChange,
  section = "outfits",
  onSectionChange,
  colorProfile,
  onOpenColorQuiz,
  openOutfitId,
  onOutfitOpened,
  archiveGeneration,
}) {
  const { isMobile, state: sidebarState } = useSidebar();
  const showTabs = isMobile || sidebarState === "collapsed";

  // Only Pieces has a selection. Runs after OverviewPieces unmounts, so the top
  // bar never stays hidden on Outfits or Cheat sheets for a selection that is gone.
  useEffect(() => {
    if (section !== "pieces") onSelectionChange?.(0);
  }, [section, onSelectionChange]);

  // Automatic activation: arrows, Home and End select the tab they land on.
  const handleTabKeyDown = (event) => {
    const current = SECTIONS.findIndex(({ id }) => id === section);
    let next;
    if (event.key === "ArrowRight") next = (current + 1) % SECTIONS.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + SECTIONS.length) % SECTIONS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = SECTIONS.length - 1;
    else return;
    event.preventDefault();
    const { id } = SECTIONS[next];
    onSectionChange?.(id);
    document.getElementById(`overview-tab-${id}`)?.focus();
  };

  return (
    <main className="overview-page">
      {/* The view's title is PageHeader's <h1> (desktop) or MobileHeadRow's (phone). */}
      {showTabs && <header className="overview-header">
        <div className="overview-subnav" role="tablist" aria-label="Overview sections" onKeyDown={handleTabKeyDown}>
          {SECTIONS.map(({ id, label }) => {
            const active = id === section;
            return (
              <button
                key={id}
                id={`overview-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="overview-panel"
                tabIndex={active ? 0 : -1}
                className={active ? "is-active" : ""}
                onClick={() => onSectionChange?.(id)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </header>}

      {/* One element with or without the tabs: collapsing the sidebar must not
          remount a section (search, selection, an open draft). */}
      <div id="overview-panel" {...(showTabs && { role: "tabpanel", "aria-labelledby": `overview-tab-${section}` })}>
        {section === "outfits" && (
          <OutfitsSection
            items={items}
            premiumAllowed={premiumAllowed}
            provider={provider}
            colorProfile={colorProfile}
            onOpenColorQuiz={onOpenColorQuiz}
            openOutfitId={openOutfitId}
            onOutfitOpened={onOutfitOpened}
            archiveGeneration={archiveGeneration}
          />
        )}
        {section === "pieces" && (
          <OverviewPieces
            items={items}
            loading={loading}
            error={error}
            selectedItemId={selectedItemId}
            onOpenItem={onOpenItem}
            onItemsUpdated={onItemsUpdated}
            onSelectionChange={onSelectionChange}
          />
        )}
        <CheatSheetsArea items={items} premiumAllowed={premiumAllowed} provider={provider} active={section === "sheets"} onSaved={() => onSectionChange?.("sheets")} />
      </div>
    </main>
  );
}
