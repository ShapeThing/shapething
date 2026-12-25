import { select, type BCP47 } from "@shapething/shacl-renderer";
import { DataFactory } from "n3";
import { RdfStore } from "rdf-stores";
import type { Dataset } from "./dataset.ts";
import {
  constructParts,
  constructTable,
  queryFunctions,
  resultVariables,
  type QueryResult,
} from "./manager/index.tsx";

// Runs a SELECT or CONSTRUCT query over a dataset, all its graphs as they are saved: at the endpoint that has them,
// or else here, over the graphs read into one store.
export async function queryDataset(
  dataset: Dataset,
  query: string,
  languages: BCP47[],
): Promise<QueryResult> {
  if (dataset.query) return dataset.query(query, languages);
  const store = RdfStore.createDefault();
  const graphs = await dataset.listGraphs();
  await Promise.all(
    graphs.map(async (graph) => {
      // One that can't be read is left out, as it is listed without its contents.
      for (const { subject, predicate, object } of await dataset.readGraph(graph).catch(() => [])) {
        store.addQuad(DataFactory.quad(subject, predicate, object, graph));
      }
    }),
  );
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
  if (construct) return { ...constructTable(construct.make(rows), languages), describe };
  return { variables: resultVariables(query, rows), rows, describe };
}
