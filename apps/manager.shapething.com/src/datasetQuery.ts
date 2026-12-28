import { select, type BCP47 } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { RdfStore } from "rdf-stores";
import { paramsQuery } from "./params.ts";
import type { ReactLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { fileLabel, type Dataset, type DatasetGraphs } from "./dataset.ts";
import {
  constructParts,
  constructResult,
  queryFunctions,
  resultVariables,
  usesLabelFunction,
  type GraphLink,
  type QueryResult,
  type RunQuery,
} from "./manager/index.tsx";

// All graphs of a dataset as they are saved, in one store. One that can't be read is left out, as it is
// listed without its contents.
export async function datasetStore(dataset: Dataset): Promise<RdfStore> {
  const store = RdfStore.createDefault();
  await Promise.all(
    (await dataset.listGraphs()).map(async (graph) => {
      for (const { subject, predicate, object } of await dataset.readGraph(graph).catch(() => [])) {
        store.addQuad(DataFactory.quad(subject, predicate, object, graph));
      }
    }),
  );
  return store;
}

// The same, kept until the dataset is changed: to search and to suggest from.
const stores = new WeakMap<Dataset, Promise<RdfStore>>();

export function keptStore(dataset: Dataset): Promise<RdfStore> {
  let reading = stores.get(dataset);
  if (!reading) {
    reading = datasetStore(dataset);
    stores.set(dataset, reading);
    reading.catch(() => stores.delete(dataset));
  }
  return reading;
}

export const forgetStore = (dataset: Dataset) => stores.delete(dataset);

// Runs a SELECT or CONSTRUCT query over a dataset, all its graphs as they are saved: at the endpoint that has them,
// or else here, over the graphs read into one store.
export async function queryDataset(
  dataset: Dataset,
  query: string,
  languages: BCP47[],
): Promise<QueryResult> {
  if (dataset.query) return dataset.query(query, languages);
  const store = await datasetStore(dataset);
  // A CONSTRUCT query by its rows, so st:label works in it too.
  const construct = await constructParts(query);
  const rows = await select(
    construct?.select ?? query,
    store,
    {},
    {
      extensionFunctions: queryFunctions(store, languages),
    },
  );
  const describe = async () => store;
  if (construct) return { ...constructResult(construct, rows, languages), describe };
  return { variables: resultVariables(query, rows), rows, describe };
}

// queryDataset for the manager, with what goes wrong in the interface's language.
export const runQueryOf =
  (dataset: Dataset, l10n: ReactLocalization): RunQuery =>
  async (query, languages) => {
    if (dataset.query && usesLabelFunction(query)) {
      throw new Error(l10n.getString("query-label-at-endpoint"));
    }
    return queryDataset(dataset, query, languages);
  };

// A link to a graph of the dataset, by its name or the IRI it declares, opens it here, on the manager's page
// given. `open`: the graph that is open already, which needs no link.
export const graphLinkOf =
  (
    dataset: Dataset,
    { models, dataGraphs, plain }: Pick<DatasetGraphs, "models" | "dataGraphs" | "plain">,
    onOpen: (file: NamedNode, page?: string) => void,
    open?: NamedNode,
  ): GraphLink =>
  (iri, page) => {
    const graph = [...models, ...dataGraphs, ...plain].find(
      ({ file, iri: declared }) => file.value === iri || declared.value === iri,
    );
    if (!graph || (open && graph.file.equals(open))) return undefined;
    return {
      href: `${paramsQuery({ dataset, file: fileLabel(graph.file, dataset) })}${page ? `#${page}` : ""}`,
      open: () => onOpen(graph.file, page),
    };
  };
