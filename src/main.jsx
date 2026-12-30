import "./index.css";
import "./legacy-compat.css";
import "./feature-styles.js";
import React from "react";
import { createRoot } from "react-dom/client";
import { App, preloadStoredView } from "./App.jsx";
import "./styles.css";
import "./skins/neumorphic/index.css";

// Frame and view arrive in the same first paint, as when they were one file.
const render = () => createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
const view = preloadStoredView();
if (view) view.then(render, render);
else render();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
