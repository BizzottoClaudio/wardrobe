import { createElement } from "react";

/**
 * A component that lives in its own chunk.
 *
 * Unlike React.lazy there is no Suspense and no fallback: App shows a deferred
 * view or panel only once `whenLoaded` has its code, so it renders in the same
 * pass as its parent, as if it had always been in the bundle.
 *
 * @param {() => Promise<object>} load  `() => import("./view.jsx")`
 * @param {string} name                 The export to render.
 */
export function deferred(load, name) {
  let Component = null;
  let pending = null;
  const Deferred = (props) => (Component ? createElement(Component, props) : null);
  Deferred.displayName = `Deferred(${name})`;
  Deferred.isLoaded = () => Component !== null;
  Deferred.preload = () => pending ||= load().then(
    (module) => { Component = module[name]; },
    // Server stopped, or a network error: the next attempt asks again.
    (error) => { pending = null; throw error; },
  );
  return Deferred;
}

let latest = 0;

/**
 * Runs `action` with the component's code in place: at once if it is, else when
 * it arrives. The screen stays as it was meanwhile, and also if the code cannot
 * be had. A later call wins: a slow chunk never opens over what was chosen next.
 */
export function whenLoaded(component, action) {
  const call = ++latest;
  if (!component || component.isLoaded()) action();
  else component.preload().then(() => { if (call === latest) action(); }, () => {});
}

/** Loads the components one after the other while the browser has nothing to do. */
export function preloadWhenIdle(components) {
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
  const queue = [...components];
  const next = () => {
    const component = queue.shift();
    if (component) idle(() => { component.preload().catch(() => {}).then(next); });
  };
  next();
}
