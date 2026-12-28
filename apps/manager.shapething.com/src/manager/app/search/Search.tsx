import { useLocalization } from "@fluent/react";
import { Suspense, use, useDeferredValue, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { GraphLinkContext } from "../graphLink.ts";
import { aboutLink, NAMED_GRAPH_PATH } from "../paths.ts";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import { termKey } from "../../data-model/rdf.ts";
import { useCached } from "../../data-model/storeCache.ts";
import { useShapesGraphs } from "../../hierarchy/shapesGraphs.ts";
import { useGraphLens } from "../graphLens.tsx";
import { markOf, placementOf, useNavigation } from "../navigation/navigation.ts";
import { LanguagesContext, termTitle, useBestByLanguage, useTermLabel } from "../termLabel.ts";
import {
  classMembers,
  matchingText,
  noResources,
  prepareSearch,
  queryWords,
  resourceEntries,
  searchEntries,
  searchMatches,
  textMatches,
  type SearchEntry,
} from "./searchIndex.ts";
import { SearchContainerContext } from "./searchContainer.ts";
import {
  kindIcons,
  SearchButton,
  SearchPalette,
  withTopics,
  type PaletteResult,
} from "./SearchPalette.tsx";
import { SearchedDatasetContext, useDatasetResults } from "./useDatasetResults.ts";

// Whether the last search was over all graphs of the host's: the next one is too, also on another page or
// in another graph.
let wasEverywhere = false;

// A search over the whole data model, opened with its button or Ctrl+K (⌘K on a Mac) anywhere. The
// button is where the host asks for it (SearchContainerContext), else here.
export function Search() {
  const [open, setOpen] = useState(false);
  const [everywhere, setEverywhere] = useState(wasEverywhere);
  const container = use(SearchContainerContext);
  const dataModel = useDataModel();
  // The shapes that describe the data, while the data side is open: their hierarchies give the
  // search its resources (see resourceEntries). Undefined on the data model's side, which searches
  // its classes and shapes.
  const { lens } = useGraphLens();
  const shapesContext = useShapesGraphs();
  const shapes = lens === "data" ? shapesContext : undefined;

  // Ready before the first letter: the text index of a large data model takes a while to make.
  useEffect(() => {
    const prepare = () => void prepareSearch(dataModel, shapes);
    if (typeof requestIdleCallback === "undefined") {
      const timeout = setTimeout(prepare, 500);
      return () => clearTimeout(timeout);
    }
    const idle = requestIdleCallback(prepare, { timeout: 5000 });
    return () => cancelIdleCallback(idle);
  }, [dataModel, shapes]);

  const button = (
    <SearchButton
      message={shapes ? "search-open-data" : "search-open"}
      onOpen={() => setOpen(true)}
    />
  );

  return (
    <>
      {container ? createPortal(button, container) : button}
      {/* On the body, not here: the dialog would otherwise sit in the sidebar's bar (where this is
          rendered), leaving it non-empty and showing it as an empty block. */}
      {open &&
        createPortal(
          // The index waits for the sidebar's navigation, which is usually there already.
          <Suspense fallback={null}>
            <SearchDialog
              everywhere={everywhere}
              onEverywhere={(next) => {
                wasEverywhere = next;
                setEverywhere(next);
              }}
              onClose={() => setOpen(false)}
            />
          </Suspense>,
          document.body,
        )}
    </>
  );
}

function SearchDialog({
  everywhere,
  onEverywhere,
  onClose,
}: {
  everywhere: boolean;
  onEverywhere: (everywhere: boolean) => void;
  onClose: () => void;
}) {
  const dataModel = useDataModel();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const termLabel = useTermLabel();
  const bestByLanguage = useBestByLanguage();
  const { l10n } = useLocalization();
  const [text, setText] = useState("");
  const query = useDeferredValue(text);

  const members = useCached(classMembers(dataModel));
  // A data graph's resources, from its shapes graphs' hierarchies (resourceEntries). A data model
  // searches its classes and shapes instead, and has no resources.
  const { lens } = useGraphLens();
  const shapesContext = useShapesGraphs();
  const shapes = lens === "data" ? shapesContext : undefined;
  const shapesStore = shapes && use(shapes);
  const resources = useCached(shapesStore ? resourceEntries(dataModel, shapesStore) : noResources);
  const entries = useMemo(
    () => [...searchEntries(dataModel, navigation, members), ...resources],
    [dataModel, navigation, members, resources],
  );
  const label = (entry: SearchEntry) =>
    entry.labels
      ? (bestByLanguage(entry.labels)?.value ?? termLabel(entry.term))
      : termLabel(
          entry.term,
          entry.tab?.fallbackLabel?.(entry.term, dataModel.store, bestByLanguage, l10n),
        );
  // Each entry's label and IRI once, and a class's property or individual's only when asked: RDA
  // has tens of thousands of those.
  const names = useMemo(() => {
    const made = new Map<number, { label: string; iri: string }>();
    return (entry: SearchEntry, index: number) => {
      let name = made.get(index);
      if (!name)
        made.set(index, (name = { label: label(entry), iri: termTitle(entry.term, dataModel) }));
      return name;
    };
  }, [entries, termLabel, bestByLanguage, l10n, dataModel]);
  const texts = useCached(textMatches(dataModel, query.trim()));
  const words = queryWords(query);
  const matches = searchMatches(entries, query, (entry, index) => {
    const text = texts.get(termKey(entry.term));
    // A class's property or individual is found by a text of its own (its labels are in the text
    // index), or else by its IRI.
    if (entry.ofClass && text === undefined) {
      const iri = entry.term.value.toLowerCase();
      if (!words.every((word) => iri.includes(word))) return undefined;
    }
    return { ...names(entry, index), text };
  });
  const results = matches.map((entry): PaletteResult => {
    const source = placementOf(dataModel, entry.term).source;
    return {
      key: termKey(entry.term),
      title: termTitle(entry.term, dataModel),
      icon: iconOf(entry),
      label: label(entry),
      parent: entry.parent && termLabel(entry.parent),
      about: matchingText(label(entry), texts.get(termKey(entry.term)), query),
      kind: entry.kind,
      source: markOf(entry.term, { origin: entry.origin, source }, dataModel)?.label,
      isOwn: entry.origin === "managed",
      open: () => navigate(entry.path),
    };
  });

  const dataset = use(SearchedDatasetContext);
  const graphLink = use(GraphLinkContext);
  const isEverywhere = everywhere && dataset !== undefined;
  const elsewhere = useDatasetResults(
    isEverywhere ? dataset : undefined,
    query,
    use(LanguagesContext),
    (graph, page) => {
      const link = graphLink?.(graph, page);
      if (link) link.open();
      // No link to the graph that is open already.
      else navigate(page ?? NAMED_GRAPH_PATH);
    },
  );
  const shown = isEverywhere ? elsewhere : results;

  return (
    <SearchPalette
      message={
        isEverywhere ? "search-input-dataset" : shapes ? "search-input-data" : "search-input"
      }
      text={text}
      onText={setText}
      query={query}
      results={shown && withTopics(query, l10n, shown, (topic) => navigate(aboutLink(topic)))}
      hasWideSources={isEverywhere}
      everywhere={dataset && { isOn: isEverywhere, onToggle: () => onEverywhere(!everywhere) }}
      onClose={onClose}
    />
  );
}

// A class's property (no list tab, unlike a shape's) is OWL's.
const iconOf = (entry: SearchEntry) =>
  entry.kind === "kind-property" && !entry.tab ? "owl-property" : kindIcons[entry.kind];
