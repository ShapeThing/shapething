import { Localized, LocalizationProvider } from "@fluent/react";
import type { NamedNode, Term } from "@rdfjs/types";
import {
  bestByLanguage,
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
  type ReactNode,
} from "react";
import { LanguagesContext } from "../app/termLabel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { InterfaceLanguageContext, ManagerL10nContext } from "../l10n/L10nProvider.tsx";
import { columnTerm, SUBJECT } from "./constructTable.ts";
import { isPartOf } from "./folders.ts";
import { fits, guessColumns, inputsOf, type Input } from "./inputs.ts";
import { readColumns, type QueryColumn } from "./queryColumns.ts";
import { savedQuery } from "./queryText.ts";
import { prefixesOf, queryWithPrefixes } from "./queryWithPrefixes.ts";
import { columnName } from "./resultTerms.tsx";
import { PreviewContext } from "./preview.ts";
import { RunQueryContext, type RunQuery } from "./runQuery.ts";
import { columnOf, seriesOf } from "./series.ts";
import "./visualisationEditor.css";

// Loaded by itself: the calendar in it is drawn by a renderer with all widgets, this one too.
const Visualisation = lazy(() =>
  import("./Visualisation.tsx").then(({ Visualisation }) => ({ default: Visualisation })),
);

export const visualisationEditorMeta: WidgetMeta = {
  createTerm: () => factory.blankNode(),
  // Once for all the queries of a visualisation, each with its own button to remove it.
  singleUnifiedWidget: () => true,
  hideRemoveButton: true,
};

