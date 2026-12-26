import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Localized, useLocalization } from "@fluent/react";
import type { Literal, Term } from "@rdfjs/types";
import {
  bestByLanguage,
  rdfs,
  transact,
  useContentLanguage,
  useDeferredInput,
  useReactiveRead,
  type WidgetProps,
} from "@shapething/shacl-renderer";
import { useEffect, useId, useState } from "react";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { ColumnSelect } from "./ColumnSelect.tsx";
import { headingOf } from "./resultTerms.tsx";
import {
  QueryField,
  RemoveButton,
  SeriesBox,
  SeriesEditor,
  useFocusOn,
  useNameOf,
  useQueries,
  type SeriesQuery,
  type SeriesShape,
} from "./SeriesEditor.tsx";
import { columnsOfTable, mergeOf, queriesOf, type TableColumn } from "./series.ts";
import { bindColumn, bindMerge, fillColumns, unbindQuery, writeColumns } from "./tableData.ts";
import "./tableEditor.css";

// st:TableEditor: the queries of a table, whose rows are below each other or merged, and its columns:
// any number of them, in the order they are dragged in, each with a heading and the column of each query
// that fills it. A query that is picked fills in those it likely needs.
export default function TableEditor(props: WidgetProps) {
  return <SeriesEditor {...props} Fields={TableFields} />;
}

// Where a query is added: the button for it, or the choice of one.
const ADD = ".st-table-editor__add-query, [data-new] select";

