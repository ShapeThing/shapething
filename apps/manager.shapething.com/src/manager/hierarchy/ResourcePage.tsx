import { rdf, ShaclRenderer } from "@shapething/shacl-renderer";
import { Suspense, use } from "react";
import { Navigate, type RouteObject } from "react-router";
import { editRoute, newRoute } from "../app/edit/routes.ts";
import type { HeadingActions } from "../app/SubjectHeading.tsx";
import { Found } from "../app/Found.tsx";
import { useGraphTypes } from "../app/graphTypes.ts";
import { NAMED_GRAPH_PATH } from "../app/NamedGraphPage.tsx";
import { useRendererProps } from "../app/rendererProps.ts";
import { SubjectHeading } from "../app/SubjectHeading.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { owlMeta } from "../owl/metaShapes.ts";
import { visualisationView } from "../visualisations/shapes.ts";
import { Visualisation } from "../visualisations/Visualisation.tsx";
import { shownData } from "../visualisations/shownData.ts";
import { FolderContents } from "../visualisations/FolderContents.tsx";
import { isFolder } from "../visualisations/folders.ts";
import { SavedQuery } from "../visualisations/SavedQuery.tsx";
import { ResourceLabel } from "./resourceLabel.tsx";
import { st } from "./roles.ts";
import { ShapeChips, shapesOf } from "./ShapeChips.tsx";
import { useShapesGraphs } from "./shapesGraphs.ts";
import { NEW_RESOURCE_PATH, resourcePath } from "../app/paths.ts";
import { Localized } from "@fluent/react";

// The page of a resource in a data graph, such as a concept a row of its hierarchy links to, by
// its IRI (or blank node) as termToSegment writes it. The path itself lives in paths.ts, so the
// search can build it without this page's components.
export { resourcePath };

// Creating a new resource of the data graph: a route of its own, as the manager's other create
// forms, so the resources tree's New button can link to it and it survives a reload. The static
// "new" ranks above the ":resource" page, the way "new" does under Knowledge and Shapes. With a kind
// below it where there are several, such as a folder or a query, and the folder it is made in.
export { NEW_RESOURCE_PATH };
export const newResourceRoute = newRoute("data/new/:kind?/:folder?");

export const resourceRoute: RouteObject = {
  path: "data/:resource",
  element: (
    <Found param="resource">
      <ResourcePage />
    </Found>
  ),
  children: [editRoute],
};

// The resource as its data graph's shapes graphs show it: the renderer in view mode, through the
// shapes that target its classes, and the rest of what the data says about it below them. Without
// shapes graphs, such as a unit an ontology names itself, as an ontology's individuals show.
function ResourcePage() {
  const term = useTermParam("resource");
  const { store, dataModelIRI } = useDataModel();
  const { isVisualisations } = useGraphTypes();
  if (!term) return null;
  // The graph itself, whose prefixes a query uses: its page is the start page.
  if (isVisualisations && term.equals(dataModelIRI)) {
    return <Navigate to={NAMED_GRAPH_PATH} replace />;
  }
  const isQuery = isVisualisations && store.countQuads(term, rdf("type"), st("Query"), null) > 0;
  return (
    <div className="st-meta">
      <Suspense fallback={<SubjectHeading term={term} />}>
        <ResourceHeading term={term} />
      </Suspense>
      <div className="st-meta__body">
        <Suspense fallback={<Localized id="loading" />}>
          <ResourceView term={term} />
        </Suspense>
      </div>
      {isQuery && <SavedQuery key={term.value} term={term} />}
      {isVisualisations && isFolder(store, term) && (
        <Suspense fallback={null}>
          <FolderContents folder={term} />
        </Suspense>
      )}
      {isVisualisations && <Visualisation term={term} store={store} />}
    </div>
  );
}

// Edited, like a class or shape, in a dialog at …/edit: through the same shapes graphs.
function ResourceHeading({ term }: { term: NonNullable<ReturnType<typeof useTermParam>> }) {
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  const dataModel = useDataModel();
  const { dataModelIRI } = dataModel;
  const { isVisualisations } = useGraphTypes();
  // Not the manager's own shapes for saved queries, which are in no graph to open.
  const described =
    shapesGraph && !isVisualisations ? shapesOf(term, shownData(dataModel), shapesGraph) : [];
  const actions: HeadingActions = {
    // Not what describes the graph itself.
    delete: !term.equals(dataModelIRI),
    edit: { shapes: shapesGraph ? { shapesGraph } : owlMeta.individual.edit },
  };
  return (
    <ResourceLabel term={term}>
      {(label) => (
        <SubjectHeading
          term={term}
          label={label}
          actions={actions}
          shapeChips={
            shapesGraph &&
            described.length > 0 && (
              <ShapeChips term={term} shapes={described} shapesGraph={shapesGraph} />
            )
          }
        />
      )}
    </ResourceLabel>
  );
}

function ResourceView({ term }: { term: NonNullable<ReturnType<typeof useTermParam>> }) {
  const data = shownData(useDataModel());
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  const { isVisualisations } = useGraphTypes();
  const nodeShape = isVisualisations ? visualisationView(data, term) : undefined;
  const props = useRendererProps(
    shapesGraph ? { shapesGraph, nodeShape } : owlMeta.individual.view,
  );
  return (
    <ShaclRenderer
      {...props}
      mode="view"
      dataGraph={data}
      focusNode={term}
      viewModeLabelLayout="columns"
    />
  );
}
