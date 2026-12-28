import type { NamedNode } from "@rdfjs/types";
import { use, useMemo } from "react";
import type { Dataset, DatasetGraphs } from "./dataset.ts";
import { graphLinkOf, keptStore } from "./datasetQuery.ts";
import { describedBy, entriesOf, nameOf } from "./FileBrowser.tsx";
import { useAppLanguage } from "./language.tsx";
import { DatasetSearch, type SearchedDataset } from "./manager/index.tsx";
import { forgetSuggestions } from "./termSuggestions.ts";

// What a search over all graphs of the dataset needs. Not its metadata: that is on the dataset's own page.
export const searchedDataset = (dataset: Dataset, graphs: DatasetGraphs): SearchedDataset => ({
  load: () => keptStore(dataset),
  graphs: entriesOf(graphs)
    .filter(({ metadata }) => !metadata)
    .map((entry) => ({
      file: entry.file,
      iri: describedBy(entry)?.iri ?? entry.file,
      name: nameOf(entry),
    })),
});

type AppSearchProps = {
  dataset: Dataset;
  modelsPromise: Promise<DatasetGraphs>;
  // Opens a graph, on one of its pages if given.
  onOpen: (file: NamedNode, page?: string) => void;
};

// The search in the app bar where no graph is open, over all of them. In a graph, the manager puts its own
// there.
export function AppSearch({ dataset, modelsPromise, onOpen }: AppSearchProps) {
  const graphs = use(modelsPromise);
  const { languages } = useAppLanguage();
  const searched = useMemo(() => {
    // Listed again: the graphs may be others by now.
    forgetSuggestions(dataset);
    return searchedDataset(dataset, graphs);
  }, [dataset, graphs]);
  return (
    <DatasetSearch
      dataset={searched}
      graphLink={graphLinkOf(dataset, graphs, onOpen)}
      languages={languages}
    />
  );
}
