import { QueryResizer } from "../app/SidebarResizer.tsx";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { QueryEditor, useDatasetPrefixes } from "./QueryEditor.tsx";
import { QueryResults } from "./QueryResults.tsx";
import { queryWithPrefixes } from "./queryWithPrefixes.ts";
import { savedQuery } from "./queryText.ts";
import { useQueryRuns } from "./useQueryRuns.ts";
import "./savedQuery.css";

// A saved query on its page: its text, and what it finds beside it. Run when the page opens and when the
// text changes, and again with Run, for what the other graphs say by then.
export function SavedQuery({ term }: { term: Resource }) {
  const { store, prefixes } = useDataModel();
  const declared = useDatasetPrefixes();
  const text = savedQuery(store, term)?.text;
  const query = text && queryWithPrefixes(store, term, text);
  const { enabled, outcomes, running, again } = useQueryRuns(query ? [query] : []);
  return (
    <div className="st-saved-query">
      <div className="st-saved-query__text">
        <QueryEditor term={term} onRun={again} />
        {enabled && <QueryResizer />}
      </div>
      {enabled && (
        <QueryResults
          outcome={query ? outcomes?.[0] : undefined}
          running={running}
          prefixes={{ ...declared, ...prefixes }}
        />
      )}
    </div>
  );
}
