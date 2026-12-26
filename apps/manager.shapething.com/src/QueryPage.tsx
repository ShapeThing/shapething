import { useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { use, useMemo, useState } from "react";
import type { Dataset, DatasetGraphs } from "./dataset.ts";
import { graphLinkOf, runQueryOf } from "./datasetQuery.ts";
import { useAppLanguage } from "./language.tsx";
import { DatasetQuery } from "./manager/index.tsx";
import { forgetSuggestions, termSuggestions } from "./termSuggestions.ts";

// Something to start from: a few of the things of every kind.
const EXAMPLE = `SELECT ?thing ?type
WHERE {
  ?thing a ?type .
}
LIMIT 100`;

// The query is in the page's URL once it is run, so a reload, Back and a shared link have it.
const readQuery = () => new URLSearchParams(location.search).get("query") ?? undefined;

function writeQuery(query: string) {
  const search = new URLSearchParams(location.search);
  search.set("query", query);
  history.replaceState(history.state, "", `${location.pathname}?${search}`);
}

type QueryPageProps = {
  dataset: Dataset;
  modelsPromise: Promise<DatasetGraphs>;
  // Opens a graph, on one of its pages if given.
  onOpen: (file: NamedNode, page?: string) => void;
};

// A query over all graphs of the dataset, that is not saved in one.
export function QueryPage({ dataset, modelsPromise, onOpen }: QueryPageProps) {
  const graphs = use(modelsPromise);
  const { languages } = useAppLanguage();
  const { l10n } = useLocalization();
  const [initialQuery] = useState(() => readQuery() ?? EXAMPLE);
  const suggestions = useMemo(() => {
    // Listed again: the graphs may be others by now.
    forgetSuggestions(dataset);
    return termSuggestions(dataset, graphs);
  }, [dataset, graphs]);
  return (
    <main className="app-query">
      <DatasetQuery
        initialQuery={initialQuery}
        onRun={writeQuery}
        runQuery={runQueryOf(dataset, l10n)}
        termSuggestions={suggestions}
        graphLink={graphLinkOf(dataset, graphs, onOpen)}
        languages={languages}
      />
    </main>
  );
}
