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
import type { Literal } from "@rdfjs/types";
import {
  bestByLanguage,
  localName,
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
import { SUBJECT } from "./constructTable.ts";
import type { QueryColumn } from "./queryColumns.ts";
import { columnName, headingOf } from "./resultTerms.tsx";
import { SeriesBox, SeriesEditor, useSeriesQuery, type SeriesShape } from "./SeriesEditor.tsx";
import { shownColumns, type ShownColumn } from "./series.ts";
import { firstColumns, orderedColumns, showColumns } from "./tableData.ts";
import "./tableEditor.css";

// st:TableEditor: the query of a table, and which of its columns the table has: any number of them, in the
// order they are dragged in, each with a heading. A query that is picked starts with those it likely needs.
export default function TableEditor(props: WidgetProps) {
  return <SeriesEditor {...props} Fields={TableFields} />;
}

function TableFields({
  node,
  onRemove,
  ...shapes
}: SeriesShape & { node: Resource; onRemove: () => void }) {
  const { dataGraph } = shapes;
  const id = useId();
  const series = useSeriesQuery(dataGraph, node);
  const { columns, prefixes } = series;
  const shown = useReactiveRead(dataGraph, `table-columns@${node.value}`, () =>
    shownColumns(dataGraph, node),
  );
  const names = shown.map(({ column }) => column);
  // How the columns are listed, those that are not in the table too.
  const [order, setOrder] = useState<string[]>([]);
  const all = orderedColumns(order, names, columns?.map(({ name }) => name) ?? []);
  const show = (next: string[]) => transact(dataGraph, () => showColumns(dataGraph, node, next));

  // Only for the columns of a query just picked: when all are unchecked, that stays so.
  useEffect(() => {
    if (columns && names.length === 0) show(firstColumns(columns));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns]);

  const pick = (query: Resource) => {
    setOrder([]);
    transact(dataGraph, () => {
      for (const quad of dataGraph.getQuads(node, st("query"))) dataGraph.removeQuad(quad);
      dataGraph.addQuad(factory.quad(node, st("query"), query));
      // Those of the other query say nothing about this one.
      showColumns(dataGraph, node, []);
    });
  };
  const toggle = (name: string) => {
    setOrder(all);
    show(all.filter((each) => names.includes(each) !== (each === name)));
  };
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const next = arrayMove(all, all.indexOf(String(active.id)), all.indexOf(String(over.id)));
    setOrder(next);
    show(next.filter((name) => names.includes(name)));
  };

  return (
    <SeriesBox {...shapes} series={series} onPick={pick} onRemove={onRemove}>
      {all.length > 0 && (
        <div className="st-table-editor">
          <p id={id}>
            <Localized id="table-columns" />
          </p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={all} strategy={verticalListSortingStrategy}>
              <ul aria-labelledby={id}>
                {all.map((name) => (
                  <ColumnRow
                    key={name}
                    name={name}
                    column={columns?.find((column) => column.name === name)}
                    isGone={
                      columns !== undefined && !columns.some((column) => column.name === name)
                    }
                    prefixes={prefixes}
                    shown={shown.find(({ column }) => column === name)}
                    dataGraph={dataGraph}
                    onToggle={() => toggle(name)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </div>
      )}
    </SeriesBox>
  );
}

// A column of the query: whether the table has it, and its heading there.
function ColumnRow({
  name,
  column,
  isGone,
  prefixes,
  shown,
  dataGraph,
  onToggle,
}: {
  name: string;
  column: QueryColumn | undefined;
  // It is in the table, but no longer in the result.
  isGone: boolean;
  prefixes: Record<string, string>;
  shown: ShownColumn | undefined;
  dataGraph: SeriesShape["dataGraph"];
  onToggle: () => void;
}) {
  const { l10n } = useLocalization();
  const subject = l10n.getString("column-subject");
  const label = name === SUBJECT ? subject : columnName(name, prefixes);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: name,
  });
  const value = column?.values[0];
  const example = value?.termType === "NamedNode" ? localName(value) : value?.value;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
    >
      <Localized
        id="table-column-move"
        attrs={{ "aria-label": true, title: true }}
        vars={{ column: label }}
      >
        <button type="button" className="st-table-editor__handle" {...listeners} {...attributes}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01" />
          </svg>
        </button>
      </Localized>
      <label>
        <input type="checkbox" checked={shown !== undefined} onChange={onToggle} />
        <span data-gone={isGone || undefined}>
          {isGone ? <Localized id="visualisation-column-gone" vars={{ column: label }} /> : label}
          {example && <small>{example}</small>}
        </span>
      </label>
      {shown && (
        <Heading
          shown={shown}
          name={label}
          fallback={headingOf(name, subject)}
          dataGraph={dataGraph}
        />
      )}
    </li>
  );
}

// The heading of a column in the language the form is in. Without one it is what the query calls it.
function Heading({
  shown: { node, labels },
  name,
  fallback,
  dataGraph,
}: {
  shown: ShownColumn;
  name: string;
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
    <Localized id="table-column-heading" attrs={{ "aria-label": true }} vars={{ column: name }}>
      <input
        type="text"
        className="st-input"
        lang={activeLanguage}
        placeholder={bestByLanguage(literals, [activeLanguage])?.value ?? fallback}
        value={localValue}
        onChange={onChange}
        onBlur={onBlur}
      />
    </Localized>
  );
}
