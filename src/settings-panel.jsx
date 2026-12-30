import { useEffect, useRef } from "react";
import { ViewerPanel } from "./components/ViewerPanel.jsx";
import { AppearanceSettings } from "./appearance-settings.jsx";
import { LocalBackupSettings } from "./local-backup.jsx";
import { AiSettings } from "./onboarding.jsx";
import { SETTINGS_TABS } from "./settings-tabs.js";
import "./settings-modal.css";

/** The Settings window itself, mounted while it is open (see settings-modal.jsx). */
export function SettingsPanel({ controller, snapshot, tab, onTabChange, onClose, aiSetup, aiBadge, onAiSetupChange, onAiModeChange }) {
  const closeButtonRef = useRef(null);
  const tabRefs = useRef({});

  useEffect(() => {
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const onTabKeyDown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = SETTINGS_TABS.findIndex((item) => item.id === tab);
    const next = SETTINGS_TABS[(index + (event.key === "ArrowRight" ? 1 : SETTINGS_TABS.length - 1)) % SETTINGS_TABS.length].id;
    onTabChange(next);
    tabRefs.current[next]?.focus();
  };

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
