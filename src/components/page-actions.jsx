import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * How a page declares its actions (N1). Each page has one title and, at the
 * top, its one primary action; a page may add secondary actions beside it.
 *
 *   <PageActions
 *     count={outfits.length}            // optional: shown beside the title and in the sidebar
 *     primary={{ id: "new-outfit", label: "Outfit", ariaLabel: "New outfit", icon: Plus,
 *                onActivate: openNewOutfit, disabled: !items.length, hint: "…", haspopup: "dialog" }}
 *     secondary={[{ id: "suggest", label: "Suggest outfit", icon: Lightbulb, ai: true, onActivate: … }]}
 *   />
 *
 * (or `usePageActions({ count, primary, secondary })` from a component that is
 * mounted exactly while its page shows). Render it only while the page's
 * collection shows: a page that opens a detail of its own (an open suitcase)
 * stops declaring, and the header empties.
 *
 * Where they show:
 *   desktop  the page header, right of the title (PageHeader + PageActionButtons)
 *   phone    the page's first row: PageShell's meta row, or Overview's row
 * N2 (the phone's single +) reads `primary` from the same place and calls its
 * `onActivate`. Wardrobe declares Add clothes with `inHeader: false`: the
 * import chip already shows it, with the import's progress.
 *
 * Handlers are read at call time, so a page may pass fresh closures on every
 * render without re-registering; the declaration is re-published only when a
 * shown field (label, count, disabled, …) changes.
 *
 * An action: { id, label, icon?, onActivate(event), disabled?, hint? (tooltip),
 * ariaLabel?, haspopup?, className?, ai? (the AI beam of Suggest and Mirror),
 * inHeader? (false: declared for N2 only) }.
 */
const PageActionsContext = createContext(null);
const PageActionsValue = createContext(null);

/** App's side: the current declaration and the function pages publish through. */
export function usePageActionsRegistry() {
  const [entry, setEntry] = useState(null);
  const publish = useCallback((token, actions) => {
    setEntry((current) => {
      if (actions) return { token, actions };
      return current?.token === token ? null : current;
    });
  }, []);
  return [entry?.actions ?? null, publish];
}

/** Pages publish through `publish`; the shell (PageShell, Overview) reads `actions`. */
export function PageActionsProvider({ publish, actions, children }) {
  return (
    <PageActionsContext.Provider value={publish}>
      <PageActionsValue.Provider value={actions}>{children}</PageActionsValue.Provider>
    </PageActionsContext.Provider>
  );
}

const signatureOf = (actions) => JSON.stringify(actions, (key, value) => {
  if (key === "icon") return value?.displayName ?? (value ? "icon" : null);
  return typeof value === "function" ? undefined : value;
});

export function usePageActions(actions) {
  const publish = useContext(PageActionsContext);
  const latest = useRef(actions);
  latest.current = actions;
  const token = useMemo(() => ({}), []);
  const signature = signatureOf(actions);

  useLayoutEffect(() => {
    if (!publish) return;
    const bind = (action, pick) => action && {
      ...action,
      onActivate: (event) => pick(latest.current)?.onActivate?.(event),
    };
    const { primary, secondary = [] } = latest.current;
    publish(token, {
      ...latest.current,
      primary: bind(primary, (current) => current.primary),
      secondary: secondary.filter(Boolean).map((action) => bind(action, (current) => current.secondary?.find((entry) => entry?.id === action.id))),
    });
  }, [publish, token, signature]);

  useLayoutEffect(() => () => publish?.(token, null), [publish, token]);
}

/** The declarative form of usePageActions. Renders nothing. */
export function PageActions(props) {
  usePageActions(props);
  return null;
}

function ActionButton({ action, primary, variant }) {
  const Icon = action.icon;
  const row = variant === "row" && primary;
  const className = [
    row ? "overview-panel-head__add" : `top-action ${primary ? "top-action--primary" : "top-action--secondary"}`,
    action.ai ? "ai-action" : "",
    action.className ?? "",
  ].filter(Boolean).join(" ");
  return (
    <button
      type="button"
      className={className}
      onClick={action.onActivate}
      disabled={action.disabled || undefined}
      title={action.hint}
      aria-label={action.ariaLabel ?? action.label}
      aria-haspopup={action.haspopup}
      data-page-action={action.id}
    >
      {Icon && <Icon size={primary ? 16 : 17} weight="bold" aria-hidden="true" />}
      {/* Row primaries keep their label on a phone; the others follow .top-action (icon-only there). */}
      {row ? <span>{action.label}</span> : <span className="top-action__label">{action.label}</span>}
      {action.ai && <span className="ai-action-beam-mask" aria-hidden="true"><span className="ai-action-beam" /></span>}
    </button>
  );
}

/** Whether a declaration has anything to draw (Wardrobe's has nothing: the import chip draws it). */
export function hasShownActions(actions) {
  if (!actions) return false;
  return Boolean((actions.primary && actions.primary.inHeader !== false) || (actions.secondary ?? []).some((action) => action && action.inHeader !== false));
}

/**
 * The declared buttons, secondary first and the primary last (D3: one primary
 * per zone, at the trailing end). `variant="header"` draws them as the header's
 * .top-action pills; `"row"` keeps the phone's labelled primary.
 */
export function PageActionButtons({ actions, variant = "header" }) {
  if (!hasShownActions(actions)) return null;
  const secondary = (actions.secondary ?? []).filter((action) => action && action.inHeader !== false);
  const primary = actions.primary && actions.primary.inHeader !== false ? actions.primary : null;
  return (
    <>
      {secondary.map((action) => <ActionButton key={action.id} action={action} variant={variant} />)}
      {primary && <ActionButton action={primary} primary variant={variant} />}
    </>
  );
}

/** The declared actions, as read by the shell. */
export const usePageActionsValue = () => useContext(PageActionsValue);