// st:VisualisationEditor: the queries a visualisation is drawn from, and which column of each goes where.
// What there is to fill in, it reads from the shape of a series (inputsOf); picking a query fills in the
// columns that likely belong there.
export default function VisualisationEditor(props: WidgetProps) {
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

function SeriesList({ shape, term }: WidgetProps) {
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
      for (const quad of dataGraph.getQuads(node)) dataGraph.removeQuad(quad);
    });
  };

  return (
    <div ref={root} className="st-visualisation-editor">
      {series.map((node) => (
        <SeriesFields
          key={node.value}
          node={node}
          inputs={inputs}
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
    ({ query, columns }) => query && needed.every((column) => columns[column]),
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

type SeriesShape = { dataGraph: RdfStore; shapesGraph: RdfStore; seriesShape: Resource };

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

// A query, and the column for each thing the visualisation needs.
function SeriesFields({
  node,
  inputs,
  onRemove,
  ...shapes
}: SeriesShape & { node: Resource; inputs: Input[]; onRemove: () => void }) {
  const { dataGraph } = shapes;
  const query = useReactiveRead(
    dataGraph,
    `visualisation-query@${node.value}`,
    () => dataGraph.getQuads(node, st("query"))[0]?.object as Resource | undefined,
  );
  const chosen = useReactiveRead(dataGraph, `visualisation-columns@${node.value}`, () =>
    inputs.map(({ path }) => columnOf(dataGraph.getQuads(node, path)[0]?.object)),
  );
  const saved = query && savedQuery(dataGraph, query)?.text;
  const text = query && saved && queryWithPrefixes(dataGraph, query, saved);
  const { columns, error } = useColumns(text || undefined);
  const isRunning = !!text && !columns && error === undefined;
  const prefixes = text ? prefixesOf(text) : {};

  const set = (path: NamedNode, value: Term | undefined) => {
    for (const quad of dataGraph.getQuads(node, path)) dataGraph.removeQuad(quad);
    if (value) dataGraph.addQuad(factory.quad(node, path, value as Resource));
  };

  // Columns the query no longer had, by the path of the input that has another one now.
  const [replaced, setReplaced] = useState<Record<string, string | undefined>>({});
  // A query without any column yet, as one just picked, has them filled in once they are known. When the
  // query was changed since, only those it no longer has: what was left empty stays so.
  useEffect(() => {
    if (!columns) return;
    const isNew = !chosen.some(Boolean);
    const kept = new Map<string, string>();
    const gone: Record<string, string> = {};
    inputs.forEach(({ path }, index) => {
      const name = chosen[index];
      if (!name) return;
      if (columns.some((column) => column.name === name)) kept.set(path.value, name);
      else gone[path.value] = name;
    });
    const open = isNew ? inputs : inputs.filter((_, index) => chosen[index]);
    const guessed = [...guessColumns(open, columns, kept)].filter(([path]) => !kept.has(path));
    if (guessed.length === 0) return;
    transact(dataGraph, () => {
      for (const [path, column] of guessed) set(factory.namedNode(path), columnTerm(column));
    });
    setReplaced(
      Object.fromEntries(Object.entries(gone).filter(([path]) => new Map(guessed).has(path))),
    );
    // Only for other columns: what the user clears after that stays empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns]);

  const pick = (next: Resource) => {
    setReplaced({});
    transact(dataGraph, () => {
      set(st("query"), next);
      // Those of the other query say nothing about this one.
      for (const { path } of inputs) set(path, undefined);
    });
  };

  return (
    <section className="st-visualisation-editor__series" aria-busy={isRunning}>
      <QueryField {...shapes} query={query} onPick={pick} onRemove={onRemove} />
      {error !== undefined && (
        <p role="alert" className="st-visualisation-editor__error">
          <Localized id="query-failed" vars={{ error }} />
        </p>
      )}
      {query && !text && (
        <p role="alert" className="st-visualisation-editor__error">
          <Localized id="visualisation-query-empty" />
        </p>
      )}
      <div className="st-visualisation-editor__inputs">
        {inputs.map((input, index) => (
          <ColumnField
            key={input.path.value}
            input={input}
            shapesGraph={shapes.shapesGraph}
            columns={columns}
            isRunning={isRunning}
            prefixes={prefixes}
            value={chosen[index]}
            replaced={replaced[input.path.value]}
            onPick={(column) => {
              setReplaced((all) => ({ ...all, [input.path.value]: undefined }));
              transact(dataGraph, () => set(input.path, column ? columnTerm(column) : undefined));
            }}
          />
        ))}
      </div>
    </section>
  );
}

function ColumnField({
  input,
  shapesGraph,
  columns,
  isRunning,
  prefixes,
  value,
  replaced,
  onPick,
}: {
  input: Input;
  shapesGraph: RdfStore;
  // Undefined until the query has run, and when it failed.
  columns: QueryColumn[] | undefined;
  isRunning: boolean;
  prefixes: Record<string, string>;
  value: string | undefined;
  // The column it had, which is no longer in the result.
  replaced: string | undefined;
  onPick: (column: string | undefined) => void;
}) {
  const id = useId();
  const language = use(InterfaceLanguageContext);
  const text = (predicate: NamedNode) =>
    bestByLanguage(
      shapesGraph.getQuads(input.shape, predicate).map(({ object }) => object),
      [language],
    )?.value;
  const fitting = columns?.filter((column) => column.name === value || fits(input, column)) ?? [];
  const isGone = columns !== undefined && value && !fitting.some(({ name }) => name === value);
  const nothing = columns !== undefined && fitting.length === 0 && !value;
  const hint = `${id}-hint`;

  return (
    <div className="st-visualisation-editor__input">
      <label htmlFor={id}>
        {text(sh("name"))}
        {input.required && (
          <span className="st-visualisation-editor__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <SelectBox>
        <select
          id={id}
          className="st-select"
          aria-describedby={hint}
          aria-invalid={isGone || (input.required && columns && !value) || undefined}
          value={value ?? ""}
          disabled={!columns}
          onChange={({ target }) => onPick(target.value || undefined)}
        >
          {(!input.required || !value) && (
            <Localized
              id={
                isRunning
                  ? "query-running"
                  : input.required
                    ? "visualisation-pick-column"
                    : "visualisation-no-column"
              }
            >
              <option value="" />
            </Localized>
          )}
          {value && (!columns || isGone) && (
            <Localized
              id={isGone ? "visualisation-column-gone" : "visualisation-column"}
              vars={{ column: columnName(value, prefixes) }}
            >
              <option value={value} />
            </Localized>
          )}
          {fitting.map((column) => (
            <ColumnOption key={column.name} column={column} prefixes={prefixes} />
          ))}
        </select>
      </SelectBox>
      {replaced && (
        <p role="status" data-replaced>
          <Localized
            id="visualisation-column-replaced"
            vars={{ column: columnName(replaced, prefixes) }}
          />
        </p>
      )}
      <p id={hint} data-nothing={nothing || undefined}>
        {nothing && input.required ? (
          <Localized id="visualisation-nothing-fits" />
        ) : (
          text(sh("description"))
        )}
      </p>
    </div>
  );
}

// A column by its name, with a value of it: what a name such as ?x stands for shows from that.
function ColumnOption({
  column: { name, values },
  prefixes,
}: {
  column: QueryColumn;
  prefixes: Record<string, string>;
}) {
  const [value] = values;
  const example =
    value?.termType === "NamedNode" ? (localName(value) ?? value.value) : value?.value;
  const short = example && example.length > 40 ? `${example.slice(0, 39)}…` : example;
  return (
    <Localized
      id={name === SUBJECT ? "visualisation-column-subject" : "visualisation-column-example"}
      vars={{ column: columnName(name, prefixes), example: short ?? "–" }}
    >
      <option value={name} />
    </Localized>
  );
}

// A drop-down with the renderer's arrow, as in the rest of the form.
function SelectBox({ children }: { children: ReactNode }) {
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
