import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Progress } from "@/components/ui/progress";
import { formatTransfer } from "./cloudflare-r2-storage.js";

const INDETERMINATE_PHASES = new Set(["scanning", "swapping"]);

/**
 * A progress bar on `ui/progress` (Base UI, `role="progressbar"`), with the
 * semantics the native `<progress>` had: `aria-label`, `aria-valuenow` = value,
 * `aria-valuemin` 0, `aria-valuemax` = max, and `max` 1 when omitted (Base UI
 * would say 100). `value` null (or omitted) is indeterminate: no
 * `aria-valuenow`, and the bar slides.
 *
 * `valueText` becomes `aria-valuetext`. Without it a determinate bar reads its
 * percentage (as `<progress>` did) and an indeterminate one has none: Base UI's
 * English "indeterminate progress" never reaches the Italian panels.
 */
export function ProgressBar({ label, value = null, max = 1, valueText, className, ...props }) {
  return (
    <Progress
      aria-label={label}
      value={value}
      max={max}
      getAriaValueText={(formatted, raw) => valueText ?? (raw == null ? undefined : formatted)}
      className={cn("*:data-[slot=progress-track]:h-1.5", className)}
      {...props}
    />
  );
}

/**
 * A bar with its text line under it (`.r2-transfer` before S13): what Local
 * backup's upload and stages draw, without a live region. `children` go after
 * the line (TransferProgress puts its live region there).
 */
export function TransferBar({ label, value = null, max, valueText, line, className, children }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <ProgressBar label={label} value={value} max={max} valueText={valueText} />
      <p className="m-0 text-xs text-foreground tabular-nums wrap-anywhere">{line}</p>
      {children}
    </div>
  );
}

/**
 * The progress of one transfer (upload or download): a bar on the bytes,
 * indeterminate without totals or while scanning/swapping, and the text line
 * from `formatTransfer`. Screen readers hear only every 10% and the phase
 * changes (a separate polite live region), never every poll.
 */
export function TransferProgress({ transfer, label, indeterminate = false }) {
  const text = formatTransfer(transfer);
  const [announcement, setAnnouncement] = useState("");
  const lastRef = useRef({ phase: null, decile: -1 });
  const ratio = text?.ratio;
  const unknown = indeterminate || !text || ratio === null || INDETERMINATE_PHASES.has(transfer?.phase);

  useEffect(() => {
    if (!text) { lastRef.current = { phase: null, decile: -1 }; return; }
    const decile = ratio === null ? -1 : Math.floor(ratio * 10);
    const last = lastRef.current;
    if (transfer.phase !== last.phase || decile > last.decile) {
      setAnnouncement(ratio === null ? text.label : `${text.label}: ${Math.round(ratio * 100)}%`);
      lastRef.current = { phase: transfer.phase, decile };
    }
  }, [text?.label, transfer?.phase, ratio]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <TransferBar
      label={label}
      value={unknown ? null : Math.min(transfer.doneBytes, transfer.bytes)}
      max={unknown ? undefined : Math.max(1, transfer.bytes)}
      valueText={text?.line || label}
      line={text?.line || label}
    >
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </TransferBar>
  );
}
