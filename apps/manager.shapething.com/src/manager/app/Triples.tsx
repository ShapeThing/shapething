import { Localized } from "@fluent/react";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { Suspense, use, useState } from "react";
import { useMatch } from "react-router";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import { commitEdit, importedQuads } from "../data-model/editGraphs.ts";
import { useGraphLens } from "./graphLens.tsx";
import { NAMED_GRAPH_PATH } from "./paths.ts";
import { useRendererSettings } from "./rendererProps.ts";
import { Unlisted } from "./Unlisted.tsx";
import { useShapesGraphs } from "../hierarchy/shapesGraphs.ts";

// Every triple of the open graph itself, not those of its imports, to edit: also what has no type or
// shape, which no other page shows. Every edit goes to the data model, which the toolbar saves.
function TriplesTable() {
  const { store } = useDataModel();
  // Data that changed in another way, such as by Discard, starts the table over; its own edits don't,
  // which would lose the search, the page and the undo.
  return <TriplesForm key={sessionOf(store)} />;
}

// Which table a store belongs to: one a table made with an edit is of the same one.
const sessions = new WeakMap<RdfStore, number>();
let lastSession = 0;
function sessionOf(store: RdfStore): number {
  let session = sessions.get(store);
  if (session === undefined) sessions.set(store, (session = ++lastSession));
  return session;
}

function TriplesForm() {
  const dataModel = useDataModel();
  const commit = useCommit();
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  const settings = useRendererSettings();
  // As they were at the start: the renderer holds the edits itself.
  const [opened] = useState(() => ({
    shapesGraph: shapesGraph ?? "",
    dataGraph: dataModel.store,
    namedGraph: dataModel.dataModelIRI,
    readOnlyGraph: importedQuads(dataModel),
  }));

  return (
    <ShaclRenderer
      {...settings}
      {...opened}
      mode="triples"
      // Every triple has an editor by what it is.
      enableMissingShapesGeneration={false}
      onSubmit={({ dataGraph }) => {
        const next = commitEdit(dataModel, dataGraph);
        sessions.set(next.store, sessionOf(dataModel.store));
        commit(next);
      }}
    />
  );
}

// Below the start page of a graph with nothing to list (Unlisted), such as one of only names: its triples
// are all there is to see.
export function TriplesOfUnlisted() {
  // Not behind the edit dialog, which has a guard of its own against leaving.
  if (!useMatch(NAMED_GRAPH_PATH)) return null;
  return (
    <Suspense fallback={null}>
      <Unlisted>
        <div className="st-meta">
          <h2>
            <Localized id="triples-title" />
          </h2>
          <WhyUnlisted />
          <TriplesTable />
        </div>
      </Unlisted>
    </Suspense>
  );
}

// What data needs to be listed as resources.
function WhyUnlisted() {
  const { lens } = useGraphLens();
  const shapes = useShapesGraphs();
  if (lens !== "data") return null;
  return (
    <p className="st-manager__hint">
      <Localized id={shapes ? "data-sidebar-no-hierarchy" : "data-sidebar-no-shapes"} />
    </p>
  );
}
