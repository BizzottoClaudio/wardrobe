/**
 * The page header above 860px (D3): the view's title on the left, the page's
 * only <h1> on desktop, and the global actions (Import or Add Inspo, Mirror)
 * on the right. Sticky, on the same translucent chrome the old top bar had.
 *
 * At phone width it has no box (`display: contents`): the title is
 * MobileHeadRow's, and the actions row is lifted out by mobile-chrome.css to
 * float above BottomNav, exactly as before.
 *
 * Two things the old `.app-top-bar` rules explained and that still hold:
 * - The blur sits on ::before, never on the header itself. A backdrop-filter
 *   (or a transform, a filter) makes an element the containing block of its
 *   position:fixed descendants, and the Import and Mirror popovers and their
 *   backdrops are exactly that: they would be clipped to the header.
 * - `z-30` is what keeps those popovers above the sidebar (`fixed`, z-10):
 *   they paint inside this header's stacking context. No ancestor up to the
 *   root may add a z-index, transform, filter or isolation (see AppShell).
 */
export function PageHeader({ title, children }) {
  return (
    <div
      data-skin-part="page-header"
      className={[
        "phone:contents",
        // min-h-16: the height with the actions, kept when maintenance hides
        // them so the page below does not jump.
        "desktop:sticky desktop:top-0 desktop:z-30 desktop:flex desktop:min-h-16 desktop:flex-wrap desktop:items-center desktop:justify-between desktop:gap-x-6 desktop:gap-y-2.5 desktop:px-(--page-x) desktop:py-3.5",
        // The frost, behind the content of the header.
        "desktop:before:absolute desktop:before:inset-0 desktop:before:-z-1 desktop:before:bg-(--glass-chrome) desktop:before:backdrop-filter-(--glass-blur)",
        "desktop:reduce-transparency:before:bg-(--paper-raised) desktop:reduce-transparency:before:backdrop-filter-none",
        "desktop:contrast-more:before:border-b desktop:contrast-more:before:border-(--ink-muted) desktop:contrast-more:before:bg-(--paper-raised)",
        // The edge fades into the page instead of ending on a hard rule.
        "desktop:after:pointer-events-none desktop:after:absolute desktop:after:inset-x-0 desktop:after:top-full desktop:after:h-6 desktop:after:bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--paper)_55%,transparent),transparent)]",
      ].join(" ")}
    >
      <h1 className="m-0 text-[29px] leading-[1.05] font-medium tracking-(--track-display) text-(--ink) phone:hidden">
        {title}
      </h1>
      {children}
    </div>
  );
}
