import type { NamedNode } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import type { BCP47, LocaleLoaderOverrides } from "@shapething/shacl-renderer";
import {
  startTransition,
  Suspense,
  use,
  useImperativeHandle,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
  type Ref,
} from "react";
import { RouterProvider } from "react-router";
import "@shapething/shacl-renderer/style.css";
import { createShaclManagerRouter } from "./app/router.tsx";
import { L10nProvider } from "./l10n/L10nProvider.tsx";
import { LanguagesContext } from "./app/termLabel.ts";
import { SearchContainerContext } from "./app/search/searchContainer.ts";
import { SearchedDatasetContext, type SearchedDataset } from "./app/search/useDatasetResults.ts";
import { CorsProxyContext } from "./app/corsProxy.ts";
import { GraphLinkContext, type GraphLink } from "./app/graphLink.ts";
import { GraphSuggestionsContext, type GraphSuggestion } from "./app/graphSuggestions.ts";
import { LinkedGraphTypesContext } from "./app/graphTypes.ts";
import { loadShapesGraphs, ShapesGraphsContext } from "./hierarchy/shapesGraphs.ts";
import { RunQueryContext, type RunQuery } from "./visualisations/runQuery.ts";
import { TermSuggestionsContext, type TermSuggestions } from "./visualisations/suggestTerms.ts";
import { CommitContext, DataModelContext, SaveContext } from "./data-model/dataModelContext.ts";
import {
  changesSince,
  countChangedThings,
  commitEdit,
  ownGraph,
  withChanges,
  type Changes,
} from "./data-model/editGraphs.ts";
import {
  loadDataModel,
  ownImports,
  reloadImports,
  type DataModel,
  type LoadGraph,
} from "./data-model/loadDataModel.ts";

export type { LoadGraph, DataModel } from "./data-model/loadDataModel.ts";
export type { Changes } from "./data-model/editGraphs.ts";
export { clearImportCache } from "./data-model/importCache.ts";
export {
  changesRoles,
  graphRoles,
  isMetadataGraph,
  dcatDataset,
  declaredVisualisations,
  visualisationGraph,
  datasetTitle,
  type GraphRoles,
  type DatasetGraph,
} from "./data-model/graphRoles.ts";
export { isExpandBelowClick, isOnExpandBelowHint } from "./app/expandBelow.ts";
export {
  ask,
  Dialog,
  DialogActions,
  DialogFormActions,
  Questions,
  useDialog,
} from "./app/Dialog.tsx";
export { ExpandBelowHint } from "./app/ExpandBelowHint.tsx";
export { GraphTypeChips } from "./app/SubjectHeading.tsx";
export {
  graphDependencies,
  isQueryPredicate,
  type GraphDependency,
} from "./data-model/graphDependencies.ts";
export {
  DependencyGraph,
  dependencyParts,
  type DependencyPart,
} from "./app/graph/DependencyGraph.tsx";
export { HelpDialog } from "./about/HelpDialog.tsx";
export { DatasetSearch } from "./app/search/DatasetSearch.tsx";
export type { SearchedDataset } from "./app/search/useDatasetResults.ts";
export { toTurtle } from "./data-model/turtle.ts";
export { ActionsMenu } from "./app/ActionsMenu.tsx";
export {
  querySaved,
  visualisationGraphQuad,
  type QueryToSave,
} from "./visualisations/saveQuery.ts";
export type { SaveQuery } from "./visualisations/SaveQueryDialog.tsx";
export { DatasetQuery } from "./visualisations/DatasetQuery.tsx";
export { resultVariables, selectClause } from "./data-model/selectClause.ts";
export type { QueryResult, RunQuery } from "./visualisations/runQuery.ts";
export { rank, suggestFrom, type TermSuggestions } from "./visualisations/suggestTerms.ts";
export { suggestAt } from "./visualisations/suggestAtEndpoint.ts";
export { constructParts, constructResult, hasFrom } from "./visualisations/constructTable.ts";
export { commonLabels, queryFunctions, usesLabelFunction } from "./visualisations/labelFunction.ts";
export { graphKindMessage } from "./app/graphTypes.ts";
export { GraphIcon } from "./app/GraphIcon.tsx";
export { graphIcon } from "./data-model/graphIcon.ts";
export { graphContents, type GraphContents } from "./data-model/graphContents.ts";
export type { GraphLink } from "./app/graphLink.ts";
export type { GraphSuggestion } from "./app/graphSuggestions.ts";
export type { LocaleLoader, LocaleLoaderOverrides } from "@shapething/shacl-renderer";

