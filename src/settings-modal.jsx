import { useEffect, useRef } from "react";
import { ViewerPanel } from "./components/ViewerPanel.jsx";
import { AppearanceSettings } from "./appearance-settings.jsx";
import { LocalBackupSettings, useLocalBackup } from "./local-backup.jsx";
import { AiSettings } from "./onboarding.jsx";
import "./settings-modal.css";

/**
 * The Settings tabs, also listed under the Settings entry of the sidebar (D2),
 * except those with `sidebar: false`.
 */
export const SETTINGS_TABS = [
  { id: "ai", label: "AI" },
  { id: "local", label: "Esporta e importa" },
  { id: "appearance", label: "Appearance", sidebar: false },
];

/**
 * Settings behind the gear: one modal with an AI tab, an export and import tab
 * and an Appearance tab (the look this browser wears; no server call).
 * Always mounted, because it owns the local backup controller, which keeps
 * running while the modal is closed: it drives the archive-maintenance lock
 * the rest of the app waits on.
 */
export function SettingsModal({ open, tab, onTabChange, onClose, aiSetup, aiBadge, onAiSetupChange, onAiModeChange, onArchiveChanged, onMaintenanceChange }) {
  const { controller, snapshot } = useLocalBackup({ onArchiveChanged, onMaintenanceChange });
  const closeButtonRef = useRef(null);
  const tabRefs = useRef({});

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  const onTabKeyDown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = SETTINGS_TABS.findIndex((item) => item.id === tab);
    const next = SETTINGS_TABS[(index + (event.key === "ArrowRight" ? 1 : SETTINGS_TABS.length - 1)) % SETTINGS_TABS.length].id;
    onTabChange(next);
    tabRefs.current[next]?.focus();
  };

  if (!open) return null;
  return (
    <ViewerPanel
      title="Settings"
      onClose={onClose}
      closeRef={closeButtonRef}
      overlayClassName="onboarding-overlay settings-overlay"
      entryClassName="onboarding-entry settings-entry"
      panelClassName="onboarding settings-panel"
      focusTrap
    >
      {/* Tighter on a phone, so the tabs keep to one line at 360px. */}
      <div className="settings-tabs max-sm:flex-wrap max-sm:gap-0" role="tablist" aria-label="Settings sections" onKeyDown={onTabKeyDown}>
        {SETTINGS_TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              ref={(element) => { tabRefs.current[item.id] = element; }}
              type="button"
              role="tab"
              id={`settings-tab-${item.id}`}
              aria-controls={`settings-panel-${item.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={`max-sm:px-[7px] max-sm:whitespace-nowrap settings-tab${selected ? " is-active" : ""}`}
              onClick={() => onTabChange(item.id)}
            >
              {item.label}
              {item.id === "ai" && aiBadge}
            </button>
          );
        })}
      </div>

      <div id="settings-panel-ai" role="tabpanel" aria-labelledby="settings-tab-ai" hidden={tab !== "ai"}>
        {/* Mounted only while shown: the key form inside should start empty every time. */}
        {tab === "ai" && <AiSettings setup={aiSetup} onSetupChange={onAiSetupChange} onModeChange={onAiModeChange} />}
      </div>

      <div id="settings-panel-local" role="tabpanel" aria-labelledby="settings-tab-local" hidden={tab !== "local"} lang="it">
        {tab === "local" && <LocalBackupSettings controller={controller} snapshot={snapshot} />}
      </div>

      <div id="settings-panel-appearance" role="tabpanel" aria-labelledby="settings-tab-appearance" hidden={tab !== "appearance"}>
        {tab === "appearance" && <AppearanceSettings />}
      </div>
    </ViewerPanel>
  );
}
