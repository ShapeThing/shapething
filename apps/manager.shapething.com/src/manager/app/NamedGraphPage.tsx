import { useLocalization } from "@fluent/react";
import { useMemo } from "react";
import { RdfStore } from "rdf-stores";
import { useLocation, type RouteObject } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { prefixQuads } from "../data-model/prefixDefinition.ts";
import { editRoute } from "./edit/routes.ts";
import { Search } from "./search/Search.tsx";
import { metaShapes, MetaView } from "./MetaView.tsx";
import { NAMED_GRAPH_PATH, PREFIX_PARAM } from "./paths.ts";
import { TriplesOfUnlisted } from "./Triples.tsx";
import { useGraphSuggestions, withGraphSearchValues } from "./graphSuggestions.ts";
import namedGraphLayout from "./shapes/namedGraph.edit.ttl?raw";
import namedGraph from "./shapes/namedGraph.ttl?raw";
import namedGraphViewLayout from "./shapes/namedGraph.view.ttl?raw";
import prefixes from "./shapes/prefixes.ttl?raw";

export { NAMED_GRAPH_PATH };

const namedGraphTurtle = `${namedGraph}\n${prefixes}`;
const namedGraphRoot = "http://shapething.com/manager/named-graph-meta#namedGraph";

// What the graph says about the prefix whose chip was clicked. `_visit`: a new store for each click,
// so a second one on the same chip scrolls to it again.
function prefixHighlight(
  dataModel: DataModel,
  prefix: string | null,
  _visit: string,
): RdfStore | undefined {
  if (!prefix) return undefined;
  const store = RdfStore.createDefault();
  for (const quad of prefixQuads(dataModel, dataModel.dataModelIRI, prefix)) store.addQuad(quad);
  return store;
}

// The manager's start page, the named graph itself: what it is called, what it is and what it
// imports. A graph that does not type itself stays untyped: its type is the user's to declare, not
// the form's to assume. Its sh:dataGraph and sh:shapesGraph fields search the host's own graphs.
function NamedGraphPage() {
  const dataModel = useDataModel();
  const { dataModelIRI } = dataModel;
  const { pathname, search, key } = useLocation();
  const prefix =
    pathname === NAMED_GRAPH_PATH ? new URLSearchParams(search).get(PREFIX_PARAM) : null;
  const highlightGraph = useMemo(
    () => prefixHighlight(dataModel, prefix, key),
    [dataModel, prefix, key],
  );
  const graphs = useGraphSuggestions();
  const { l10n } = useLocalization();
  const heading = l10n.getString("named-graph-dataset-graphs");
  const shapes = useMemo(
    () =>
      metaShapes(
        withGraphSearchValues(namedGraphTurtle, graphs, heading),
        namedGraphLayout,
        namedGraphRoot,
        { viewLayout: namedGraphViewLayout },
      ),
    [graphs, heading],
  );

  return (
    <section className="st-section">
      <MetaView
        term={dataModelIRI}
        shapes={shapes}
        heading={{ type: "named-graph" }}
        highlightGraph={highlightGraph}
        actions={{ edit: { shapes: shapes.edit }, turtle: "graph" }}
        below={<TriplesOfUnlisted />}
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
