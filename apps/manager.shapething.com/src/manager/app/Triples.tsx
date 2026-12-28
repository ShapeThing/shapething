import { Localized, useLocalization } from "@fluent/react";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { Suspense, use, useRef, useState } from "react";
import { useMatch } from "react-router";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import { commitEdit, importedQuads } from "../data-model/editGraphs.ts";
import { ask } from "./Dialog.tsx";
import { useLeaveGuard } from "./edit/useLeaveGuard.ts";
import { useGraphLens } from "./graphLens.tsx";
import { NAMED_GRAPH_PATH } from "./paths.ts";
import { useRendererSettings } from "./rendererProps.ts";
import { Unlisted } from "./Unlisted.tsx";
import { useShapesGraphs } from "../hierarchy/shapesGraphs.ts";

// Every triple of the open graph itself, not those of its imports, to edit: also what has no type or
// shape, which no other page shows. As in an edit dialog, what is submitted goes to the data model,
// which the toolbar saves.
function TriplesTable() {
  const dataModel = useDataModel();
  // Another data model, such as after a save or Discard, starts the table over.
  return <TriplesForm key={useIdentity(dataModel.store)} />;
}

const identities = new WeakMap<object, number>();
let lastIdentity = 0;
function useIdentity(of: object): number {
  let identity = identities.get(of);
  if (identity === undefined) identities.set(of, (identity = ++lastIdentity));
  return identity;
}

function TriplesForm() {
  const dataModel = useDataModel();
  const commit = useCommit();
  const { l10n } = useLocalization();
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  const settings = useRendererSettings();
  const [readOnlyGraph] = useState(() => importedQuads(dataModel));
  // Cancel starts over with the data model as it is.
  const [session, setSession] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const dirty = useRef(false);
  const setDirty = (next: boolean) => {
    dirty.current = next;
    setIsDirty(next);
  };
  const mayDiscard = async () => {
    if (!dirty.current) return true;
    const yes = await ask({
      title: l10n.getString("dialog-discard-title"),
      text: l10n.getString("dialog-discard-text"),
      action: l10n.getString("dialog-discard"),
      cancel: l10n.getString("dialog-keep-editing"),
      isDestructive: true,
    });
    if (yes) setDirty(false);
    return yes;
  };
  useLeaveGuard({ isDirty: () => dirty.current, mayDiscard });

  return (
    <ShaclRenderer
      key={session}
      {...settings}
      mode="triples"
      // Every triple has an editor by what it is.
      enableMissingShapesGeneration={false}
      shapesGraph={shapesGraph ?? ""}
      dataGraph={dataModel.store}
      namedGraph={dataModel.dataModelIRI}
      readOnlyGraph={readOnlyGraph}
      onDirtyChange={setDirty}
      formActions={
        isDirty && (
          <button
            type="button"
            className="st-button"
            onClick={async () => {
              if (await mayDiscard()) setSession((session) => session + 1);
            }}
          >
            {l10n.getString("cancel")}
          </button>
        )
      }
      onSubmit={(result) => {
        setDirty(false);
        commit(commitEdit(dataModel, result.dataGraph));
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
