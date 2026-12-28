import type { BCP47 } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { createContext, useEffect, useMemo, useState } from "react";
import { datasetIndex, matchKey, type DatasetMatch, type SearchedGraph } from "./datasetIndex.ts";
import { kindIcons, type PaletteResult } from "./SearchPalette.tsx";

// What a host gives to search over all its graphs.
export type SearchedDataset = {
  // Its graphs as they are saved, in one store, each under its `file`. Asked for when they are searched.
  load: () => Promise<RdfStore>;
  graphs: SearchedGraph[];
};

// Lets the search of a graph go over all of the host's (ShaclManager's searchedDataset).
export const SearchedDatasetContext = createContext<SearchedDataset | undefined>(undefined);

const iconOf = ({ kind, parent }: DatasetMatch) => {
  if (kind === "kind-graph") return "graph";
  // A class's property, not a shape's, is OWL's.
  if (kind === "kind-property" && !parent) return "owl-property";
  return kindIcons[kind] ?? "query";
};

// What a search over all graphs finds: undefined while they load, and without a dataset.
export function useDatasetResults(
  dataset: SearchedDataset | undefined,
  query: string,
  languages: BCP47[],
  open: (graph: string, page?: string) => void,
): PaletteResult[] | undefined {
  const [loaded, setLoaded] = useState<{ of: SearchedDataset; store: RdfStore }>();
  useEffect(() => {
    if (!dataset) return;
    let active = true;
    void dataset.load().then((store) => active && setLoaded({ of: dataset, store }));
    return () => {
      active = false;
    };
  }, [dataset]);
  const search = useMemo(
    () => loaded && datasetIndex(loaded.store, loaded.of.graphs, languages),
    [loaded, languages],
  );
  const matches = useMemo(() => (dataset ? search?.(query) : undefined), [dataset, search, query]);
  const names = new Map(dataset?.graphs.map(({ file, name }) => [file.value, name]));

  return matches?.map((match) => ({
    key: matchKey(match),
    title: match.term.value,
    icon: iconOf(match),
    label: match.label,
    parent: match.parent,
    about: match.about,
    kind: match.kind,
    source: match.page && names.get(match.graph),
    open: () => open(match.graph, match.page),
  }));
}
