import { cn } from "cn";
import { Progress } from "@/components/ui/progress";

/**
 * A progress bar on `ui/progress` (Base UI, `role="progressbar"`), with the
 * semantics the native `<progress>` had: `aria-label`, `aria-valuenow` = value,
 * `aria-valuemin` 0, `aria-valuemax` = max, and `max` 1 when omitted (Base UI
 * would say 100). `value` null (or omitted) is indeterminate: no
 * `aria-valuenow`, and the bar slides.
 *
 * `valueText` becomes `aria-valuetext`. Without it a determinate bar reads its
 * percentage (as `<progress>` did) and an indeterminate one has none, rather
 * than Base UI's generic "indeterminate progress": the line under the bar
 * already says what is happening.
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

/** A bar with its text line under it: the upload and the stages of an import. No live region. */
export function TransferBar({ label, value = null, max, valueText, line, className }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <ProgressBar label={label} value={value} max={max} valueText={valueText} />
      <p className="m-0 text-xs text-foreground tabular-nums wrap-anywhere">{line}</p>
    </div>
  );
}
