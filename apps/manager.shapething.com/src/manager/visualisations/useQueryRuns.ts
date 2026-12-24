import { use, useEffect, useRef, useState } from "react";
import { LanguagesContext } from "../app/termLabel.ts";
import { RunQueryContext, type QueryResult } from "./runQuery.ts";

// How a run of a query ended.
export type Outcome = { query: string } & ({ result: QueryResult } | { error: string });

// Runs queries when their page opens and when one changes, or the language of the labels, and again with `again`, for what the other
// graphs say by then. The last outcomes stay until the next ones are all there: without them the page
// would shrink and scroll away at every run. `outcomes` is undefined before the first.
export function useQueryRuns(queries: string[]): {
  // Whether the host runs queries at all.
  enabled: boolean;
  outcomes: Outcome[] | undefined;
  running: boolean;
  again: () => void;
} {
  const runQuery = use(RunQueryContext);
  const languages = use(LanguagesContext);
  const [outcomes, setOutcomes] = useState<Outcome[]>();
  const [running, setRunning] = useState(false);
  const latest = useRef(0);

  const start = async () => {
    if (!runQuery || queries.length === 0) return;
    const run = ++latest.current;
    setRunning(true);
    const next = await Promise.all(
      queries.map((query) =>
        runQuery(query, languages).then(
          (result): Outcome => ({ query, result }),
          (error: unknown): Outcome => ({
            query,
            error: error instanceof Error ? error.message : String(error),
          }),
        ),
      ),
    );
    // Another one was started since.
    if (run !== latest.current) return;
    setOutcomes(next);
    setRunning(false);
  };

  // Which queries were run by themselves: a page that comes back on screen runs its effects again
  // (KeepAliveOutlet), but still has its results.
  const opened = useRef<string>(undefined);
  const key = JSON.stringify([queries, languages]);
  useEffect(() => {
    if (!runQuery || opened.current === key) return;
    opened.current = key;
    void start();
    // `start` runs the queries of `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runQuery, key]);

  return { enabled: runQuery !== undefined, outcomes, running, again: () => void start() };
}
