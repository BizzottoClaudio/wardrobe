import { useEffect } from "react";
import { OverviewPieces } from "./overview-pieces.jsx";
import { OutfitsSection } from "./outfits.jsx";
import { CheatSheetsArea } from "./cheat-sheets.jsx";
import { useIsPhone } from "./hooks/useIsPhone.js";
import { SectionTabs, sectionTabId } from "./components/SectionTabs.jsx";
import { PageActionButtons, usePageActionsValue } from "./components/page-actions.jsx";
import { OUTFITS_TABS } from "./navigation.js";
import "./overview.css";

const NOUNS = { outfits: ["outfit", "outfits"], sheets: ["cheat sheet", "cheat sheets"] };

/**
 * The phone's first row on Outfits and Cheat sheets: the count the page
 * declares, and its actions (Suggest outfit, + Outfit; + Cheat sheet). On
 * desktop the same declaration is in the page header.
 */
function PhonePageRow({ section }) {
  const declared = usePageActionsValue();
  if (!declared) return null;
  const [one, many] = NOUNS[section];
  return (
    <header className="overview-panel-head">
      <p className="piece-count">{Number.isInteger(declared.count) ? `${declared.count} ${declared.count === 1 ? one : many}` : ""}</p>
      <div className="overview-panel-head__actions"><PageActionButtons actions={declared} variant="row" /></div>
    </header>
  );
}

/**
 * Outfits and Cheat sheets (N1): two pages in the desktop sidebar, two tabs of
 * the phone's Outfits entry. One component for both so that switching keeps
 * CheatSheetsArea mounted (it stays rendered with an `active` flag, so an open
 * editor and its unsaved draft survive the switch). App owns which one shows.
 * Each section declares its own actions with <PageActions>.
 */
export function Overview({
  items,
  premiumAllowed = true,
  provider = null,
  section = "outfits",
  onSectionChange,
  colorProfile,
  onOpenColorQuiz,
  openOutfitId,
  onOutfitOpened,
  archiveGeneration,
}) {
  const isPhone = useIsPhone();

  return (
    <main className="overview-page">
      {/* The title is PageHeader's <h1> (desktop) or MobileHeadRow's (phone). */}
      {isPhone && (
        <header className="overview-header">
          <SectionTabs
            tabs={OUTFITS_TABS}
            current={section}
            onSelect={(id) => onSectionChange?.(id)}
            label="Outfits and cheat sheets"
            idPrefix="overview"
            panelId="overview-panel"
          />
        </header>
      )}

      {/* One element with or without the tabs: crossing the breakpoint must not
          remount a section (an open draft). */}
      <div id="overview-panel" {...(isPhone && { role: "tabpanel", "aria-labelledby": sectionTabId("overview", section) })}>
        {isPhone && <PhonePageRow section={section} />}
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
        <CheatSheetsArea items={items} premiumAllowed={premiumAllowed} provider={provider} active={section === "sheets"} onSaved={() => onSectionChange?.("sheets")} />
      </div>
    </main>
  );
}

/**
 * Wardrobe › Pieces (N1): the view for tidying up, moved here from Overview and
 * unchanged inside (evidence filters, selection and tags). App draws the
 * Gallery | Pieces tabs above it, and the search, sort and categories both
 * views share (G1), inside the same <main> as this view: a <div> here.
 */
export function WardrobePieces({ onSelectionChange, ...props }) {
  // Leaving Pieces ends its selection: the top bar must not stay hidden for it.
  useEffect(() => () => onSelectionChange?.(0), [onSelectionChange]);
  return (
    <div className="overview-page overview-page--embedded">
      <OverviewPieces {...props} onSelectionChange={onSelectionChange} />
    </div>
  );
}
