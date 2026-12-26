import { Localized } from "@fluent/react";
import type { Quad, Term } from "@rdfjs/types";
import { prefixedIri } from "@shapething/shacl-renderer";
import { useState } from "react";
import type { useDatasetLink } from "../owl/classLink.ts";
import { prefixesOf } from "./queryWithPrefixes.ts";
import { ColumnName, IriLink, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import type { Outcome } from "./useQueryRuns.ts";
import { isNumber } from "./values.ts";
import "./savedQuery.css";

const PAGE = 200;

// What a run of a query found, as a table. `useLinks`: where its IRIs lead, the same hook for as long as it
// shows.
export function QueryResults({
  outcome,
  running,
  prefixes: known,
  useLinks = useTermLinks,
}: {
  outcome: Outcome | undefined;
  running: boolean;
  // More prefixes to write IRIs with than the query declares.
  prefixes?: Record<string, string>;
  useLinks?: typeof useTermLinks;
}) {
  const result = outcome && "result" in outcome ? outcome.result : undefined;
  const prefixes = { ...known, ...(outcome && prefixesOf(outcome.query)) };
  const triples = result?.triples;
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
            <Localized
              id={triples ? "query-triples-count" : "query-results-count"}
              vars={{ count: (triples ?? result.rows).length }}
            >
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
      {result &&
        (triples ?? result.rows).length > 0 &&
        (triples ? (
          <Triples
            triples={triples}
            describe={result.describe}
            prefixes={prefixes}
            useLinks={useLinks}
          />
        ) : (
          <ResultTable result={result} prefixes={prefixes} useLinks={useLinks} />
        ))}
    </section>
  );
}

function ResultTable({
  result,
  prefixes,
  useLinks,
}: {
  result: QueryResult;
  prefixes: Record<string, string>;
  useLinks: typeof useTermLinks;
}) {
  const { variables, rows, describe } = result;
  const [shown, setShown] = useState(PAGE);
  const resolveLink = useLinks(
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
      <More left={rows.length - shown} onMore={() => setShown(shown + PAGE)} />
    </>
  );
}

const parts = ["subject", "predicate", "object"] as const;

// What a CONSTRUCT query makes, a triple on each row.
function Triples({
  triples,
  describe,
  prefixes,
  useLinks,
}: {
  triples: Quad[];
  describe: QueryResult["describe"];
  prefixes: Record<string, string>;
  useLinks: typeof useTermLinks;
}) {
  const [shown, setShown] = useState(PAGE);
  const page = triples.slice(0, shown);
  const resolveLink = useLinks(
    page.flatMap((triple) => parts.map((part) => triple[part])),
    describe,
  );
  return (
    <>
      <div className="st-query-results__scroller">
        <table className="st-query-results__triples">
          <thead>
            <tr>
              {parts.map((part) => (
                <th key={part} scope="col">
                  <Localized id={`triple-${part}`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {page.map((triple, index) => (
              <tr key={index}>
                {parts.map((part) => (
                  <Cell
                    key={part}
                    term={triple[part]}
                    prefixes={prefixes}
                    resolveLink={resolveLink}
                    showLanguage
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <More left={triples.length - shown} onMore={() => setShown(shown + PAGE)} />
    </>
  );
}

function More({ left, onMore }: { left: number; onMore: () => void }) {
  if (left <= 0) return null;
  return (
    <button type="button" className="st-button st-button-small" onClick={onMore}>
      <Localized id="query-results-more" vars={{ count: Math.min(PAGE, left) }} />
    </button>
  );
}

function Cell({
  term,
  prefixes,
  resolveLink,
  showLanguage = false,
}: {
  term: Term | undefined;
  prefixes: Record<string, string>;
  resolveLink: ReturnType<typeof useDatasetLink>;
  // Say which language a text is in, where there can be more than one.
  showLanguage?: boolean;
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
        title={term.language || prefixedIri(term.datatype, prefixes) || term.datatype.value}
      >
        {term.value}
        {showLanguage && term.language && <small>{term.language}</small>}
      </td>
    );
  }
  return <td>{term && `_:${term.value}`}</td>;
}
