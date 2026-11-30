import "@fontsource-variable/atkinson-hyperlegible-next";
import "@shapething/shacl-renderer/style.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./app.css";

// Serves the files of the opened folder, such as the photos, at its base IRI (see addressBook.ts).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/folders-sw.js").catch((error: unknown) => {
    console.warn("The service worker could not be registered, photos won't show:", error);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
