import { Localized } from "@fluent/react";
import type { Term } from "@rdfjs/types";
import { prefixedIri } from "@shapething/shacl-renderer";
import { useState } from "react";
import { QueryResizer } from "../app/SidebarResizer.tsx";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import type { useDatasetLink } from "../owl/classLink.ts";
import { QueryEditor } from "./QueryEditor.tsx";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import { savedQuery } from "./queryText.ts";
import { ColumnName, IriLink, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useQueryRuns, type Outcome } from "./useQueryRuns.ts";
import { isNumber } from "./values.ts";
import "./savedQuery.css";

const PAGE = 200;

// A saved query on its page: its text, and what it finds beside it. Run when the page opens and when the
// text changes, and again with Run, for what the other graphs say by then.
export function SavedQuery({ term }: { term: Resource }) {
  const { store } = useDataModel();
  const text = savedQuery(store, term)?.text;
  const query = text && queryWithPrefixes(store, term, text);
  const { enabled, outcomes, running, again } = useQueryRuns(query ? [query] : []);
  return (
    <div className="st-saved-query">
      <div className="st-saved-query__text">
        <QueryEditor term={term} onRun={again} />
        {enabled && <QueryResizer />}
      </div>
      {enabled && <Results outcome={query ? outcomes?.[0] : undefined} running={running} />}
    </div>
  );
}

function Results({ outcome, running }: { outcome: Outcome | undefined; running: boolean }) {
  const result = outcome && "result" in outcome ? outcome.result : undefined;
  return (
    <section className="st-query-results" aria-busy={running}>
      <header>
        <h3>
          <Localized id="query-results" />
        </h3>
        {running ? (
          <Localized id="query-running">
            <span role="status" />
          </Localized>
        ) : (
          result && (
            <Localized id="query-results-count" vars={{ count: result.rows.length }}>
              <span role="status" />
            </Localized>
          )
        )}
      </header>
      {outcome && "error" in outcome && (
        <p role="alert" className="st-query-results__error">
          <Localized id="query-failed" vars={{ error: outcome.error }} />
        </p>
      )}
      {result && result.rows.length > 0 && (
        <ResultTable result={result} prefixes={prefixesOf(outcome!.query)} />
      )}
    </section>
  );
}

function ResultTable({
  result,
  prefixes,
}: {
  result: QueryResult;
  prefixes: Record<string, string>;
}) {
  const { variables, rows, describe } = result;
  const [shown, setShown] = useState(PAGE);
  const resolveLink = useTermLinks(
    rows.slice(0, shown).flatMap((row) => Object.values(row)),
    describe,
  );
  return (
    <>
      <div className="st-query-results__scroller">
        <table>
          <thead>
            <tr>
              {variables.map((variable) => (
                <th key={variable} scope="col">
                  <ColumnName column={variable} prefixes={prefixes} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row, index) => (
              <tr key={index}>
                {variables.map((variable) => (
                  <Cell
                    key={variable}
                    term={row[variable]}
                    prefixes={prefixes}
                    resolveLink={resolveLink}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <button
          type="button"
          className="st-button st-button-small"
          onClick={() => setShown(shown + PAGE)}
        >
          <Localized
            id="query-results-more"
            vars={{ count: Math.min(PAGE, rows.length - shown) }}
          />
        </button>
      )}
    </>
  );
}

function Cell({
  term,
  prefixes,
  resolveLink,
}: {
  term: Term | undefined;
  prefixes: Record<string, string>;
  resolveLink: ReturnType<typeof useDatasetLink>;
}) {
  if (term?.termType === "NamedNode") {
    return (
      <td>
        <IriLink term={term} prefixes={prefixes} resolveLink={resolveLink} />
      </td>
    );
  }
  if (term?.termType === "Literal") {
    return (
      <td
        data-numeric={isNumber(term) || undefined}
        lang={term.language || undefined}
        title={term.language || prefixedIri(term.datatype) || term.datatype.value}
      >
        {term.value}
      </td>
    );
  }
  return <td>{term && `_:${term.value}`}</td>;
}
