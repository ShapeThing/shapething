import "@fontsource-variable/atkinson-hyperlegible-next";
import "@shapething/shacl-renderer/style.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./app.css";
import { registerFoldersWorker } from "./foldersWorker.ts";

// Serves the files of the opened folder, such as the photos, at its base IRI (see addressBook.ts).
registerFoldersWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
