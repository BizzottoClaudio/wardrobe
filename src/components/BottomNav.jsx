import { useLayoutEffect, useRef } from "react";
import { useGlassSurface } from "../hooks/useGlassSurface.js";
import { useSkin } from "../skin.js";
import { GlassFilter } from "./GlassFilter.jsx";
import { PHONE_TABS, phoneTabOf } from "../navigation.js";

/**
 * The app's four destinations, as a floating glass bar on phones (N1):
 * Wardrobe (Pieces is a view inside it), Outfits (with its tabs Outfits and
 * Cheat sheets), Inspo and Travel.
 *
 * Navigation only. No action lives in here: an "add" control that adds a
 * garment on Wardrobe and a pin on Inspo is two different actions wearing one
 * icon, and putting it among the tabs implies it is another destination.
 * Actions stay in the top bar, which mobile CSS repositions into a floating
 * row above this one. Settings likewise — it is always-available, not
 * somewhere you go.
 *
 * Hidden above the mobile breakpoint by CSS; the sidebar (AppSidebar, every
 * page of navigation.js with the same icons) takes over there.
 *
 * @param {object} props
 * @param {string} props.view  The page (navigation.js PAGES); Outfits is current on `outfits` and `sheets`.
 * @param {(view: string) => void} props.onSelect  Called with the entry's first page.
 * @param {{current: HTMLElement|null}} [props.navRef]  For useChromeScroll.
 */
export function BottomNav({ view, onSelect, navRef: externalRef }) {
  const current = phoneTabOf(view).id;
  const localRef = useRef(null);
  const navRef = externalRef ?? localRef;
  const pillRef = useRef(null);
  // The neumorphic skin is opaque (D9): no refraction written inline.
  const skin = useSkin();
  const glass = useGlassSurface({ blur: 10, strength: 16, depth: 11, enabled: skin !== "neumorphic" });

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
        aria-label="Switch between wardrobe, outfits, inspo and travel"
      >
        <span className="bottom-nav__pill" ref={pillRef} aria-hidden="true" />
        {PHONE_TABS.map(({ id, label, Icon, pages }) => (
          <button
            key={id}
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
        ))}
      </nav>
    </>
  );
}
