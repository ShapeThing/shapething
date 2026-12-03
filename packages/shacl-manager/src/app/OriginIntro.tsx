import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { DATA_MODEL_PATH } from "./DataModelPage.tsx";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Origin, Perspective } from "./paths.ts";
import "./originIntro.css";

// The markup the messages below may use.
const elems = { strong: <strong />, code: <code /> };

const perspectiveText: Record<Perspective, ReactNode> = {
  shapes: (
    <>
      <h3>
        <Localized id="intro-shapes-heading" />
      </h3>
      <p>
        <Localized id="intro-shapes" />
      </p>
    </>
  ),
  knowledge: (
    <>
      <h3>
        <Localized id="intro-knowledge-heading" />
      </h3>
      <p>
        <Localized id="intro-knowledge" />
      </p>
    </>
  ),
};

const sidebarText: Record<Perspective, string[]> = {
  shapes: [
    "intro-sidebar-shapes-hierarchy",
    "intro-sidebar-shapes-other",
    "intro-sidebar-shapes-groups",
  ],
  knowledge: ["intro-sidebar-knowledge-hierarchy", "intro-sidebar-knowledge-anonymous"],
};

// The page an origin opens on: what this part of the manager shows.
export function OriginIntro({ perspective, origin }: { perspective: Perspective; origin: Origin }) {
  return (
    <div className="st-origin-intro">
      {perspectiveText[perspective]}
      {origin === "managed" ? <ManagedText /> : <ImportedText />}
      <h3>
        <Localized id="intro-sidebar-heading" />
      </h3>
      <ul>
        {sidebarText[perspective].map((id) => (
          <li key={id}>
            <Localized id={id} elems={elems}>
              <span />
            </Localized>
          </li>
        ))}
      </ul>
      <p>
        <Localized id="intro-sidebar-pick" />
      </p>
    </div>
  );
}

function ManagedText() {
  const { dataModelIRI, store } = useDataModel();
  const empty = store.countQuads(null, null, null, dataModelIRI) === 0;
  return (
    <>
      {empty && (
        <div className="st-origin-intro__empty">
          <h3>
            <Localized id="intro-empty-heading" />
          </h3>
          <Localized id="intro-empty" elems={{ link: <Link to={DATA_MODEL_PATH} /> }}>
            <p />
          </Localized>
        </div>
      )}
      <h3>
        <Localized id="intro-managed-heading" />
      </h3>
      <Localized id="intro-managed" vars={{ graph: dataModelIRI.value }} elems={elems}>
        <p />
      </Localized>
    </>
  );
}

function ImportedText() {
  const { importedGraphIRIs, cachedGraphIRIs, unresolvableGraphIRIs } = useDataModel();
  const isCached = (graph: NamedNode) => cachedGraphIRIs.some((cached) => cached.equals(graph));

  return (
    <>
      <h3>
        <Localized id="intro-imported-heading" />
      </h3>
      <Localized id="intro-imported" elems={elems}>
        <p />
      </Localized>
      {importedGraphIRIs.length > 0 ? (
        <ul>
          {importedGraphIRIs.map((graph) => (
            <li key={graph.value}>
              <code>{graph.value}</code>
              {isCached(graph) && (
                <>
                  {" "}
                  <Localized id="intro-imported-cached" />
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          <Localized id="intro-imports-none" />
        </p>
      )}
      {unresolvableGraphIRIs.length > 0 && (
        <>
          <p>
            <Localized id="intro-imports-failed" />
          </p>
          <ul>
            {unresolvableGraphIRIs.map((graph) => (
              <li key={graph.value}>
                <code>{graph.value}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
