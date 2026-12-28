import type { Dataset, DatasetGraphs } from "./dataset.ts";
import { forgetStore, keptStore } from "./datasetQuery.ts";
import { rank, suggestAt, suggestFrom, type TermSuggestions } from "./manager/index.tsx";

// What is kept to suggest from, by dataset, until one of its graphs is saved.
const stores = new WeakMap<Dataset, Promise<ReturnType<typeof suggestFrom>>>();

export function forgetSuggestions(dataset: Dataset) {
  stores.delete(dataset);
  forgetStore(dataset);
}

function read(dataset: Dataset) {
  let reading = stores.get(dataset);
  if (!reading) {
    reading = keptStore(dataset).then(suggestFrom);
    stores.set(dataset, reading);
    reading.catch(() => stores.delete(dataset));
  }
  return reading;
}

// What the query editor completes with over a dataset, as it is saved: what a query runs over.
export function termSuggestions(
  dataset: Dataset,
  { models, dataGraphs, metadata, plain }: DatasetGraphs,
): TermSuggestions {
  const atEndpoint = dataset.query && suggestAt(dataset.query);
  // A graph is named as the query names it: by its own name, not by the IRI it declares.
  const graphs = new Map(
    [...plain, ...metadata, ...dataGraphs, ...models].map(({ file, title }) => [
      file.value,
      { term: file, ...(title && { label: title }) },
    ]),
  );
  let declared: Promise<Record<string, string>> | undefined;
  return {
    suggest: async (request, languages) => {
      if (request.position === "graph") return rank(graphs.values(), request);
      if (atEndpoint) return atEndpoint(request, languages);
      return (await read(dataset))(request, languages);
    },
    // Read once: the editor and the results both ask.
    prefixes: () =>
      (declared ??= Promise.all(
        [...graphs.values()].map(({ term }) => dataset.prefixes(term).catch(() => ({}))),
      ).then((all) => Object.assign({}, ...all) as Record<string, string>)),
  };
}
