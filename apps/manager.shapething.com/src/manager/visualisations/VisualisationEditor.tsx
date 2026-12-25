import { Localized } from "@fluent/react";
import type { NamedNode, Term } from "@rdfjs/types";
import {
  bestByLanguage,
  localName,
  sh,
  transact,
  useReactiveRead,
  type WidgetProps,
} from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { use, useEffect, useId, useMemo, useState } from "react";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { columnTerm, SUBJECT } from "./constructTable.ts";
import { fits, guessColumns, inputsOf, type Input } from "./inputs.ts";
import type { QueryColumn } from "./queryColumns.ts";
import { columnName } from "./resultTerms.tsx";
import {
  SelectBox,
  SeriesBox,
  SeriesEditor,
  useSeriesQuery,
  type SeriesShape,
} from "./SeriesEditor.tsx";
import { columnOf } from "./series.ts";

// st:VisualisationEditor: the queries a visualisation is drawn from, and which column of each goes where.
// What there is to fill in, it reads from the shape of a series (inputsOf); picking a query fills in the
// columns that likely belong there.
export default function VisualisationEditor(props: WidgetProps) {
  return <SeriesEditor {...props} Fields={SeriesFields} />;
}

// A query, and the column for each thing the visualisation needs.
function SeriesFields({
  node,
  onRemove,
  ...shapes
}: SeriesShape & { node: Resource; onRemove: () => void }) {
  const { dataGraph, shapesGraph, seriesShape } = shapes;
  const inputs = useMemo(() => inputsOf(shapesGraph, seriesShape), [shapesGraph, seriesShape]);
  const series = useSeriesQuery(dataGraph, node);
  const { columns, isRunning, prefixes } = series;
  const chosen = useReactiveRead(dataGraph, `visualisation-columns@${node.value}`, () =>
    inputs.map(({ path }) => columnOf(dataGraph.getQuads(node, path)[0]?.object)),
  );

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
    <SeriesBox {...shapes} series={series} onPick={pick} onRemove={onRemove}>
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
    </SeriesBox>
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
