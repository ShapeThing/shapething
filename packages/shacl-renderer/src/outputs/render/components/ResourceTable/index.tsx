import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { clsx } from "clsx";
import { Fragment, useId, useMemo } from "react";
import type { CollectionSort } from "@/collection/collectionQuery.ts";
import { filterByContentLanguage } from "@/helpers/filterByContentLanguage.ts";
import { sh } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useViewObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import Link, { insideLinkContext } from "@/outputs/render/components/Link/index.tsx";
import { propertyHref } from "@/structure/href.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import WidgetSlot from "@/outputs/render/modes/view/WidgetSlot.tsx";
import { effectiveLabelPredicates, labelRolePropertyPaths } from "@/resolution/label.ts";
import { parsePropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import { toSparql } from "@/structure/paths/toSparql.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { Widgets } from "@/widgets/types.ts";
import "./style.css";

export type TableColumn = {
  propertyShape: Quad_Subject;
  // `sh:values sh:this` instead of a path to walk: the column shows the row itself (e.g. its
  // label), with no predicate on the row connecting it to itself.
  isSelf: boolean;
  // toSparql() of the column's path, to sort by - "" for a self column (sorts by the row's own
  // label), undefined for one without a usable path.
  pathSparql: string | undefined;
};

export type TableGraphs = {
  shapesGraph: RdfStore;
  dataGraph: RdfStore;
  scoresGraph?: RdfStore;
  widgetRegistry: Widgets;
};

function columnOrder(columnShape: Term, shapesGraph: RdfStore): number {
  const value = shapesGraph.getQuads(columnShape, sh("order"))[0]?.object.value;
  const parsed = value !== undefined ? parseFloat(value) : NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** The columns of a table of `nodeShapes`' resources: their sh:property shapes, by sh:order. */
export function tableColumns(nodeShapes: Term[], shapesGraph: RdfStore): TableColumn[] {
  return nodeShapes
    .flatMap((nodeShape) => shapesGraph.getQuads(nodeShape, sh("property")))
    .map((quad) => quad.object as Quad_Subject)
    .sort((a, b) => columnOrder(a, shapesGraph) - columnOrder(b, shapesGraph))
    .map((propertyShape) => {
      const isSelf = shapesGraph.getQuads(propertyShape, sh("values"), sh("this")).length > 0;
      const path = isSelf ? null : parsePropertyPath(propertyShape, shapesGraph);
      return {
        propertyShape,
        isSelf,
        pathSparql: isSelf ? "" : path ? toSparql(path) : undefined,
      };
    });
}

// Ascending, descending, then unsorted again. `base` is the column's sort without a direction.
const nextSort = (
  base: Omit<CollectionSort, "direction">,
  current: CollectionSort | undefined,
): CollectionSort | undefined => {
  if (!current || current.pathSparql !== base.pathSparql)
    return { ...base, direction: "ascending" };
  return current.direction === "ascending" ? { ...base, direction: "descending" } : undefined;
};

// A column's values sort by their label when they are resources: the column's LabelRole paths,
// else the configured label predicates (rdfs:label by default) - the same fallback the viewers
// use to show them.
function labelPathsSparql(element: PropertyUIElement): string[] {
  const roles = labelRolePropertyPaths(element);
  return (roles.length > 0 ? roles : effectiveLabelPredicates(element.shapesGraph, "term")).map(
    (path) => toSparql(path),
  );
}

/**
 * Resources as a table: a row per resource, a column per property shape, every cell rendered with
 * the shui:viewer that scores highest for its values - the same viewers view mode shows. Shared by
 * table mode (rows from a collection query) and shui:ValueTableViewer (rows are a property's
 * values). With `onSort`, a column with a path can be sorted by clicking its header: ascending,
 * descending, then unsorted again.
 */
export default function ResourceTable({
  columns,
  rows,
  graphs,
  sort,
  onSort,
  className,
}: {
  columns: TableColumn[];
  rows: Term[];
  graphs: TableGraphs;
  sort?: CollectionSort;
  onSort?: (sort: CollectionSort | undefined) => void;
  className?: string;
}) {
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const baseId = useId();

  const headers = useMemo(
    () =>
      columns.map((column) => {
        const element = new PropertyUIElement({
          ...graphs,
          focusNode: column.propertyShape,
          propertyShapes: [column.propertyShape as NamedNode],
        });
        return {
          label: element.label([activeInterfaceLanguage]),
          sort:
            column.pathSparql !== undefined
              ? { pathSparql: column.pathSparql, labelPathsSparql: labelPathsSparql(element) }
              : undefined,
        };
      }),
    [columns, graphs, activeInterfaceLanguage],
  );

  return (
    <table className={clsx("st-resource-table", className)}>
      <thead>
        <tr>
          {columns.map((column, index) => {
            const id = `${baseId}-column-${index}`;
            const sorted =
              sort && column.pathSparql === sort.pathSparql ? sort.direction : undefined;
            return (
              <th key={termKey(column.propertyShape)} id={id} scope="col" aria-sort={sorted}>
                {onSort && headers[index].sort ? (
                  <button
                    type="button"
                    className="st-resource-table__sort"
                    data-sorted={sorted}
                    onClick={() => onSort(nextSort(headers[index].sort!, sort))}
                  >
                    {headers[index].label}
                  </button>
                ) : (
                  headers[index].label
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={termKey(row)}>
            {columns.map((column, index) => (
              <TableCell
                key={termKey(column.propertyShape)}
                column={column}
                row={row}
                graphs={graphs}
                labelledBy={`${baseId}-column-${index}`}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TableCell({
  column,
  row,
  graphs,
  labelledBy,
}: {
  column: TableColumn;
  row: Term;
  graphs: TableGraphs;
  labelledBy: string;
}) {
  const { languageMode } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const element = useMemo(
    () =>
      new PropertyUIElement({
        ...graphs,
        focusNode: row as Quad_Subject,
        propertyShapes: [column.propertyShape as NamedNode],
      }),
    [graphs, row, column.propertyShape],
  );
  const objects = useViewObjects(element);
  const shown = column.isSelf
    ? [row]
    : languageMode === "individual"
      ? objects
      : filterByContentLanguage(objects, activeLanguage);

  // st:href (structure/href.ts): the cell's values link to the href found on the row, the way view
  // mode links them - the viewer renders inside the link, any link of its own as plain text.
  const href = useReactiveRead(
    element.dataGraph,
    `href@${termKey(element.focusNode)}@${element.dataId()}`,
    () => propertyHref(element),
  );

  return (
    <td>
      <div className="st-resource-table__values">
        {shown.map((object) => {
          const slot = (
            <WidgetSlot propertyUIElement={element} object={object} labelledBy={labelledBy} />
          );
          return href ? (
            <Link key={termKey(object)} className="st-href" href={href}>
              <insideLinkContext.Provider value={true}>{slot}</insideLinkContext.Provider>
            </Link>
          ) : (
            <Fragment key={termKey(object)}>{slot}</Fragment>
          );
        })}
      </div>
    </td>
  );
}
