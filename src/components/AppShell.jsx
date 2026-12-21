import { useCallback, useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useIsPhone } from "../hooks/useIsPhone.js";

// Open (true) or collapsed to icons (false), remembered by this browser (D4).
// Deliberately not in browser-state.js: that follows the archive, and the
// sidebar is a property of the window it is drawn in.
const SIDEBAR_OPEN_KEY = "wardrobe:sidebar-open";

function readSidebarOpen() {
  try {
    return localStorage.getItem(SIDEBAR_OPEN_KEY) !== "false";
  } catch {
    return true;
  }
}

/**
 * The app's frame: the sidebar on the left (from 861px; on a phone there is
 * none and BottomNav navigates, D1), the content column, and the surfaces that
 * outlive an archive change.
 *
 * App puts `key={archiveGeneration}` on the root it passes as `children`, so
 * only that subtree remounts when the archive changes. Everything here sits
 * outside it: the sidebar provider (its open/collapsed state), the sidebar,
 * and `overlays` (Settings, which owns the Google Drive and Cloudflare R2
 * controllers).
 *
 * Neither wrapper of the content carries a z-index, transform, filter or
 * isolation: the Import and Mirror popovers live in the page header's stacking
 * context and must keep painting above the sidebar (`fixed`, z-10).
 */
export function AppShell({ sidebar, overlays, children }) {
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(readSidebarOpen);
  const onOpenChange = useCallback((next) => {
    setOpen(next);
    try { localStorage.setItem(SIDEBAR_OPEN_KEY, String(next)); } catch { /* private mode: this window only */ }
  }, []);

  return (
    <SidebarProvider open={open} onOpenChange={onOpenChange}>
      {!isPhone && sidebar}
      {/* Not SidebarInset: that is a <main>, and PageShell and Overview have their own. */}
      <div className="min-w-0 flex-1">{children}</div>
      {/* Legacy markup rendered in place (offline notices, R2 activity chip): a
          `legacy-ui` root without a box (N9). */}
      <div className="legacy-ui contents">{overlays}</div>
    </SidebarProvider>
  );
}
