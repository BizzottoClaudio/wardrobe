import { Suspense, use, useState } from "react";

/**
 * A component that lives in its own chunk.
 *
 * Unlike React.lazy, once the chunk is here it renders in the same pass as its
 * parent, with no trip through Suspense: App preloads every chunk as soon as the
 * browser is idle, so opening a view or a panel looks as if it had always been
 * in the bundle. `whenLoaded` covers the clicks that come sooner.
 *
 * @param {() => Promise<object>} load  `() => import("./view.jsx")`
 * @param {string} name                 The export to render.
 */
export function deferred(load, name) {
  let Component = null;
  let pending = null;

  function preload() {
    pending ||= load().then(
      (module) => { Component = module[name]; },
      // Offline or replaced by a new build: the next attempt asks again.
      (error) => { pending = null; throw error; },
    );
    return pending;
  }

  function Pending(props) {
    if (!Component) use(preload());
    return <Component {...props} />;
  }

  function Deferred(props) {
    // Decided once: switching wrapper when the chunk lands would remount the view.
    const [here] = useState(() => Component !== null);
    return here ? <Component {...props} /> : <Suspense fallback={null}><Pending {...props} /></Suspense>;
  }
  Deferred.displayName = `Deferred(${name})`;
  Deferred.preload = preload;
  Deferred.isLoaded = () => Component !== null;
  return Deferred;
}

/**
 * Runs `action` with the component's code in place: at once if it is, else when
 * it arrives. The screen stays as it was meanwhile, and also if the code cannot
 * be had (server stopped): the next click asks again.
 */
export function whenLoaded(component, action) {
  if (!component || component.isLoaded()) action();
  else component.preload().then(action, reloadIfReplaced);
}

// A chunk that is gone from a server that answers belongs to an older build
// (the app was updated under an open page): one reload brings the new one.
const RELOADED_KEY = "wardrobe:reloaded-for-chunk";
async function reloadIfReplaced() {
  try {
    if (sessionStorage.getItem(RELOADED_KEY)) return;
    if (!(await fetch("/api/health", { cache: "no-store" })).ok) return;
    sessionStorage.setItem(RELOADED_KEY, "1");
    window.location.reload();
  } catch { /* server stopped: nothing to reload from */ }
}

/** Loads the components one after the other while the browser has nothing to do. */
export function preloadWhenIdle(components) {
  const idle = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 2000 }) : (fn) => setTimeout(fn, 200);
  const queue = [...components];
  const next = () => {
    const component = queue.shift();
    if (component) idle(() => { component.preload().catch(() => {}).then(next); });
  };
  next();
}