// For a host that asks for the changes itself, e.g. from its own save button.
export type ShaclManagerHandle = {
  // The additions and deletions in the data model's own graph since it was loaded or last saved.
  getChanges(): Changes;
  // How many things those are about.
  getPending(): number;
  // Tells the manager the changes were saved: they no longer count as pending.
  markSaved(): void;
  // The manager's page now, the path in the URL's hash.
  getPage(): string;
};

export type ShaclManagerProps = {
  // The named graph to open: a data model, a data graph, or both.
  dataModelIRI: NamedNode;
  // The types the graph has by its links to other graphs, which it need not say itself, such as
  // sh:DataGraph for a graph a shapes graph names with sh:dataGraph. With the types the graph
  // declares, they decide the sidebar.
  linkedGraphTypes?: NamedNode[];
  // The shapes graphs of a data graph, the ones that name it with sh:dataGraph or that it names
  // with sh:shapesGraph: their shapes' roles, such as st:ParentRole, decide how its data shows. The
  // graph itself may be among them (a graph that is a shapes graph as well as a data graph is its
  // own); it is not loaded again, its own shapes are read live, see useShapesGraphs.
  shapesGraphIRIs?: NamedNode[];
  // A link to another graph of the host's, such as a data graph the data model names: the
  // manager's links to its IRI open it through the host instead of the IRI on the web.
  graphLink?: GraphLink;
  // The graphs of the host's dataset, each with the label to show it by: offered as suggestions on
  // the fields that name one, such as a data model's sh:dataGraph and sh:shapesGraph.
  graphs?: GraphSuggestion[];
  // Runs a saved query (in a st:VisualisationGraph) over the host's dataset; without it, queries are
  // only kept.
  runQuery?: RunQuery;
  // What the editor of a saved query completes with, of the host's dataset; without it, only with
  // keywords, variables and prefixes.
  termSuggestions?: TermSuggestions;
  loadGraph: LoadGraph;
  // Shown while the data model loads; "Loading…" in the interface language by default.
  fallback?: ReactNode;
  // Most preferred first; the browser's by default. The interface is in the first of them there is a
  // locale for, unless interfaceLanguage says another. Content follows the interface's language where
  // the data has it, then these in order.
  languages?: BCP47[];
  // The language of the interface alone: the manager's own text and the renderers'.
  interfaceLanguage?: BCP47;
  // The manager's interface locales (Fluent .ftl loaders) by BCP47 tag, over the built-in en-GB
  // and nl-NL: a loader adds or overrides a locale, null removes a built-in one. Read once, on mount.
  interfaceLocales?: LocaleLoaderOverrides;
  // Shows a save button. Return a promise to have the changes marked saved when it resolves;
  // otherwise call markSaved() once they are.
  onSubmit?: (changes: Changes) => void | Promise<unknown>;
  // An element of the host's to show the search button in, such as its own top bar; by default it
  // is in the sidebar's bar. Ctrl+K opens the search either way.
  searchContainer?: Element | null;
  // Lets the search go over all graphs of the host's too, which graphLink opens.
  searchedDataset?: SearchedDataset;
  // A CORS proxy URL prefix, such as "https://cors.shapething.com/?url=": the forms fetch through it
  // what a host without CORS headers serves, when a direct fetch fails.
  corsProxyUrl?: string;
  ref?: Ref<ShaclManagerHandle>;
};

