import { owl, rdf, sh } from "@shapething/shacl-renderer";
import type { RouteObject } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { factory } from "../data-model/rdf.ts";
import { editRoute } from "./edit/routes.ts";
import { useGraphTypes } from "./graphTypes.ts";
import { Search } from "./search/Search.tsx";
import { metaShapes, MetaView } from "./MetaView.tsx";
import namedGraphLayout from "./shapes/namedGraph.edit.ttl?raw";
import namedGraph from "./shapes/namedGraph.ttl?raw";
import prefixes from "./shapes/prefixes.ttl?raw";

// The start page.
export const NAMED_GRAPH_PATH = "/";

const namedGraphMeta = metaShapes(
  `${namedGraph}\n${prefixes}`,
  namedGraphLayout,
  "http://shapething.com/shacl-manager/named-graph-meta#namedGraph",
);

// The manager's start page, the named graph itself: what it is called, what it is and what it
// imports. A graph that does not type itself yet, such as a new one, is typed when it is first
// edited: with what its links make it (a data graph a shapes graph names), else an owl:Ontology
// and sh:ShapesGraph.
function NamedGraphPage() {
  const { dataModelIRI, store } = useDataModel();
  const { linked } = useGraphTypes();
  const typed = store.countQuads(dataModelIRI, rdf("type"), null, dataModelIRI) > 0;
  const startingQuads = typed
    ? undefined
    : (linked.length > 0 ? linked : [owl("Ontology"), sh("ShapesGraph")]).map((type) =>
        factory.quad(dataModelIRI, rdf("type"), type),
      );

  return (
    <section className="st-section">
      <MetaView
        term={dataModelIRI}
        shapes={namedGraphMeta}
        heading={{ type: "named-graph" }}
        actions={{ edit: { shapes: namedGraphMeta.edit, startingQuads }, turtle: "graph" }}
      />
    </section>
  );
}

export const namedGraphRoute: RouteObject = {
  path: "",
  element: <NamedGraphPage />,
  children: [editRoute],
};

// At the top of the sidebar: the search button, unless the host shows it elsewhere (then empty and
// hidden, see layout.css).
export function SidebarHeader() {
  return (
    <div className="st-manager__named-graph">
      <Search />
    </div>
  );
}
