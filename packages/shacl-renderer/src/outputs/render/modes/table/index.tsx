import type { Quad_Subject } from "@rdfjs/types";
import { clsx } from "clsx";
import { Localized } from "@fluent/react";
import { useMemo, useState } from "react";
import type { CollectionSort } from "@/collection/collectionQuery.ts";
import { LoadingFallback } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import ContentLanguageSwitcher from "@/outputs/render/components/ContentLanguageSwitcher/index.tsx";
import InterfaceLanguageSwitcher from "@/outputs/render/components/InterfaceLanguageSwitcher/index.tsx";
import ResourceTable, { tableColumns } from "@/outputs/render/components/ResourceTable/index.tsx";
import { useCollection } from "@/outputs/render/hooks/useCollection.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import type { ModeProps } from "@/outputs/render/render.tsx";
import { resolvedWidgets } from "@/preprocess/widgets.ts";
import "./style.css";

const DEFAULT_PAGE_SIZE = 25;

/**
 * Table mode: every target of nodeShapes - narrowed by Environment.filterGraph, e.g. facet mode's
 * output - as a row, every sh:property of those shapes as a column (see ResourceTable). Sorting
 * and paging run as SPARQL on the source, the local dataGraph or Environment.dataEndpoint, so a
 * table never holds more than the page it shows.
 */
export default function TableModeWrapper({ className }: ModeProps) {
  const {
    nodeShapes,
    shapesGraph,
    scoresGraph,
    widgets,
    filterGraph,
    filterShape,
    pageSize = DEFAULT_PAGE_SIZE,
  } = useEnvironment();

  // Sorting or another filter starts over at the first page. Kept with what it belongs to rather
  // than reset in an effect, so a stale offset never reaches a query.
  const [paging, setPaging] = useState<{
    offset: number;
    sort?: CollectionSort;
    filter: [typeof filterGraph, typeof filterShape];
  }>({ offset: 0, filter: [filterGraph, filterShape] });
  const filter: [typeof filterGraph, typeof filterShape] = [filterGraph, filterShape];
  const offset =
    paging.filter[0] === filterGraph && paging.filter[1] === filterShape ? paging.offset : 0;
  const sort = paging.sort;

  const rootShapes = nodeShapes as Quad_Subject[];
  const columns = useMemo(() => tableColumns(rootShapes, shapesGraph), [rootShapes, shapesGraph]);
  const { rows, total, dataGraph, isLoading } = useCollection(rootShapes, {
    limit: pageSize,
    offset,
    sort,
  });
  const graphs = useMemo(
    () => ({ shapesGraph, dataGraph, scoresGraph, widgetRegistry: resolvedWidgets(widgets) }),
    [shapesGraph, dataGraph, scoresGraph, widgets],
  );

  const goTo = (nextOffset: number) => setPaging({ offset: nextOffset, sort, filter });

  return (
    <div className={clsx("st-table-mode", className)}>
      <header className="st-header">
        <InterfaceLanguageSwitcher />
        <ContentLanguageSwitcher />
      </header>
      {isLoading ? (
        <LoadingFallback />
      ) : rows.length === 0 ? (
        <Localized id="table-empty">
          <p className="st-table-mode__empty">Nothing to show</p>
        </Localized>
      ) : (
        <div className="st-table-mode__scroller">
          <ResourceTable
            columns={columns}
            rows={rows}
            graphs={graphs}
            sort={sort}
            onSort={(nextSort) => setPaging({ offset: 0, sort: nextSort, filter })}
          />
        </div>
      )}
      {total !== undefined && total > pageSize && (
        <nav className="st-table-mode__pager">
          <Localized id="table-previous-page">
            <button
              type="button"
              className="st-button"
              disabled={offset === 0}
              onClick={() => goTo(Math.max(0, offset - pageSize))}
            >
              Previous
            </button>
          </Localized>
          <Localized
            id="table-page-range"
            vars={{ start: offset + 1, end: Math.min(offset + pageSize, total), total }}
          >
            <span className="st-table-mode__range">
              {`${offset + 1}–${Math.min(offset + pageSize, total)} of ${total}`}
            </span>
          </Localized>
          <Localized id="table-next-page">
            <button
              type="button"
              className="st-button"
              disabled={offset + pageSize >= total}
              onClick={() => goTo(offset + pageSize)}
            >
              Next
            </button>
          </Localized>
        </nav>
      )}
    </div>
  );
}