export function ShaclManager({
  dataModelIRI,
  linkedGraphTypes = noTypes,
  shapesGraphIRIs = noTypes,
  graphLink,
  graphs = noGraphs,
  runQuery,
  termSuggestions,
  loadGraph,
  fallback,
  languages = navigatorLanguages(),
  interfaceLanguage,
  interfaceLocales,
  onSubmit,
  searchContainer = null,
  searchedDataset,
  corsProxyUrl,
  ref,
}: ShaclManagerProps) {
  // Started outside the Suspense boundary: a component that suspends before it ever mounted loses
  // its state, so a promise created inside it would be recreated on every retry.
  const [load, setLoad] = useState(() => ({
    dataModelIRI,
    loadGraph,
    promise: loadDataModel(dataModelIRI, loadGraph),
  }));
  if (load.dataModelIRI.value !== dataModelIRI.value || load.loadGraph !== loadGraph) {
    setLoad({ dataModelIRI, loadGraph, promise: loadDataModel(dataModelIRI, loadGraph) });
  }
  // The graph's own shapes come from the data model loaded above, as it is now (useShapesGraphs):
  // only the other shapes graphs are loaded here.
  const otherShapesGraphs = useMemo(
    () => shapesGraphIRIs.filter((iri) => !iri.equals(dataModelIRI)),
    [shapesGraphIRIs, dataModelIRI],
  );
  const shapesKey = otherShapesGraphs.map(({ value }) => value).join(" ");
  const [shapes, setShapes] = useState(() => ({
    key: shapesKey,
    loadGraph,
    promise: shapesKey ? loadShapesGraphs(otherShapesGraphs, loadGraph) : undefined,
  }));
  if (shapes.key !== shapesKey || shapes.loadGraph !== loadGraph) {
    setShapes({
      key: shapesKey,
      loadGraph,
      promise: shapesKey ? loadShapesGraphs(otherShapesGraphs, loadGraph) : undefined,
    });
  }

  // The outer boundary only while the interface's bundles load, which the built-in ones do at once.
  return (
    <Suspense fallback={fallback ?? null}>
      <L10nProvider
        languages={interfaceLanguage ? [interfaceLanguage, ...languages] : languages}
        interfaceLocales={interfaceLocales}
      >
        <Suspense
          fallback={
            fallback ?? (
              <p className="st-manager-loading">
                <Localized id="loading" />
              </p>
            )
          }
        >
          <LanguagesContext value={languages}>
            <SearchContainerContext value={searchContainer}>
              <SearchedDatasetContext value={searchedDataset}>
                <TermSuggestionsContext value={termSuggestions}>
                  <RunQueryContext value={runQuery}>
                    <CorsProxyContext value={corsProxyUrl}>
                      <LinkedGraphTypesContext value={linkedGraphTypes}>
                        <GraphLinkContext value={graphLink}>
                          <GraphSuggestionsContext value={graphs}>
                            <ShapesGraphsContext value={shapes.promise}>
                              <DataModelView
                                key={load.dataModelIRI.value}
                                dataModelPromise={load.promise}
                                loadGraph={load.loadGraph}
                                onSubmit={onSubmit}
                                handle={ref}
                              />
                            </ShapesGraphsContext>
                          </GraphSuggestionsContext>
                        </GraphLinkContext>
                      </LinkedGraphTypesContext>
                    </CorsProxyContext>
                  </RunQueryContext>
                </TermSuggestionsContext>
              </SearchedDatasetContext>
            </SearchContainerContext>
          </LanguagesContext>
        </Suspense>
      </L10nProvider>
    </Suspense>
  );
}

const noTypes: NamedNode[] = [];

const noGraphs: GraphSuggestion[] = [];

const navigatorLanguages = (): BCP47[] =>
  typeof navigator === "undefined" ? [] : (navigator.languages as BCP47[]);

type DataModelViewProps = {
  dataModelPromise: Promise<DataModel>;
  loadGraph: LoadGraph;
  onSubmit?: ShaclManagerProps["onSubmit"];
  handle?: Ref<ShaclManagerHandle>;
};

function DataModelView({ dataModelPromise, loadGraph, onSubmit, handle }: DataModelViewProps) {
  const loaded = use(dataModelPromise);
  const [dataModel, setDataModel] = useState(loaded);
  const [saved, setSaved] = useState(() => ownGraph(loaded));
  const [saving, setSaving] = useState(false);
  const [router] = useState(createShaclManagerRouter);
  const changes = useMemo(() => changesSince(saved, dataModel), [saved, dataModel]);
  const pending = useMemo(
    () => countChangedThings(saved, dataModel, changes),
    [saved, dataModel, changes],
  );

  // In a transition, so the pages stay on screen while the queries over the edited store run. An
  // edit of the own owl:imports first loads what is now imported, and drops what no longer is.
  const [updating, startUpdate] = useTransition();
  const commit = (next: DataModel) =>
    startUpdate(async () => {
      const importsChanged = ownImports(next).join(" ") !== ownImports(dataModel).join(" ");
      const resolved = importsChanged ? await reloadImports(next, loadGraph) : next;
      startTransition(() => setDataModel(resolved));
    });

  useImperativeHandle(
    handle,
    () => ({
      getChanges: () => changes,
      getPending: () => pending,
      markSaved: () => setSaved(ownGraph(dataModel)),
      getPage: () => router.state.location.pathname,
    }),
    [changes, pending, dataModel, router],
  );

  const save = async () => {
    const result = onSubmit?.(changes);
    if (!(result instanceof Promise)) return;
    setSaving(true);
    try {
      await result;
      // Only what was handed out counts as saved, not edits made while saving.
      setSaved((saved) => withChanges(saved, changes));
    } catch (error) {
      // The changes stay pending, to be saved again.
      console.warn("[manager] Saving the changes failed:", error);
    } finally {
      setSaving(false);
    }
  };

  // Back to the data model as it was loaded or last saved.
  const discard = () => commit(commitEdit(dataModel, saved));

  return (
    <div className="st-manager-root">
      <DataModelContext value={dataModel}>
        <CommitContext value={commit}>
          <SaveContext value={{ pending, saving, updating, save: onSubmit && save, discard }}>
            <RouterProvider router={router} />
          </SaveContext>
        </CommitContext>
      </DataModelContext>
    </div>
  );
}
