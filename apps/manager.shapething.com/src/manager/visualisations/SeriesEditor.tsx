import { Localized, LocalizationProvider } from "@fluent/react";
import type { Quad_Subject } from "@rdfjs/types";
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
import { seriesOf } from "./series.ts";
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
  // What had the focus goes with a query that is added or removed: what takes its place gets it.
  const root = useRef<HTMLDivElement>(null);
  const focusOn = useRef<string>(undefined);
  useEffect(() => {
    if (!focusOn.current) return;
    root.current?.querySelector<HTMLElement>(focusOn.current)?.focus();
    focusOn.current = undefined;
  });
  if (!seriesShape) return null;

  const add = (query: Resource) => {
    // The value the form already has for the first one, so this widget stays the same one.
    const node = series.length === 0 ? (term as Resource) : factory.blankNode();
    transact(dataGraph, () => {
      dataGraph.addQuad(factory.quad(node, st("query"), query));
      shape.addObject(node);
    });
    setAdding(false);
    focusOn.current = "section:last-of-type select";
  };
  const stopAdding = () => {
    setAdding(false);
    focusOn.current = ADD;
  };
  const remove = (node: Resource) => {
    focusOn.current = ADD;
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
            focusOn.current = ADD;
          }}
        >
          <Localized id="visualisation-add-query" />
        </button>
      )}
      <Preview shape={shape} inputs={inputs} />
    </div>
  );
}

// All that is said about a node, and about the blank nodes below it, such as a list.
export function removeNode(store: RdfStore, node: Quad_Subject) {
  for (const quad of store.getQuads(node)) {
    store.removeQuad(quad);
    if (quad.object.termType === "BlankNode") removeNode(store, quad.object);
  }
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

// Which query, by its name, in the folder it is in.
function QueryField({
  dataGraph,
  shapesGraph,
  seriesShape,
  query,
  onPick,
  onRemove,
}: SeriesShape & {
  query?: Resource;
  onPick: (query: Resource) => void;
  onRemove?: () => void;
}) {
  const id = useId();
  const languages = use(LanguagesContext);
  const nameOf = (node: Resource) =>
    termLabel({ term: node, shapesGraph: dataGraph, languages }) ?? node.value;

  const forms = shapesGraph
    .getQuads(seriesShape, sh("property"))
    .flatMap(({ object }) => shapesGraph.getQuads(object as Resource, st("queryForm")))
    .map(({ object }) => object);
  const byFolder = new Map<string, { node: Resource; name: string }[]>();
  for (const { subject } of dataGraph.getQuads(null, rdf("type"), st("Query"))) {
    const node = subject as Resource;
    const form = savedQuery(dataGraph, node)?.form;
    if (!node.equals(query) && !forms.some((each) => form?.equals(each))) continue;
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
      {onRemove && (
        <Localized id="visualisation-remove-query" attrs={{ "aria-label": true, title: true }}>
          <button type="button" className="st-icon-button" onClick={onRemove}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M18 6l-12 12" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </Localized>
      )}
    </div>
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
  const saved = query && savedQuery(dataGraph, query)?.text;
  const text = query && saved && queryWithPrefixes(dataGraph, query, saved);
  const { columns, error } = useColumns(text || undefined);
  return {
    query,
    columns,
    isRunning: !!text && !columns && error === undefined,
    prefixes: text ? prefixesOf(text) : {},
    isEmpty: !!query && !text,
    error,
  };
}

// The box of a series: its query, what is wrong with that, and what to choose of it (`children`).
export function SeriesBox({
  series: { query, isRunning, isEmpty, error },
  onPick,
  onRemove,
  children,
  ...shapes
}: SeriesShape & {
  series: SeriesQuery;
  onPick: (query: Resource) => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <section className="st-visualisation-editor__series" aria-busy={isRunning}>
      <QueryField {...shapes} query={query} onPick={onPick} onRemove={onRemove} />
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

// The columns of a query, read by running it: again when it changes.
function useColumns(text: string | undefined): { columns?: QueryColumn[]; error?: string } {
  const runQuery = use(RunQueryContext);
  const languages = use(LanguagesContext);
  const [read, setRead] = useState<{ text: string; columns?: QueryColumn[]; error?: string }>();
  useEffect(() => {
    if (!text || !runQuery) return;
    let current = true;
    readColumns(text, runQuery, languages).then(
      (columns) => current && setRead({ text, columns }),
      (error: unknown) =>
        current && setRead({ text, error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      current = false;
    };
    // The host's function is another one at each of its renders, and does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, languages, runQuery === undefined]);
  return read && read.text === text ? read : {};
}
