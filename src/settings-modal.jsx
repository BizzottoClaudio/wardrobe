import { deferred } from "./deferred.jsx";
import { useLocalBackup } from "./hooks/useLocalBackup.js";

export { SETTINGS_TABS } from "./settings-tabs.js";
export const SettingsPanel = deferred(() => import("./settings-panel.jsx"), "SettingsPanel");

/**
 * Settings behind the gear: one modal with an AI tab, an export and import tab
 * and an Appearance tab (the look this browser wears; no server call).
 * Always mounted, because it owns the local backup controller, which keeps
 * running while the modal is closed: it drives the archive-maintenance lock
 * the rest of the app waits on.
 */
export function SettingsModal({ open, onArchiveChanged, onMaintenanceChange, ...panel }) {
  const { controller, snapshot } = useLocalBackup({ onArchiveChanged, onMaintenanceChange });
  return open ? <SettingsPanel controller={controller} snapshot={snapshot} {...panel} /> : null;
}
