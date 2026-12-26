import { Localized, LocalizationProvider } from "@fluent/react";
import {
  localName,
  rdf,
  sh,
  termLabel,
  transact,
  useReactiveRead,
  type WidgetMeta,
  type WidgetProps,
} from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import {
  lazy,
  Suspense,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react";
import { LanguagesContext } from "../app/termLabel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { ManagerL10nContext } from "../l10n/L10nProvider.tsx";
import { isPartOf } from "./folders.ts";
import { inputsOf, type Input } from "./inputs.ts";
import { PreviewContext } from "./preview.ts";
import { readColumns, type QueryColumn } from "./queryColumns.ts";
import { savedQuery } from "./queryText.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import { RunQueryContext, type RunQuery } from "./runQuery.ts";
import { removeNode, seriesOf } from "./series.ts";
import "./visualisationEditor.css";

// What the editors of visualisations share: the queries one is drawn from, and a preview of it. What there
// is to choose of the columns of a query is up to each (`Fields`).

// Loaded by itself: the calendar in it is drawn by a renderer with all widgets, this one too.
const Visualisation = lazy(() =>
  import("./Visualisation.tsx").then(({ Visualisation }) => ({ default: Visualisation })),
);

export const seriesEditorMeta: WidgetMeta = {
  createTerm: () => factory.blankNode(),
  // Once for all the queries of a visualisation, each with its own button to remove it.
  singleUnifiedWidget: () => true,
  hideRemoveButton: true,
};

type SeriesFieldsComponent = ComponentType<SeriesShape & { node: Resource; onRemove: () => void }>;

export function SeriesEditor(props: WidgetProps & { Fields: SeriesFieldsComponent }) {
  const l10n = use(ManagerL10nContext);
  const runQuery = useRunOnce();
  // The form around it has the renderer's own strings.
  return (
    l10n && (
      <LocalizationProvider l10n={l10n}>
        <RunQueryContext value={runQuery}>
          <SeriesList {...props} />
        </RunQueryContext>
      </LocalizationProvider>
    )
  );
}

// Where a query is added: the button for it, or the choice of one.
const ADD = ".st-visualisation-editor > button, [data-new] select";

function SeriesList({ shape, term, Fields }: WidgetProps & { Fields: SeriesFieldsComponent }) {
  const { dataGraph, shapesGraph } = shape;
  const series = useReactiveRead(
    dataGraph,
    `visualisation-editor@${shape.focusNode.value}`,
    () => shape.getObjects() as Resource[],
  );
  const [adding, setAdding] = useState(false);
  const seriesShape = (shape.get(sh("node")) as Resource[])[0];
  const inputs = useMemo(
    () => (seriesShape ? inputsOf(shapesGraph, seriesShape) : []),
    [shapesGraph, seriesShape],
  );
  const most = shape.get(sh("maxCount")) ?? Infinity;
  const [root, focusOn] = useFocusOn();
  if (!seriesShape) return null;

  const add = (query: Resource) => {
    // The value the form already has for the first one, so this widget stays the same one.
    const node = series.length === 0 ? (term as Resource) : factory.blankNode();
    transact(dataGraph, () => {
      dataGraph.addQuad(factory.quad(node, st("query"), query));
      shape.addObject(node);
    });
    setAdding(false);
    focusOn("section:last-of-type select");
  };
  const stopAdding = () => {
    setAdding(false);
    focusOn(ADD);
  };
  const remove = (node: Resource) => {
    focusOn(ADD);
    transact(dataGraph, () => {
      shape.removeObject(node);
      removeNode(dataGraph, node);
    });
  };

  return (
    <div ref={root} className="st-visualisation-editor">
      {series.map((node) => (
        <Fields
          key={node.value}
          node={node}
          shapesGraph={shapesGraph}
          seriesShape={seriesShape}
          dataGraph={dataGraph}
          onRemove={() => remove(node)}
        />
      ))}
      {(series.length === 0 || adding) && (
        <section className="st-visualisation-editor__series" data-new>
          <QueryField
            dataGraph={dataGraph}
            shapesGraph={shapesGraph}
            seriesShape={seriesShape}
            onPick={add}
            onRemove={adding ? stopAdding : undefined}
          />
        </section>
      )}
      {series.length > 0 && !adding && series.length < most && (
        <button
          type="button"
          className="st-button st-button-small"
          onClick={() => {
            setAdding(true);
            focusOn(ADD);
          }}
        >
          <Localized id="visualisation-add-query" />
        </button>
      )}
      <Preview shape={shape} inputs={inputs} />
    </div>
  );
}

// What had the focus goes with what is added or removed: gives it to what takes its place in `root`, by a
// selector, once that is there.
export function useFocusOn(): [RefObject<HTMLDivElement | null>, (selector: string) => void] {
  const root = useRef<HTMLDivElement>(null);
  const next = useRef<string>(undefined);
  useEffect(() => {
    if (!next.current) return;
    root.current?.querySelector<HTMLElement>(next.current)?.focus();
    next.current = undefined;
  });
  return [
    root,
    (selector) => {
      next.current = selector;
    },
  ];
}

// What the visualisation will look like, once there is something to draw: the series that have all they need.
function Preview({ shape, inputs }: { shape: WidgetProps["shape"]; inputs: Input[] }) {
  const { dataGraph, focusNode } = shape;
  const term = focusNode as Resource;
  const id = useId();
  const series = useReactiveRead(dataGraph, `visualisation-preview@${term.value}`, () =>
    seriesOf(dataGraph, term),
  );
  const needed = inputs.filter(({ required }) => required).map(({ path }) => localName(path)!);
  const drawn = series.filter(
    ({ query, columns, shown }) =>
      query && needed.every((column) => columns[column]) && (inputs.length > 0 || shown.length > 0),
  );
  if (drawn.length === 0) return null;
  return (
    <section className="st-visualisation-editor__preview" aria-labelledby={id}>
      <p id={id}>
        <Localized id="visualisation-preview" />
      </p>
      <div>
        <Suspense fallback={<Localized id="loading" />}>
          <PreviewContext value={drawn}>
            <Visualisation term={term} store={dataGraph} />
          </PreviewContext>
        </Suspense>
      </div>
    </section>
  );
}

// Runs each query once while the form is open: the columns to choose from and the preview are of the
// same result.
function useRunOnce(): RunQuery | undefined {
  const runQuery = use(RunQueryContext);
  const [runs] = useState(() => new Map<string, ReturnType<RunQuery>>());
  return (
    runQuery &&
    ((query, languages) => {
      const key = JSON.stringify([query, languages]);
      let run = runs.get(key);
      if (!run) {
        runs.set(key, (run = runQuery(query, languages)));
        run.catch(() => runs.delete(key));
      }
      return run;
    })
  );
}

export type SeriesShape = { dataGraph: RdfStore; shapesGraph: RdfStore; seriesShape: Resource };

// What a query, or a folder, is called in the form.
export function useNameOf(dataGraph: RdfStore): (node: Resource) => string {
  const languages = use(LanguagesContext);
  return (node) => termLabel({ term: node, shapesGraph: dataGraph, languages }) ?? node.value;
}

// Which query, by its name, in the folder it is in. `without`: those that are not to be chosen again.
export function QueryField({
  dataGraph,
  shapesGraph,
  seriesShape,
  query,
  without = [],
  onPick,
  onRemove,
}: SeriesShape & {
  query?: Resource;
  without?: Resource[];
  onPick: (query: Resource) => void;
  onRemove?: () => void;
}) {
  const id = useId();
  const nameOf = useNameOf(dataGraph);

  const forms = shapesGraph
    .getQuads(seriesShape, sh("property"))
    .flatMap(({ object }) => shapesGraph.getQuads(object as Resource, st("queryForm")))
    .map(({ object }) => object);
  const byFolder = new Map<string, { node: Resource; name: string }[]>();
  for (const { subject } of dataGraph.getQuads(null, rdf("type"), st("Query"))) {
    const node = subject as Resource;
    const form = savedQuery(dataGraph, node)?.form;
    if (!node.equals(query)) {
      if (!forms.some((each) => form?.equals(each))) continue;
      if (without.some((each) => each.equals(node))) continue;
    }
    const folder = dataGraph.getQuads(node, isPartOf)[0]?.object as Resource | undefined;
    const name = folder ? nameOf(folder) : "";
    byFolder.set(name, [...(byFolder.get(name) ?? []), { node, name: nameOf(node) }]);
  }
  const folders = [...byFolder]
    .map(([name, queries]) => ({
      name,
      queries: queries.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const all = folders.flatMap(({ queries }) => queries);
  const gone = query && !all.some(({ node }) => node.equals(query));

  return (
    <div className="st-visualisation-editor__query">
      <label htmlFor={id}>
        <Localized id="kind-query" />
      </label>
      <SelectBox>
        <select
          id={id}
          className="st-select"
          data-empty={!query || undefined}
          value={query?.value ?? ""}
          onChange={({ target }) => {
            const picked = all.find(({ node }) => node.value === target.value);
            if (picked) onPick(picked.node);
          }}
        >
          {!query && (
            <Localized
              id={all.length > 0 ? "visualisation-pick-query" : "visualisation-no-queries"}
            >
              <option value="" />
            </Localized>
          )}
          {gone && (
            <Localized id="visualisation-query-gone">
              <option value={query.value} />
            </Localized>
          )}
          {folders.map(({ name, queries }) => {
            const options = queries.map(({ node, name }) => (
              <option key={node.value} value={node.value}>
                {name}
              </option>
            ));
            return name ? (
              <optgroup key={name} label={name}>
                {options}
              </optgroup>
            ) : (
              options
            );
          })}
        </select>
      </SelectBox>
      {onRemove && <RemoveButton id="visualisation-remove-query" onClick={onRemove} />}
    </div>
  );
}

// `id`: the message with what it removes.
export function RemoveButton({
  id,
  vars,
  onClick,
}: {
  id: string;
  vars?: Record<string, string>;
  onClick: () => void;
}) {
  return (
    <Localized id={id} attrs={{ "aria-label": true, title: true }} vars={vars}>
      <button type="button" className="st-icon-button" onClick={onClick}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M18 6l-12 12" />
          <path d="M6 6l12 12" />
        </svg>
      </button>
    </Localized>
  );
}

// The query of a series, with the columns of its result.
export type SeriesQuery = {
  query: Resource | undefined;
  // Undefined until the query has run, and when it failed.
  columns: QueryColumn[] | undefined;
  isRunning: boolean;
  prefixes: Record<string, string>;
  // Without a text there is nothing to run.
  isEmpty: boolean;
  error: string | undefined;
};

export function useSeriesQuery(dataGraph: RdfStore, node: Resource): SeriesQuery {
  const query = useReactiveRead(
    dataGraph,
    `visualisation-query@${node.value}`,
    () => dataGraph.getQuads(node, st("query"))[0]?.object as Resource | undefined,
  );
  return useQueries(dataGraph, [query])[0]!;
}

// The same for several queries, in their order.
export function useQueries(dataGraph: RdfStore, queries: (Resource | undefined)[]): SeriesQuery[] {
  const asked = queries.map((query) => {
    const saved = query && savedQuery(dataGraph, query)?.text;
    return { query, text: query && saved ? queryWithPrefixes(dataGraph, query, saved) : undefined };
  });
  const read = useColumns(asked.flatMap(({ text }) => text ?? []));
  return asked.map(({ query, text }) => {
    const { columns, error }: ReadColumns = (text !== undefined && read.get(text)) || {};
    return {
      query,
      columns,
      isRunning: !!text && !columns && error === undefined,
      prefixes: text ? prefixesOf(text) : {},
      isEmpty: !!query && !text,
      error,
    };
  });
}

// The box of a series: its query, what is wrong with that, and what to choose of it (`children`).
export function SeriesBox({
  series: { query, isRunning, isEmpty, error },
  without,
  onPick,
  onRemove,
  children,
  ...shapes
}: SeriesShape & {
  series: SeriesQuery;
  without?: Resource[];
  onPick: (query: Resource) => void;
  onRemove: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="st-visualisation-editor__series" aria-busy={isRunning}>
      <QueryField {...shapes} query={query} without={without} onPick={onPick} onRemove={onRemove} />
      {error !== undefined && (
        <p role="alert" className="st-visualisation-editor__error">
          <Localized id="query-failed" vars={{ error }} />
        </p>
      )}
      {isEmpty && (
        <p role="alert" className="st-visualisation-editor__error">
          <Localized id="visualisation-query-empty" />
        </p>
      )}
      {children}
    </section>
  );
}

// A drop-down with the renderer's arrow, as in the rest of the form.
export function SelectBox({ children }: { children: ReactNode }) {
  return (
    <div className="st-select-wrapper">
      {children}
      <span className="st-select-arrow" aria-hidden="true" />
    </div>
  );
}

type ReadColumns = { columns?: QueryColumn[]; error?: string };

// The columns of queries by their text, read by running them: one that changes again, the others not.
function useColumns(texts: string[]): Map<string, ReadColumns> {
  const runQuery = use(RunQueryContext);
  const languages = use(LanguagesContext);
  const [read, setRead] = useState({ languages, byText: new Map<string, ReadColumns>() });
  const byText = read.languages === languages ? read.byText : new Map<string, ReadColumns>();
  useEffect(() => {
    if (!runQuery) return;
    let current = true;
    const add = (text: string, columns: ReadColumns) => {
      if (!current) return;
      setRead((before) => ({
        languages,
        byText: new Map(before.languages === languages ? before.byText : []).set(text, columns),
      }));
    };
    for (const text of new Set(texts)) {
      if (byText.has(text)) continue;
      readColumns(text, runQuery, languages).then(
        (columns) => add(text, { columns }),
        (error: unknown) =>
          add(text, { error: error instanceof Error ? error.message : String(error) }),
      );
    }
    return () => {
      current = false;
    };
    // The host's function is another one at each of its renders, and does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(texts), languages, runQuery === undefined]);
  return byText;
}
