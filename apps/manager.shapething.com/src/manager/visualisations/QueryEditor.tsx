import { Localized } from "@fluent/react";
import { wellKnownPrefixes } from "@shapething/shacl-renderer";
import type { Suggest } from "@shapething/sparql-editor";
import "@shapething/sparql-editor/style.css";
import { lazy, Suspense, use, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FocusEvent, ReactNode } from "react";
import { LanguagesContext } from "../app/termLabel.ts";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { prefixesOf, prefixLines } from "./queryWithPrefixes.ts";
import { savedQuery, withQueryText } from "./queryText.ts";
import { TermSuggestionsContext } from "./suggestTerms.ts";

// Only the page of a query loads it.
const SparqlEditor = lazy(() =>
  import("@shapething/sparql-editor").then(({ SparqlEditor }) => ({ default: SparqlEditor })),
);

// The text of a saved query, edited on its page, with Run. Leaving the editor keeps the text among the
// pending changes too. `onRun`: Run was asked for a text that did not change; a changed one is run for
// the change.
export function QueryEditor({ term, onRun }: { term: Resource; onRun: () => void }) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const text = savedQuery(dataModel.store, term)?.text ?? "";
  const typed = useRef<string>(undefined);

  // Whether there was something to keep.
  const keep = () => {
    const next = typed.current;
    typed.current = undefined;
    if (next === undefined || next === text) return false;
    commit(withQueryText(dataModel, term, next));
    return true;
  };
  const run = () => {
    if (!keep()) onRun();
  };
  const onBlur = ({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) => {
    // Not for a move to Run, nor for another window.
    if (currentTarget.contains(relatedTarget) || currentTarget.contains(document.activeElement)) {
      return;
    }
    keep();
  };

  // The ones the query has from elsewhere, the same object while they stay the same.
  const lines = prefixLines(dataModel.store, term).join("\n");
  const prefixes = useMemo(() => prefixesOf(lines), [lines]);

  return (
    <div onBlur={onBlur}>
      <QueryField
        value={text}
        onChange={(next) => (typed.current = next)}
        onRun={run}
        prefixes={prefixes}
        ownPrefixes={dataModel.prefixes}
      />
    </div>
  );
}

// The editor of a query's text, with Run below it.
export function QueryField({
  value,
  onChange,
  onRun,
  prefixes,
  ownPrefixes = noPrefixes,
  actions,
}: {
  value: string;
  onChange: (text: string) => void;
  onRun: () => void;
  // The ones it can use without declaring them.
  prefixes?: Record<string, string>;
  // More to write terms with, before those of the dataset.
  ownPrefixes?: Record<string, string>;
  // Buttons before Run.
  actions?: ReactNode;
}) {
  const label = useId();
  const { suggest, knownPrefixes } = useSuggestions(ownPrefixes);
  return (
    <div className="st-query-editor">
      <h3 id={label}>
        <Localized id="query-text" />
      </h3>
      <Suspense fallback={<pre className="st-sparql-editor">{value}</pre>}>
        <SparqlEditor
          value={value}
          onChange={onChange}
          onRun={onRun}
          prefixes={prefixes}
          knownPrefixes={knownPrefixes}
          suggest={suggest}
          labelledBy={label}
        />
      </Suspense>
      <div className="st-query-editor__actions">
        {actions}
        <Localized id="query-run" attrs={{ title: true }}>
          <button type="button" className="st-button st-button--primary" onClick={onRun}>
            Run
          </button>
        </Localized>
      </div>
    </div>
  );
}

const noPrefixes: Record<string, string> = {};

// What the editor completes with: the terms of the host's dataset, and the prefixes to write them with.
function useSuggestions(own: Record<string, string>) {
  const suggestions = use(TermSuggestionsContext);
  const languages = use(LanguagesContext);
  const declared = useDatasetPrefixes();
  const knownPrefixes = useMemo(
    () => ({ ...wellKnownPrefixes, ...declared, ...own }),
    [declared, own],
  );
  const suggest = useMemo(
    (): Suggest | undefined =>
      suggestions && ((request) => suggestions.suggest(request, languages)),
    [suggestions, languages],
  );
  return { suggest, knownPrefixes };
}

// The prefixes the graphs of the host's dataset declare, once they are read.
export function useDatasetPrefixes(): Record<string, string> | undefined {
  const suggestions = use(TermSuggestionsContext);
  const [declared, setDeclared] = useState<Record<string, string>>();
  useEffect(() => {
    let current = true;
    suggestions?.prefixes().then(
      (prefixes) => current && setDeclared(prefixes),
      // Terms are written by the prefixes of this graph, then.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [suggestions]);
  return declared;
}