function TableFields({
  node,
  onRemove,
  ...shapes
}: SeriesShape & { node: Resource; onRemove: () => void }) {
  const { dataGraph } = shapes;
  const id = useId();
  const [root, focusOn] = useFocusOn();
  const [adding, setAdding] = useState(false);
  const queries = useReactiveRead(dataGraph, `table-queries@${node.value}`, () =>
    queriesOf(dataGraph, node),
  );
  const columns = useReactiveRead(dataGraph, `table-columns@${node.value}`, () =>
    columnsOfTable(dataGraph, node),
  );
  const series = useQueries(dataGraph, queries);
  const nodes = columns.map((column) => column.node);
  const write = (next: Resource[]) =>
    transact(dataGraph, () => writeColumns(dataGraph, node, next));

  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const placeOf = (id: string | number) => nodes.findIndex(({ value }) => value === id);
    write(arrayMove(nodes, placeOf(active.id), placeOf(over.id)));
  };

  return (
    <div ref={root} className="st-table-editor">
      {series.map((each) => (
        <TableQuery
          key={each.query!.value}
          {...shapes}
          node={node}
          query={each.query!}
          series={each}
          without={queries}
          onRemove={() => {
            focusOn(ADD);
            if (queries.length === 1) return onRemove();
            transact(dataGraph, () => {
              unbindQuery(dataGraph, node, each.query!);
              for (const quad of dataGraph.getQuads(node, st("query"), each.query))
                dataGraph.removeQuad(quad);
            });
          }}
        />
      ))}
      {adding ? (
        <section className="st-visualisation-editor__series" data-new>
          <QueryField
            {...shapes}
            without={queries}
            onPick={(query) => {
              dataGraph.addQuad(factory.quad(node, st("query"), query));
              setAdding(false);
              focusOn("section:last-of-type select");
            }}
            onRemove={() => {
              setAdding(false);
              focusOn(ADD);
            }}
          />
        </section>
      ) : (
        <button
          type="button"
          className="st-button st-button-small st-table-editor__add-query"
          onClick={() => {
            setAdding(true);
            focusOn(ADD);
          }}
        >
          <Localized id="visualisation-add-query" />
        </button>
      )}
      {series.length > 1 && <MergeOn node={node} series={series} dataGraph={dataGraph} />}
      <p id={id}>
        <Localized id="table-columns" />
      </p>
      {columns.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext
            items={nodes.map(({ value }) => value)}
            strategy={verticalListSortingStrategy}
          >
            <ul aria-labelledby={id}>
              {columns.map((column) => (
                <ColumnRow
                  key={column.node.value}
                  column={column}
                  series={series}
                  dataGraph={dataGraph}
                  onRemove={() => {
                    focusOn(".st-table-editor__add-column");
                    write(nodes.filter((each) => each !== column.node));
                  }}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <button
        type="button"
        className="st-button st-button-small st-table-editor__add-column"
        onClick={() => {
          write([...nodes, factory.blankNode()]);
          focusOn("li:last-of-type input");
        }}
      >
        <Localized id="table-add-column" />
      </button>
    </div>
  );
}

// A query of the table, which fills in its columns once they are known.
function TableQuery({
  node,
  query,
  series,
  without,
  onRemove,
  ...shapes
}: SeriesShape & {
  node: Resource;
  query: Resource;
  series: SeriesQuery;
  without: Resource[];
  onRemove: () => void;
}) {
  const { dataGraph } = shapes;
  const { columns } = series;
  // Only for the columns of a query just picked: when it is taken out of all of them, that stays so.
  useEffect(() => {
    if (!columns) return;
    const isUsed = columnsOfTable(dataGraph, node).some(({ bindings }) =>
      bindings.some((binding) => binding.query.equals(query)),
    );
    if (!isUsed) transact(dataGraph, () => fillColumns(dataGraph, node, query, columns));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns]);

  const pick = (next: Resource) =>
    transact(dataGraph, () => {
      // Those of the other query say nothing about this one.
      unbindQuery(dataGraph, node, query);
      for (const quad of dataGraph.getQuads(node, st("query"), query)) dataGraph.removeQuad(quad);
      dataGraph.addQuad(factory.quad(node, st("query"), next));
    });

  return (
    <SeriesBox {...shapes} series={series} without={without} onPick={pick} onRemove={onRemove} />
  );
}

// What the rows of the queries are merged on: a column of each, also one the table does not show.
function MergeOn({
  node,
  series,
  dataGraph,
}: {
  node: Resource;
  series: SeriesQuery[];
  dataGraph: SeriesShape["dataGraph"];
}) {
  const id = useId();
  const nameOf = useNameOf(dataGraph);
  const bindings = useReactiveRead(
    dataGraph,
    `table-merge@${node.value}`,
    () => mergeOf(dataGraph, node)?.bindings ?? [],
  );
  return (
    <>
      <p id={id}>
        <Localized id="table-merge" />
      </p>
      <div
        role="group"
        aria-labelledby={id}
        aria-describedby={`${id}-help`}
        className="st-table-editor__merge"
      >
        <p id={`${id}-help`}>
          <Localized id="table-merge-help" />
        </p>
        <div className="st-table-editor__column">
          {series.map(({ query, columns, isRunning, prefixes }, index) => {
            const value = bindings.find((each) => each.query.equals(query!))?.column;
            const isGone = !!value && !!columns && !columns.some((each) => each.name === value);
            return (
              <div key={query!.value}>
                <label htmlFor={`${id}-${index}`}>{nameOf(query!)}</label>
                <ColumnSelect
                  id={`${id}-${index}`}
                  columns={columns}
                  isRunning={isRunning}
                  prefixes={prefixes}
                  value={value}
                  required={false}
                  // One by itself has nothing to be merged with.
                  isInvalid={isGone || (!value && bindings.length === 1)}
                  onPick={(next) =>
                    transact(dataGraph, () => bindMerge(dataGraph, node, query!, next))
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

// A column of the table: its heading, and what fills it of each query.
function ColumnRow({
  column: { node, labels, bindings },
  series,
  dataGraph,
  onRemove,
}: {
  column: TableColumn;
  series: SeriesQuery[];
  dataGraph: SeriesShape["dataGraph"];
  onRemove: () => void;
}) {
  const id = useId();
  const { l10n } = useLocalization();
  const { activeLanguage } = useContentLanguage();
  const nameOf = useNameOf(dataGraph);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: node.value,
  });
  const bindingOf = (query: Resource) => bindings.find((each) => each.query.equals(query))?.column;
  // As on the page: what the first query that fills it calls it.
  const [first] = series.flatMap(({ query }) => bindingOf(query!) ?? []);
  const fallback = first ? headingOf(first, "") : l10n.getString("table-column-new");
  const name = bestByLanguage(labels, [activeLanguage])?.value ?? fallback;
  const isEmpty = !first && series.every(({ isRunning }) => !isRunning);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
    >
      <Localized
        id="table-column-move"
        attrs={{ "aria-label": true, title: true }}
        vars={{ column: name }}
      >
        <button type="button" className="st-table-editor__handle" {...listeners} {...attributes}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01" />
          </svg>
        </button>
      </Localized>
      <div className="st-table-editor__column">
        <div>
          <label htmlFor={`${id}-heading`}>
            <Localized id="table-column-heading" />
          </label>
          <Heading
            id={`${id}-heading`}
            node={node}
            labels={labels}
            fallback={fallback}
            dataGraph={dataGraph}
          />
        </div>
        {series.map(({ query, columns, isRunning, prefixes }, index) => {
          const value = bindingOf(query!);
          const isGone = !!value && !!columns && !columns.some((each) => each.name === value);
          return (
            <div key={query!.value}>
              <label htmlFor={`${id}-${index}`}>{nameOf(query!)}</label>
              <ColumnSelect
                id={`${id}-${index}`}
                columns={columns}
                isRunning={isRunning}
                prefixes={prefixes}
                value={value}
                required={series.length === 1}
                isInvalid={isGone || isEmpty}
                onPick={(next) =>
                  transact(dataGraph, () => bindColumn(dataGraph, node, query!, next))
                }
              />
            </div>
          );
        })}
      </div>
      <RemoveButton id="table-column-remove" vars={{ column: name }} onClick={onRemove} />
    </li>
  );
}

// The heading of a column in the language the form is in. Without one it is what the query calls it.
function Heading({
  id,
  node,
  labels,
  fallback,
  dataGraph,
}: {
  id: string;
  node: Resource;
  labels: Term[];
  fallback: string;
  dataGraph: SeriesShape["dataGraph"];
}) {
  const { activeLanguage } = useContentLanguage();
  const literals = labels.filter((label): label is Literal => label.termType === "Literal");
  const own =
    literals.find(({ language }) => language === activeLanguage) ??
    literals.find(({ language }) => !language);
  const { localValue, onChange, onBlur } = useDeferredInput(
    own ?? factory.literal(""),
    (value: string) =>
      transact(dataGraph, () => {
        // As the store has it, in whichever graph that is.
        const before = own ? dataGraph.getQuads(node, rdfs("label"), own) : [];
        for (const quad of before) dataGraph.removeQuad(quad);
        const heading = value.trim();
        if (!heading) return;
        dataGraph.addQuad(
          factory.quad(node, rdfs("label"), factory.literal(heading, activeLanguage)),
        );
      }),
  );
  return (
    <input
      id={id}
      type="text"
      className="st-input"
      lang={activeLanguage}
      placeholder={bestByLanguage(literals, [activeLanguage])?.value ?? fallback}
      value={localValue}
      onChange={onChange}
      onBlur={onBlur}
    />
  );
}
