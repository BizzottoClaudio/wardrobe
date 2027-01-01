import { WarningCircle } from "@phosphor-icons/react";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

/**
 * Shared status primitives (S13), on the shadcn components of `ui/`.
 *
 * PageStatus — the inline loading / error / empty state used inside every page view.
 *
 * Renders at most one state at a time, in priority order:
 *   error > loading > empty (when no items) > empty-filter (visible items but not when filtered)
 *
 * - error: a destructive Alert with the message;
 * - loading: "Loading {noun}" (no ellipsis) under a Spinner, in an Empty block;
 * - empty / empty-filter: the message in an Empty block.
 *
 * None of them has a role or a live region, exactly as before the migration:
 * the Alert's built-in role="alert" is removed and the Spinner is decorative
 * (registry N25). The block sits on the page's side margin (--page-x), like the
 * old `.status`; pass `className` to change that (Overview › Outfits passes
 * `mx-0`, its section already has the page padding).
 *
 * Props
 * ─────
 * loading         bool   – Show "Loading {noun}" while fetching.
 * error           string – Show error message (destructive Alert).
 * empty           bool   – Show emptyMessage when there is genuinely nothing.
 * emptyMessage    string – Text for the truly-empty state.
 * filterEmpty     bool   – Show filterEmptyMessage when a category filter hides everything.
 * filterEmptyMessage string – Text when the filtered view is empty (default "No items in this category.").
 * noun            string – Used in the default loading string (e.g. "inspo", "outfits").
 * className       string – Extra classes on the rendered block (merged, so `mx-0` wins).
 */
export function PageStatus({
  loading,
  error,
  empty,
  emptyMessage,
  filterEmpty,
  filterEmptyMessage = "No items in this category.",
  noun = "items",
  className,
}) {
  if (error) {
    return (
      <Alert variant="destructive" role={undefined} data-page-status="error" className={cn("mx-(--page-x) my-8 w-auto", className)}>
        <WarningCircle aria-hidden="true" />
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (loading) {
    return (
      <PageStatusBlock state="loading" className={className}>
        <EmptyMedia className="mb-0 text-muted-foreground">
          <DecorativeSpinner className="size-5" />
        </EmptyMedia>
        <EmptyDescription>Loading {noun}</EmptyDescription>
      </PageStatusBlock>
    );
  }
  if (empty) return <PageStatusBlock state="empty" className={className}><EmptyDescription>{emptyMessage}</EmptyDescription></PageStatusBlock>;
  if (filterEmpty) return <PageStatusBlock state="empty" className={className}><EmptyDescription>{filterEmptyMessage}</EmptyDescription></PageStatusBlock>;
  return null;
}

function PageStatusBlock({ state, className, children }) {
  return (
    <Empty data-page-status={state} className={cn("mx-(--page-x) my-6 w-auto flex-none px-6 py-12", className)}>
      <EmptyHeader>{children}</EmptyHeader>
    </Empty>
  );
}

/**
 * A Spinner beside text that already says what is happening: hidden from
 * screen readers, without the `role="status"` and `aria-label="Loading"` that
 * `ui/spinner` sets (N19 c), so nothing is announced twice.
 */
export function DecorativeSpinner({ className, ...props }) {
  return <Spinner role={undefined} aria-label={undefined} aria-hidden="true" className={className} {...props} />;
}

/**
 * One status line with an optional spinner: what `.local-backup-working` and
 * `.local-backup-spinner` draw today in Settings › Export and import.
 * `role` (and `aria-live`, `lang`…) pass through unchanged, so a line keeps the
 * role it had: `<StatusLine busy role="status">Verifico…</StatusLine>`.
 */
export function StatusLine({ busy = false, className, children, ...props }) {
  return (
    <p className={cn("m-0 flex items-center gap-2 text-sm text-foreground", className)} {...props}>
      {busy && <DecorativeSpinner className="size-3.5 shrink-0" />}
      {busy ? <span className="min-w-0">{children}</span> : children}
    </p>
  );
}

/** The small muted hint under a control or section (`.local-backup-hint` today). */
export const statusHintClassName = "m-0 text-xs text-muted-foreground";
