import { owl, rdf, sh } from "@shapething/shacl-renderer";
import type { RouteObject } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { factory } from "../data-model/rdf.ts";
import { editRoute } from "./edit/routes.ts";
import { Search } from "./search/Search.tsx";
import { metaShapes, MetaView } from "./MetaView.tsx";
import dataModelLayout from "./shapes/dataModel.edit.ttl?raw";
import dataModel from "./shapes/dataModel.ttl?raw";
import prefixes from "./shapes/prefixes.ttl?raw";

// The start page.
export const DATA_MODEL_PATH = "/";

const dataModelMeta = metaShapes(
  `${dataModel}\n${prefixes}`,
  dataModelLayout,
  "http://shapething.com/shacl-manager/data-model-meta#dataModel",
);

// The manager's start page, the data model itself: what it is called and what it imports. A data model that is not typed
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
  path: "",
  element: <DataModelPage />,
  children: [editRoute],
};

// At the top of the sidebar: the search button, unless the host shows it elsewhere (then empty and
// hidden, see layout.css).
export function DataModelHeader() {
  return (
    <div className="st-manager__data-model">
      <Search />
    </div>
  );
}
