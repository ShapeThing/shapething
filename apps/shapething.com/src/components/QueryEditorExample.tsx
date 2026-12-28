import { SparqlEditor } from "@shapething/sparql-editor";
import "@shapething/sparql-editor/style.css";
import { useEffect, useEffectEvent, useState } from "react";
import { onStoreChange } from "../examples/exampleStore";
import { knownPrefixes, runQuery, suggest, type Results } from "../examples/queryEditor";
import initialQuery from "../examples/chefs.rq?raw";
import "./query-editor-example.css";

/**
 * A SPARQL editor that suggests from the example store, with the results of the query below it.
 */
export function QueryEditorExample() {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Results | { error: string }>();

  const run = async (text: string) => {
    try {
      setResults(await runQuery(text));
    } catch (error) {
      setResults({ error: error instanceof Error ? error.message : String(error) });
    }
  };

  const runCurrent = useEffectEvent(() => run(query));
  useEffect(() => {
    runCurrent();
    return onStoreChange(() => runCurrent());
  }, []);

  return (
    <div className="query-editor-example">
      <SparqlEditor
        value={query}
        onChange={setQuery}
        onRun={run}
        knownPrefixes={knownPrefixes}
        suggest={suggest}
        labelledBy="tab-writing-a-query"
      />
      <p className="query-editor-example__run">
        <button type="button" onClick={() => run(query)}>
          Run
        </button>
        <span>or press Ctrl+Enter</span>
      </p>
      <div className="query-editor-example__results" role="status">
        {results && "error" in results && (
          <p className="query-editor-example__error">{results.error}</p>
        )}
        {results && "rows" in results && (
          <table>
            <caption>
              {results.rows.length} results ({results.label})
            </caption>
            <thead>
              <tr>
                {results.variables.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((value, column) => (
                    <td key={column}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
