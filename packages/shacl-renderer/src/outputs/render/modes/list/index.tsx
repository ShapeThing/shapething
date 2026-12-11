import type { Literal, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { clsx } from "clsx";
import { Localized } from "@fluent/react";
import { useContext, useId, useMemo, useRef, useState } from "react";
import { collectionResourcesQuery } from "@/collection/collectionQuery.ts";
import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { sh, st } from "@/helpers/namespaces.ts";
import ContentLanguageSwitcher from "@/outputs/render/components/ContentLanguageSwitcher/index.tsx";
import InterfaceLanguageSwitcher from "@/outputs/render/components/InterfaceLanguageSwitcher/index.tsx";
import { listContext } from "@/outputs/render/contexts/listContext.tsx";
import { LoadingFallback } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import {
  useCollectionSource,
  useResourcesWithData,
} from "@/outputs/render/hooks/useCollection.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useCssImports } from "@/outputs/render/hooks/useCssImports.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import NodeUIElementChildren from "@/outputs/render/modes/view/NodeUIElementChildren.tsx";
import type { ModeProps } from "@/outputs/render/render.tsx";
import { resolvedWidgets } from "@/preprocess/widgets.ts";
import type { LanguageRange } from "@/types/BCP47.ts";
import { NodeUIElement } from "@/structure/NodeUIElement.ts";
import {
  isUnsetPathNode,
  parsePathNode,
  parsePropertyPath,
  type PropertyPath,
} from "@/structure/paths/parsePropertyPath.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import "@/outputs/render/modes/view/style.css";
import "./style.css";

type Item = { resource: Term; key: string; sortValues: (string | undefined)[] };

const shapeOrder = (shape: Term, shapesGraph: RdfStore) => {
  const parsed = parseFloat(shapesGraph.getQuads(shape, sh("order"))[0]?.object.value ?? "");
  return Number.isNaN(parsed) ? 0 : parsed;
};

/**
 * What the items are sorted by, in turn: st:orderBy on a node shape first (st:orderDirection
 * st:Descending reverses it), then the paths of the shapes' properties by their sh:order - an item
 * is sorted by what it shows, the way it shows it.
 */
function sortPaths(nodeShapes: Term[], shapesGraph: RdfStore) {
  const ordered = nodeShapes.flatMap((nodeShape) => {
    const node = shapesGraph.getQuads(nodeShape, st("orderBy"))[0]?.object;
    if (!node || node.termType === "Literal" || isUnsetPathNode(node, shapesGraph)) return [];
    return [{ nodeShape, path: parsePathNode(node, shapesGraph) as PropertyPath }];
  })[0];
  const shown = nodeShapes
    .flatMap((nodeShape) => shapesGraph.getQuads(nodeShape, sh("property")))
    .map((quad) => quad.object)
    .sort((a, b) => shapeOrder(a, shapesGraph) - shapeOrder(b, shapesGraph))
    .flatMap((property) => parsePropertyPath(property as Quad_Subject, shapesGraph) ?? []);
  return {
    paths: [...(ordered ? [ordered.path] : []), ...shown],
    descending:
      ordered !== undefined &&
      shapesGraph.getQuads(ordered.nodeShape, st("orderDirection"), st("Descending")).length > 0,
  };
}

/**
 * List mode: every target of nodeShapes - narrowed by Environment.filterGraph - as an item, shown
 * the way view mode shows it with those same shapes: a shape made for the list (a teaser) decides
 * what an item shows, e.g. a photo and a name without labels (sh:name ""). Sorted by st:orderBy on
 * the node shape, then by what the items show, as a reader sorts: numbers as numbers, text in the
 * content language's order.
 *
 * An item opens into what ShaclRendererProps.renderOpenListItem gives for it, below it, e.g. the
 * resource in a shape of its own; with ShaclRendererProps.listSelection the items are picked
 * instead. See contexts/listContext.tsx.
 */
export default function ListModeWrapper({ className }: ModeProps) {
  const { nodeShapes, shapesGraph } = useEnvironment();
  const { activeLanguage } = useContentLanguage();

  const rootShapes = nodeShapes as Quad_Subject[];
  const order = useMemo(() => sortPaths(rootShapes, shapesGraph), [rootShapes, shapesGraph]);
  const collectionSource = useCollectionSource(rootShapes);
  const { rows, dataGraph, isLoading } = useResourcesWithData(
    collectionSource,
    collectionResourcesQuery(collectionSource.patterns),
  );

  const items = useMemo(() => {
    const collator = new Intl.Collator(activeLanguage || undefined, {
      sensitivity: "base",
      numeric: true,
    });
    const sortValue = (resource: Term, path: PropertyPath) => {
      const literals = walkPropertyPath(path, resource, dataGraph).filter(
        (value): value is Literal => value.termType === "Literal",
      );
      return (bestByLanguage(literals, [activeLanguage as LanguageRange]) ?? literals[0])?.value;
    };
    const described: Item[] = rows.map((resource) => ({
      resource,
      key: resource.value,
      sortValues: order.paths.map((path) => sortValue(resource, path)),
    }));
    return described.sort((a, b) => {
      for (const [index, valueA] of a.sortValues.entries()) {
        const valueB = b.sortValues[index];
        if (valueA === valueB) continue;
        // Without a value last, either way.
        if (valueA === undefined) return 1;
        if (valueB === undefined) return -1;
        const compared = collator.compare(valueA, valueB);
        if (compared !== 0) return index === 0 && order.descending ? -compared : compared;
      }
      return collator.compare(a.key, b.key);
    });
  }, [rows, order, dataGraph, activeLanguage]);

  return (
    <div className={clsx("st-list-mode", className)}>
      <header className="st-header">
        <InterfaceLanguageSwitcher />
        <ContentLanguageSwitcher />
      </header>
      {isLoading ? (
        <LoadingFallback />
      ) : items.length === 0 ? (
        <Localized id="list-empty">
          <p className="st-list-mode__empty">Nothing to show</p>
        </Localized>
      ) : (
        <ResourceList items={items} rootShapes={rootShapes} dataGraph={dataGraph} />
      )}
    </div>
  );
}

function ResourceList({
  items,
  rootShapes,
  dataGraph,
}: {
  items: Item[];
  rootShapes: Quad_Subject[];
  dataGraph: RdfStore;
}) {
  const {
    openListItem,
    onOpenListItemChange,
    renderOpenListItem,
    renderListItemActions,
    listSelection,
    onListSelectionChange,
  } = useContext(listContext);
  const baseId = useId();
  const [ownOpenItem, setOwnOpenItem] = useState<string>();
  const openItem = onOpenListItemChange ? openListItem : ownOpenItem;
  const setOpenItem = onOpenListItemChange ?? setOwnOpenItem;
  // Where a shift-click picks from: the item picked or unpicked last.
  const lastPick = useRef<string>(undefined);

  const pick = (item: Item, picked: boolean, range: boolean) => {
    if (!listSelection) return;
    const next = new Set(listSelection);
    const from = items.findIndex(({ key }) => key === lastPick.current);
    const to = items.indexOf(item);
    const picking =
      range && from !== -1 ? items.slice(Math.min(from, to), Math.max(from, to) + 1) : [item];
    for (const { key } of picking) {
      if (picked) next.add(key);
      else next.delete(key);
    }
    lastPick.current = item.key;
    onListSelectionChange?.(next);
  };

  return (
    <ul className="st-list">
      {items.map((item, index) => {
        // The item's own content names its checkbox or its button: what the shape shows of it.
        const contentId = `${baseId}-${index}`;
        const content = (
          <div className="st-list__teaser" id={contentId}>
            <ItemView resource={item.resource} rootShapes={rootShapes} dataGraph={dataGraph} />
          </div>
        );

        if (listSelection) {
          return (
            <li key={item.key} className="st-list__item" data-resource={item.key}>
              <div className="st-list__row st-list__row--pick">
                <input
                  type="checkbox"
                  className="st-list__check"
                  aria-labelledby={contentId}
                  checked={listSelection.has(item.key)}
                  // Picked on click, for the shift key: a shift-click picks everything between.
                  onChange={() => {}}
                  onClick={(event) => pick(item, event.currentTarget.checked, event.shiftKey)}
                />
                {content}
              </div>
            </li>
          );
        }

        const isOpen = item.key === openItem;
        return (
          <li
            key={item.key}
            className={clsx("st-list__item", isOpen && "st-list__item--open")}
            data-resource={item.key}
          >
            <div className="st-list__row">
              {renderOpenListItem && (
                // Over the whole row (see style.css), under the links the shape shows in it.
                <button
                  type="button"
                  className="st-list__open"
                  aria-expanded={isOpen}
                  aria-labelledby={contentId}
                  onClick={() => setOpenItem(isOpen ? undefined : item.key)}
                />
              )}
              {content}
              {isOpen && renderListItemActions && (
                <div className="st-list__actions">{renderListItemActions(item.resource)}</div>
              )}
            </div>
            {isOpen && renderOpenListItem && (
              <div className="st-list__content">{renderOpenListItem(item.resource)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** An item, as view mode shows it with the list's own shapes. */
function ItemView({
  resource,
  rootShapes,
  dataGraph,
}: {
  resource: Term;
  rootShapes: Quad_Subject[];
  dataGraph: RdfStore;
}) {
  const { shapesGraph, scoresGraph, widgets } = useEnvironment();
  const nodeUiElement = useMemo(
    () =>
      new NodeUIElement({
        shapesGraph,
        dataGraph,
        scoresGraph,
        widgetRegistry: resolvedWidgets(widgets),
        focusNode: resource as Quad_Subject,
        nodeShapes: rootShapes,
      }),
    [shapesGraph, dataGraph, scoresGraph, widgets, resource, rootShapes],
  );
  const cssImports = useMemo(() => nodeUiElement.cssImports(), [nodeUiElement]);
  useCssImports(cssImports);
  return (
    <div className="st-view-mode st-list__view">
      <NodeUIElementChildren nodeUiElement={nodeUiElement} />
    </div>
  );
}
