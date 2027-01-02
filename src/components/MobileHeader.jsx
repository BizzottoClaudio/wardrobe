import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DotsThree } from "@phosphor-icons/react";
import { deferred, whenLoaded } from "../deferred.js";

const clamp01 = (value) => Math.max(0, Math.min(1, value));

/**
 * `refs` lets a caller own the two refs and run this hook in a component that
 * remounts with the nodes (App does, under its `key={archiveKey}`), so
 * the effect never keeps painting nodes that were replaced.
 */
export function useMobileHeaderScroll(title, refs = {}) {
  const ownLargeRef = useRef(null);
  const ownBarRef = useRef(null);
  const largeRef = refs.largeRef ?? ownLargeRef;
  const barRef = refs.barRef ?? ownBarRef;

  useEffect(() => {
    const large = largeRef.current;
    const bar = barRef.current;
    if (!large || !bar) return undefined;

    const paint = () => {
      if (typeof window !== "undefined" && window.innerWidth > 860) {
        large.style.opacity = "";
        bar.style.opacity = "";
        bar.style.transform = "";
        return;
      }
      const t = clamp01((window.scrollY - 8) / 48);
      bar.style.opacity = t.toFixed(3);
      bar.style.transform = `scale(${(0.965 + t * 0.035).toFixed(4)})`;
      large.style.opacity = (1 - t).toFixed(3);
    };

    paint();
    window.addEventListener("scroll", paint, { passive: true });
    window.addEventListener("resize", paint, { passive: true });
    return () => {
      window.removeEventListener("scroll", paint);
      window.removeEventListener("resize", paint);
    };
  }, [title, largeRef, barRef]);

  return { largeRef, barRef };
}

export function MobileCompactBar({ title, barRef }) {
  return (
    <div className="mobile-compactbar" ref={barRef} aria-hidden="true">
      <span className="mobile-compactbar__title">{title}</span>
    </div>
  );
}

// The menu's code (base-ui's Menu) is not on the first screen: until it has
// arrived the "⋯" is a plain button that fetches it, and opens it, when pressed.
const MoreMenu = deferred(() => import("./MobileMoreMenu.jsx"), "MobileMoreMenu");
const onIdle = (fn) => (typeof window !== "undefined" && window.requestIdleCallback ? window.requestIdleCallback(fn) : setTimeout(fn, 200));

/**
 * The "⋯" of the phone's title row (N2): the tools (How do I look?, My colours,
 * Declutter with its count) and Settings. See MobileMoreMenu.jsx for the props.
 */
export function MobileMoreMenu(props) {
  const [loaded, setLoaded] = useState(MoreMenu.isLoaded);
  const [openNow, setOpenNow] = useState(false);
  const placeholderRef = useRef(null);
  const hadFocus = useRef(false);

  useEffect(() => {
    if (loaded) return undefined;
    let live = true;
    onIdle(() => MoreMenu.preload().then(() => {
      if (!live) return;
      hadFocus.current = document.activeElement === placeholderRef.current;
      setLoaded(true);
    }, () => {}));
    return () => { live = false; };
  }, [loaded]);

  if (loaded) return <MoreMenu {...props} defaultOpen={openNow} focusTrigger={hadFocus.current} />;
  return (
    <button
      type="button"
      ref={placeholderRef}
      className="mobile-more"
      aria-label="More: tools and settings"
      aria-haspopup="menu"
      aria-expanded="false"
      onClick={() => whenLoaded(MoreMenu, () => { setOpenNow(true); setLoaded(true); })}
    >
      <DotsThree size={22} weight="bold" aria-hidden="true" />
      {props.badge}
    </button>
  );
}

/**
 * The phone's title row: the large title, then the page's actions (the
 * .top-actions row App places here by CSS: the import's status, Suggest on
 * Outfits) and the "⋯". The row measures .top-actions so a long title ends in
 * an ellipsis before it instead of under it; the width is written on this row
 * only, not higher up, where a custom property would restyle every card.
 *
 * @param {object} props
 * @param {{current: HTMLElement|null}} [props.actionsRef]  The .top-actions row.
 * @param {unknown} [props.actionsKey]  Changes when .top-actions mounts or unmounts.
 */
export function MobileHeadRow({ title, subtitle, largeRef, actionsRef, actionsKey, more }) {
  const rowRef = useRef(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const actions = actionsRef?.current;
    if (!row) return undefined;
    if (!actions || typeof ResizeObserver === "undefined") {
      row.style.removeProperty("--top-actions-width");
      return undefined;
    }
    const measure = () => row.style.setProperty("--top-actions-width", `${actions.offsetWidth}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(actions);
    return () => observer.disconnect();
  }, [actionsRef, actionsKey]);

  return (
    <div className="mobile-headrow" ref={rowRef}>
      <h1 className="mobile-largetitle" ref={largeRef}>
        {title}
      </h1>
      {more}
      {subtitle && <div className="mobile-subtitle">{subtitle}</div>}
    </div>
  );
}
