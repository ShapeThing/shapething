import { ModalPresence } from "@shapething/shacl-renderer";
import { Localized } from "@fluent/react";
import type { BCP47 } from "@shapething/shacl-renderer";
import { Suspense, useState } from "react";
import { GraphLinkContext, type GraphLink } from "../app/graphLink.ts";
import { QueryResizer } from "../app/SidebarResizer.tsx";
import { LanguagesContext } from "../app/termLabel.ts";
import { L10nProvider } from "../l10n/L10nProvider.tsx";
import { QueryField, useDatasetPrefixes } from "./QueryEditor.tsx";
import { QueryResults } from "./QueryResults.tsx";
import { SaveQueryDialog, type SaveQuery } from "./SaveQueryDialog.tsx";
import { useHostTermLinks } from "./resultTerms.tsx";
import { RunQueryContext, type RunQuery } from "./runQuery.ts";
import { TermSuggestionsContext, type TermSuggestions } from "./suggestTerms.ts";
import { useQueryRuns } from "./useQueryRuns.ts";
import "./datasetQuery.css";

export type DatasetQueryProps = {
  // What the editor starts with.
  initialQuery: string;
  // A query is run: for a host that remembers it.
  onRun?: (query: string) => void;
  runQuery: RunQuery;
  termSuggestions?: TermSuggestions;
  // Where the results lead: the graphs of the host's.
  graphLink?: GraphLink;
  // Has a button to save the query.
  saveQuery?: SaveQuery;
  // Most preferred first.
  languages: BCP47[];
};

// A query over the host's dataset that is not saved: the editor, and beside it what the query finds. For a
// host that lists a dataset's graphs, outside the manager itself.
export function DatasetQuery({
  languages,
  runQuery,
  termSuggestions,
  graphLink,
  ...props
}: DatasetQueryProps) {
  return (
    <Suspense>
      <L10nProvider languages={languages}>
        <LanguagesContext value={languages}>
          <TermSuggestionsContext value={termSuggestions}>
            <RunQueryContext value={runQuery}>
              <GraphLinkContext value={graphLink}>
                <Query {...props} />
              </GraphLinkContext>
            </RunQueryContext>
          </TermSuggestionsContext>
        </LanguagesContext>
      </L10nProvider>
    </Suspense>
  );
}

// Only run when asked: the query it starts with can come from a link someone else made.
function Query({
  initialQuery,
  onRun,
  saveQuery,
}: Pick<DatasetQueryProps, "initialQuery" | "onRun" | "saveQuery">) {
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState(initialQuery);
  const [asked, setAsked] = useState<string>();
  const { outcomes, running, again } = useQueryRuns(asked === undefined ? [] : [asked]);
  const prefixes = useDatasetPrefixes();
  const run = () => {
    if (!text.trim()) return;
    onRun?.(text);
    if (text === asked) again();
    else setAsked(text);
  };
  return (
    <div className="st-dataset-query">
      <div className="st-dataset-query__text">
        <QueryField
          value={text}
          onChange={setText}
          onRun={run}
          actions={
            saveQuery && (
              <button
                type="button"
                className="st-button"
                disabled={!text.trim()}
                onClick={() => setSaving(true)}
              >
                <Localized id="query-save" />
              </button>
            )
          }
        />
        <ModalPresence>
          {saveQuery && saving && (
            <SaveQueryDialog {...saveQuery} text={text} onClose={() => setSaving(false)} />
          )}
        </ModalPresence>
        <QueryResizer />
      </div>
      {asked === undefined ? (
        <Localized id="query-not-run">
          <p className="st-dataset-query__hint" />
        </Localized>
      ) : (
        <QueryResults
          outcome={outcomes?.[0]}
          running={running}
          prefixes={prefixes}
          useLinks={useHostTermLinks}
        />
      )}
    </div>
  );
}
