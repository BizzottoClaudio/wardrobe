import { useEffect, useRef, useSyncExternalStore } from "react";
import { createLocalBackupController } from "../local-backup.js";

/**
 * The controller behind Settings › Export and import. SettingsModal keeps it
 * running while the window is closed: an import, once confirmed, runs on the
 * server, and the rest of the app has to wait for it wherever the user is.
 * `onArchiveChanged` reloads the app's data after an import;
 * `onMaintenanceChange(active, error)` lets the rest of the app wait.
 */
export function useLocalBackup({ onArchiveChanged, onMaintenanceChange } = {}) {
  const callbacks = useRef({ onArchiveChanged, onMaintenanceChange });
  callbacks.current = { onArchiveChanged, onMaintenanceChange };
  const controllerRef = useRef(null);
  if (!controllerRef.current) {
    controllerRef.current = createLocalBackupController({
      onArchiveChanged: () => callbacks.current.onArchiveChanged?.(),
      onMaintenanceChange: (active, error) => callbacks.current.onMaintenanceChange?.(active, error),
    });
  }
  const controller = controllerRef.current;
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => {
    void controller.start();
    return () => {
      controller.stop();
      callbacks.current.onMaintenanceChange?.(false, null);
    };
  }, [controller]);
  return { controller, snapshot };
}
