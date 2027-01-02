import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Plus } from "@phosphor-icons/react";
import { useGlassSurface } from "../hooks/useGlassSurface.js";
import { useSkin } from "../skin.js";
import { GlassFilter } from "./GlassFilter.jsx";
import { PHONE_TABS, phoneTabOf } from "../navigation.js";

/**
 * The app's four destinations, as a floating glass bar on phones (N1):
 * Wardrobe (Pieces is a view inside it), Outfits (with its tabs Outfits and
 * Cheat sheets), Inspo and Travel — and, in the middle, under the thumb, the
 * one + (N2) that creates the right thing for the page: an outfit, a cheat
 * sheet, clothes, an Inspo photo, a suitcase. Its accessible name says which
 * ("New outfit"); it is a button among the tabs, not a tab, so it carries no
 * aria-current and never moves the pill.
 *
 * With nothing to create (`plus.disabled`) the + stays where the thumb
 * expects it, aria-disabled rather than disabled so it keeps its focus stop
 * and can say why: tapping it shows the reason above the bar, in a live region.
 * Settings and the tools are the "⋯" of the title row, not here.
 *
 * Hidden above the mobile breakpoint by CSS; the sidebar (AppSidebar, every
 * page of navigation.js with the same icons) takes over there.
 *
 * @param {object} props
 * @param {string} props.view  The page (navigation.js PAGES); Outfits is current on `outfits` and `sheets`.
 * @param {(view: string) => void} props.onSelect  Called with the entry's first page.
 * @param {{current: HTMLElement|null}} [props.navRef]  For useChromeScroll.
 * @param {{label: string, disabled: boolean, reason: string, onActivate: Function|null}} [props.plus]
 *   The + (navigation.js plusAction). Without it the bar has its four entries only.
 */
export function BottomNav({ view, onSelect, navRef: externalRef, plus }) {
  const current = phoneTabOf(view).id;
  const localRef = useRef(null);
  const navRef = externalRef ?? localRef;
  const pillRef = useRef(null);
  // The neumorphic skin is opaque (D9): no refraction written inline.
  const skin = useSkin();
  const glass = useGlassSurface({ blur: 10, strength: 16, depth: 11, enabled: skin !== "neumorphic" });
  const reasonId = useId();
  // The reason a disabled + gives when tapped: announced by a live region that
  // is always there (a region that appears with its text is not read), and
  // shown for a few seconds in a bubble that keeps its words while it fades.
  const [hint, setHint] = useState({ text: "", shown: false });
  const hintTimer = useRef(0);
  const hintFrame = useRef(0);
  useEffect(() => () => { clearTimeout(hintTimer.current); cancelAnimationFrame(hintFrame.current); }, []);
  // A page change takes the last page's reason with it.
  useEffect(() => { setHint((current) => (current.shown ? { ...current, shown: false } : current)); }, [view]);

  const activatePlus = (event) => {
    if (!plus) return;
    clearTimeout(hintTimer.current);
    cancelAnimationFrame(hintFrame.current);
    if (plus.disabled || !plus.onActivate) {
      // Emptied first, so the same reason twice is announced twice.
      setHint({ text: "", shown: false });
      hintFrame.current = requestAnimationFrame(() => setHint({ text: plus.reason, shown: true }));
      hintTimer.current = setTimeout(() => setHint((current) => ({ ...current, shown: false })), 3600);
      return;
    }
    setHint((current) => ({ ...current, shown: false }));
    plus.onActivate(event);
  };

  // Measured rather than computed from the active index: the bar contracts when
  // it compacts, so any arithmetic would be right at one size and wrong at the
  // other. Keyed on `view` because a ref callback fires on mount and unmount
  // but never on a prop change, which would freeze the pill after first paint.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const pill = pillRef.current;
    if (!nav || !pill) return undefined;

    const movePill = () => {
      const tab = nav.querySelector(`[data-tab="${current}"]`);
      if (!tab) return;
      pill.style.width = `${tab.offsetWidth}px`;
      pill.style.transform = `translate(${tab.offsetLeft}px, -50%)`;
    };

    movePill();
    window.addEventListener("resize", movePill);

    // Two observers because they fail in different conditions: ResizeObserver
    // follows the contraction frame by frame but is delivered before paint, so
    // a throttled tab may never get it; the MutationObserver on data-compact
    // arrives on the microtask queue regardless.
    const resize = new ResizeObserver(movePill);
    resize.observe(nav);
    const mutation = new MutationObserver(movePill);
    mutation.observe(nav, { attributes: true, attributeFilter: ["data-compact"] });

    return () => {
      window.removeEventListener("resize", movePill);
      resize.disconnect();
      mutation.disconnect();
    };
  }, [current, navRef]);

  return (
    <>
      <GlassFilter svg={glass.svg} />
      <nav
        className="bottom-nav"
        ref={(node) => {
          navRef.current = node;
          glass.ref.current = node;
        }}
        style={glass.style}
        data-compact="false"
        data-plus={plus ? "true" : undefined}
        aria-label="Switch between wardrobe, outfits, inspo and travel"
      >
        <span className="bottom-nav__pill" ref={pillRef} aria-hidden="true" />
        {PHONE_TABS.map(({ id, label, Icon, pages }, index) => (
          <Fragment key={id}>
          {/* The + sits in the middle: after the second of the four entries. */}
          {plus && index === 2 && (
            <span className="bottom-nav__plusslot">
              <button
                type="button"
                className="bottom-nav__plus"
                onClick={activatePlus}
                aria-label={plus.label}
                aria-disabled={plus.disabled || undefined}
                aria-describedby={plus.disabled ? reasonId : undefined}
                data-plus-state={plus.disabled ? "disabled" : "ready"}
              >
                <Plus size={22} weight="bold" aria-hidden="true" />
              </button>
              {plus.disabled && <span id={reasonId} className="sr-only">{plus.reason}</span>}
            </span>
          )}
          <button
            type="button"
            className="bottom-nav__tab"
            data-tab={id}
            aria-current={id === current ? "page" : undefined}
            aria-pressed={id === current}
            // Already there: stay on the tab you are on (Cheat sheets stays Cheat sheets).
            onClick={() => onSelect(id === current ? view : pages[0])}
          >
            <Icon size={21} weight={id === current ? "fill" : "regular"} aria-hidden="true" />
            {/* 1fr → 0fr collapses to a genuine zero and interpolates, without
                inventing a height for the label. */}
            <span className="bottom-nav__labelwrap">
              <span className="bottom-nav__label">{label}</span>
            </span>
          </button>
          </Fragment>
        ))}
      </nav>
      {/* Outside the bar: Classic's refraction filter clips whatever leaves its box. */}
      {plus && (
        <>
          <span className="sr-only" role="status">{hint.shown ? hint.text : ""}</span>
          <span className="bottom-nav__hint" aria-hidden="true" data-shown={hint.shown && hint.text ? "true" : "false"}>
            {hint.text}
          </span>
        </>
      )}
    </>
  );
}
