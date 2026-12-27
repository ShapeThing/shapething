import { useLocalization } from "@fluent/react";
import { useMemo } from "react";
import type { RouteObject } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { editRoute } from "./edit/routes.ts";
import { Search } from "./search/Search.tsx";
import { metaShapes, MetaView } from "./MetaView.tsx";
import { useGraphSuggestions, withGraphSearchValues } from "./graphSuggestions.ts";
import namedGraphLayout from "./shapes/namedGraph.edit.ttl?raw";
import namedGraph from "./shapes/namedGraph.ttl?raw";
import namedGraphViewLayout from "./shapes/namedGraph.view.ttl?raw";
import prefixes from "./shapes/prefixes.ttl?raw";

// The start page.
export const NAMED_GRAPH_PATH = "/";

const namedGraphTurtle = `${namedGraph}\n${prefixes}`;
const namedGraphRoot = "http://shapething.com/manager/named-graph-meta#namedGraph";

// The manager's start page, the named graph itself: what it is called, what it is and what it
// imports. A graph that does not type itself stays untyped: its type is the user's to declare, not
// the form's to assume. Its sh:dataGraph and sh:shapesGraph fields search the host's own graphs.
function NamedGraphPage() {
  const { dataModelIRI } = useDataModel();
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
        actions={{ edit: { shapes: shapes.edit }, turtle: "graph" }}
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
