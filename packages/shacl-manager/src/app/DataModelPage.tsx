import { Localized } from "@fluent/react";
import { owl, rdf, sh } from "@shapething/shacl-renderer";
import type { ReactNode } from "react";
import { Link, NavLink, type RouteObject } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { factory } from "../data-model/rdf.ts";
import { editRoute } from "./edit/routes.ts";
import { Search } from "./search/Search.tsx";
import { metaShapes, MetaView } from "./MetaView.tsx";
import dataModelLayout from "./shapes/dataModel.edit.ttl?raw";
import dataModel from "./shapes/dataModel.ttl?raw";
import prefixes from "./shapes/prefixes.ttl?raw";
import { useTermLabel } from "./termLabel.ts";

export const DATA_MODEL_PATH = "/data-model";

const dataModelMeta = metaShapes(
  `${dataModel}\n${prefixes}`,
  dataModelLayout,
  "http://shapething.com/shacl-manager/data-model-meta#dataModel",
);

// The data model itself: what it is called and what it imports. A data model that is not typed
// yet, such as a new one, becomes an owl:Ontology and sh:ShapesGraph when it is first edited.
function DataModelPage() {
  const { dataModelIRI, store } = useDataModel();
  const typed = store.countQuads(dataModelIRI, rdf("type"), null, dataModelIRI) > 0;
  const startingQuads = typed
    ? undefined
    : [owl("Ontology"), sh("ShapesGraph")].map((type) =>
        factory.quad(dataModelIRI, rdf("type"), type),
      );

  return (
    <section className="st-section">
      <MetaView
        term={dataModelIRI}
        shapes={dataModelMeta}
        heading={{ type: "data-model" }}
        actions={{ edit: { shapes: dataModelMeta.edit, startingQuads }, turtle: "graph" }}
      />
    </section>
  );
}

export const dataModelRoute: RouteObject = {
  path: DATA_MODEL_PATH.slice(1),
  element: <DataModelPage />,
  children: [editRoute],
};

// At the top of the sidebar: the data model's name, leading to its overview, and a pencil on a
// document leading to its page; `children` after it, such as the sidebar's filter settings.
export function DataModelHeader({ children }: { children?: ReactNode }) {
  const { dataModelIRI } = useDataModel();
  const termLabel = useTermLabel();
  return (
    <div className="st-manager__data-model">
      <div className="st-manager__data-model-text">
        <span className="st-manager__data-model-kind">
          <Localized id="data-model" />
        </span>
        <Link to="/" className="st-manager__data-model-label" title={dataModelIRI.value}>
          {termLabel(dataModelIRI)}
        </Link>
      </div>
      <Search />
      <Localized id="data-model-settings" attrs={{ "aria-label": true, title: true }}>
        <NavLink to={DATA_MODEL_PATH} className="st-manager__icon-button">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M14 3v4a1 1 0 0 0 1 1h4" />
            <path d="M10 21h-3a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v2.5" />
            <path d="M18.42 15.61a2.1 2.1 0 0 1 2.97 2.97l-3.39 3.42h-3v-3l3.42 -3.39z" />
          </svg>
        </NavLink>
      </Localized>
      {children}
    </div>
  );
}
