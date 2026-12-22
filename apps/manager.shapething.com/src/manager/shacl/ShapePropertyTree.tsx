import {
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Localized } from "@fluent/react";
import type { Quad_Subject } from "@rdfjs/types";
import { use, useState, type CSSProperties } from "react";
import { NavLink } from "react-router";
import { sh } from "@shapething/shacl-renderer";
import { markOf, placementOf } from "../app/navigation/navigation.ts";
import { PrefixChip } from "../app/PrefixChip.tsx";
import type { Origin } from "../app/paths.ts";
import { PropertyFilterChips, usePropertyFilter } from "../app/Sidebar.tsx";
import { useFilters } from "../app/sidebarFilters.tsx";
import { matchesStatus } from "../data-model/deprecated.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { ProblemShield } from "../app/ProblemShield.tsx";
import { SelectFirst } from "../app/ListDetail.tsx";
import { ExpandBelowHint } from "../app/ExpandBelowHint.tsx";
import { isExpandBelowClick } from "../app/expandBelow.ts";
import { ExpansionContext } from "../app/Tree.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { termTitle, useTermLabel } from "../app/termLabel.ts";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { deactivatedClass, isOwn } from "../data-model/editGraphs.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { useCached } from "../data-model/storeCache.ts";
import { listItems, listTabs } from "./listTabs.ts";
import {
  getProjection,
  inheritedShapes,
  moveIntoGroup,
  moveItem,
  readTree,
  removeChildrenOf,
  type PropertyTree,
  type TreeItem,
} from "./propertyTree.ts";
import { GROUP, useItemLabel } from "./subjectPages.tsx";
import type { Subject } from "./useSubject.ts";
import "./shapePropertyTree.css";

// Pixels of sideways drag per level: the indentation in shapePropertyTree.css.
const INDENTATION_WIDTH = 20;
// The droppable ids of the unused groups, apart from the rows' own sortable ids.
const UNUSED_GROUP = "unused-group:";

const measuring = { droppable: { strategy: MeasuringStrategy.Always } };

// An unused group only takes a drop the pointer is over: otherwise closestCenter would pull every
// drag near the end of the tree into the nearest unused group.
const collisionDetection: CollisionDetection = (args) => {
  const isUnused = (id: string | number) => String(id).startsWith(UNUSED_GROUP);
  const overUnused = pointerWithin({
    ...args,
    droppableContainers: args.droppableContainers.filter((container) => isUnused(container.id)),
  });
  if (overUnused.length) return overUnused;
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((container) => !isUnused(container.id)),
  });
};

/**
 * A shape's properties on its Properties tab: nested by sh:group, in sh:order, as its form shows
 * them. On a shape of the data model's own, a row of its own moves by its handle: up and down to
 * reorder it (its new siblings renumbered 1..n), sideways in or out of a group, or onto an unused
 * group to start using that. `query`: lowercased text a property's label or IRI must contain, its
 * groups kept around it; nothing moves while it filters.
 */
// Each property row as the filter chips see it: its sh:path (what its prefix and status are of),
// declared where the property shape is. Groups are not filtered: they show around a match.
function filterNodes(dataModel: DataModel, items: TreeItem[]): Map<string, TreeNode> {
  return new Map(
    items
      .filter((item) => item.kind === "property")
      .map((item) => {
        const [path] = dataModel.store.getQuads(item.term, sh("path"));
        const term = path?.object.termType === "NamedNode" ? path.object : (item.term as Resource);
        const placement = placementOf(dataModel, item.term as Resource);
        return [
          item.id,
          { term, children: [], origin: placement.origin ?? "imported", source: placement.source },
        ];
      }),
  );
}

// A shape's property shapes, with those of the shapes it inherits from (inheritedShapes), mixed: a
// form orders them all by sh:order together. `inheritedFrom`: the shape each inherited one is of.
export function useShapeProperties(subject: Subject, origin: Origin) {
  const dataModel = useDataModel();
  const own = useCached(listItems(dataModel, listTabs.properties, subject, origin));
  const ownKeys = new Set(own.map(termKey));
  const inheritedFrom = new Map<string, Resource>();
  const inherited: Resource[] = [];
  for (const shape of inheritedShapes(dataModel, subject.term)) {
    for (const property of shapeProperties(dataModel)(shape)) {
      const key = termKey(property);
      if (ownKeys.has(key) || inheritedFrom.has(key)) continue;
      inheritedFrom.set(key, shape);
      inherited.push(property);
    }
  }
  const properties = [...own, ...inherited];
  return { properties, inheritedFrom };
}

// The chips for a shape's property list (PropertyFilterChips), over its property rows.
export function ShapePropertyChips({ subject, origin }: { subject: Subject; origin: Origin }) {
  const dataModel = useDataModel();
  const { properties } = useShapeProperties(subject, origin);
  const { items } = readTree(properties, dataModel.store);
  return <PropertyFilterChips trees={[...filterNodes(dataModel, items).values()]} />;
}

export function ShapePropertyTree({
  subject,
  origin,
  query,
}: {
  subject: Subject;
  origin: Origin;
  query: string;
}) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const itemLabel = useItemLabel(listTabs.properties);
  const termLabel = useTermLabel();
  const { properties, inheritedFrom } = useShapeProperties(subject, origin);
  // A drop shows at once: the tree the dropped-on data model gives, until the page has that data
  // model. Committing makes a new store, and the page keeps the old one until everything on it has
  // caught up with the new one, which would put the row back where it was for a moment.
  const [dropped, setDropped] = useState<{ before: DataModel; tree: PropertyTree }>();
  if (dropped && dropped.before.store !== dataModel.store) setDropped(undefined);
  const tree =
    dropped && dropped.before.store === dataModel.store
      ? dropped.tree
      : readTree(properties, dataModel.store);
  const drop = (next: DataModel) => {
    if (next === dataModel) return;
    setDropped({ before: dataModel, tree: readTree(properties, next.store) });
    commit(next);
  };
  const label = (item: { term: Quad_Subject; kind: TreeItem["kind"] }) =>
    item.kind === "group" ? termLabel(item.term as Resource) : itemLabel(item.term as Resource);

  // The groups closed by hand or by Collapse all; open to start with, as the sidebar's trees are.
  const expansion = use(ExpansionContext);
  const groupIds = () => tree.items.filter((item) => item.kind === "group").map((item) => item.id);
  const [collapsed, setCollapsed] = useState(() =>
    expansion.open ? new Set<string>() : new Set(groupIds()),
  );
  const [generation, setGeneration] = useState(expansion.generation);
  if (expansion.generation !== generation) {
    setGeneration(expansion.generation);
    setCollapsed(expansion.open ? new Set() : new Set(groupIds()));
  }
  // The open property shows: each time another opens, the groups above it open.
  const open = useTermParam(listTabs.properties.param);
  const openId = open && termKey(open);
  const [revealed, setRevealed] = useState<string>();
  if (openId !== revealed) {
    setRevealed(openId);
    const byId = new Map(tree.items.map((item) => [item.id, item]));
    const above: string[] = [];
    for (
      let at = byId.get(byId.get(openId ?? "")?.parentId ?? "");
      at;
      at = byId.get(at.parentId ?? "")
    ) {
      above.push(at.id);
    }
    if (above.some((id) => collapsed.has(id))) {
      setCollapsed(new Set([...collapsed].filter((id) => !above.includes(id))));
    }
  }
  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // A group and every group in it.
  const expandBelow = (id: string) => {
    const byId = new Map(tree.items.map((item) => [item.id, item]));
    const isIn = (at: string | null | undefined): boolean =>
      !!at && (at === id || isIn(byId.get(at)?.parentId));
    setCollapsed((current) => new Set([...current].filter((other) => !isIn(other))));
  };

  // The chips above the list: From, Import, Prefix and Status, as on a class's (PropertyFilterChips).
  const { toggles } = useFilters();
  const nodes = filterNodes(dataModel, tree.items);
  const place = usePropertyFilter([...nodes.values()]);
  const allStatuses = toggles.current && toggles.deprecated;
  const filters = !!query || place.filtering || !allStatuses;

  const [activeId, setActiveId] = useState<string>();
  const [overId, setOverId] = useState<string>();
  const [offsetLeft, setOffsetLeft] = useState(0);
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (tree.items.length === 0) return null;
  // The matching properties, with the groups they are in.
  const filter = (items: TreeItem[]) => {
    if (!filters) return items;
    const byId = new Map(items.map((item) => [item.id, item]));
    const keep = new Set<string>();
    for (const item of items) {
      const node = nodes.get(item.id);
      if (!node) continue;
      const matches =
        place.matches(node) &&
        (allStatuses || matchesStatus(dataModel, toggles, node.term)) &&
        (!query ||
          label(item).toLowerCase().includes(query) ||
          item.term.value.toLowerCase().includes(query));
      if (!matches) continue;
      for (let at: TreeItem | undefined = item; at; at = byId.get(at.parentId ?? "")) {
        keep.add(at.id);
      }
    }
    return items.filter((item) => keep.has(item.id));
  };
  const shown = filter(tree.items);
  // Filtering is when a filter hides something. Hiding deprecated terms, on by default, isn't counted
  // as one, as in the sidebar (useFilteredNavigation): the tree still moves (moveItem gets the hidden
  // rows too), and its groups still open and close.
  const filtering =
    !!query || !toggles.current || [...nodes.values()].some((node) => !place.matches(node));
  const movable = origin === "managed" && !filtering;
  // What isn't the data model's own stays where its sh:order puts it. An inherited property shape
  // of its own moves too: its order and group are its shape's as well, so it moves there with it.
  const fixed = (term: Quad_Subject) => !isOwn(dataModel, term as Resource);
  // A filter shows every match, collapsed or not; a dragged group takes its rows along.
  const hidden = [...(filtering ? [] : collapsed), ...(activeId ? [activeId] : [])];
  const rows = hidden.length ? removeChildrenOf(shown, ...hidden) : shown;
  const projection =
    activeId && overId && !overId.startsWith(UNUSED_GROUP)
      ? getProjection(rows, activeId, overId, offsetLeft, INDENTATION_WIDTH)
      : undefined;

  const resetDrag = () => {
    setActiveId(undefined);
    setOverId(undefined);
    setOffsetLeft(0);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    resetDrag();
    const activeItem = tree.items.find((item) => item.id === active.id);
    if (!over || !activeItem) return;
    const unusedGroup = over.data.current?.group as Quad_Subject | undefined;
    if (unusedGroup) {
      drop(moveIntoGroup(dataModel, activeItem.term, unusedGroup));
      return;
    }
    if (!projection) return;
    // Let go where it was picked up: nothing to write.
    if (over.id === active.id && projection.parentId === activeItem.parentId) return;
    drop(moveItem(dataModel, tree.items, activeItem.id, String(over.id), projection, fixed));
  };

  const first = tree.items.find((item) => item.kind === "property");

  return (
    <>
      <SelectFirst to={first && termToSegment(first.term as Resource, dataModel)} />
      {shown.length === 0 && (
        <p>
          {query ? (
            <Localized id={listTabs.properties.noMatch} vars={{ query }} />
          ) : (
            <Localized id="sidebar-no-match" />
          )}
        </p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={measuring}
        onDragStart={({ active }) => {
          setActiveId(String(active.id));
          setOverId(String(active.id));
        }}
        onDragMove={({ delta }) => setOffsetLeft(delta.x)}
        onDragOver={({ over }) => setOverId(over ? String(over.id) : undefined)}
        onDragEnd={onDragEnd}
        onDragCancel={resetDrag}
      >
        <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
          <ul className="st-property-tree">
            {rows.map((item) => (
              <Row
                key={item.id}
                item={item}
                label={label(item)}
                depth={item.id === activeId && projection ? projection.depth : item.depth}
                movable={movable && !fixed(item.term)}
                from={inheritedFrom.get(item.id)}
                expanded={item.kind === "group" ? filtering || !collapsed.has(item.id) : undefined}
                onToggle={() => toggle(item.id)}
                onExpandBelow={() => expandBelow(item.id)}
              />
            ))}
          </ul>
        </SortableContext>
        {movable && tree.unusedGroups.length > 0 && (
          <section className="st-property-tree__unused">
            <p className="st-property-tree__unused-description">
              <Localized id="property-tree-unused-groups" />
            </p>
            {tree.unusedGroups.map((group) => (
              <UnusedGroup
                key={termKey(group)}
                group={group}
                label={termLabel(group as Resource)}
              />
            ))}
          </section>
        )}
      </DndContext>
    </>
  );
}

function Row({
  item,
  label,
  depth,
  movable,
  expanded,
  onToggle,
  onExpandBelow,
  from,
}: {
  item: TreeItem;
  label: string;
  depth: number;
  movable: boolean;
  // The shape it is inherited from, for one that isn't the shape's own.
  from?: Resource;
  // A group's: whether its rows show. Undefined for a property.
  expanded?: boolean;
  onToggle: () => void;
  onExpandBelow: () => void;
}) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !movable,
  });
  const term = item.term as Resource;
  const style = {
    "--st-property-tree-depth": depth,
    transform: CSS.Transform.toString(transform),
    transition,
  } as CSSProperties;

  // The prefix of the property it is about, as a class's property rows show it (ClassProperties).
  const [path] =
    item.kind === "property" ? dataModel.store.getQuads(term, sh("path")).map((q) => q.object) : [];
  const pathMark =
    path?.termType === "NamedNode"
      ? markOf(path, placementOf(dataModel, path), dataModel)
      : undefined;
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`st-property-tree__row st-property-tree__row--${item.kind}${from ? " st-property-tree__row--inherited" : ""}`}
      data-dragging={isDragging || undefined}
    >
      {movable && (
        <Localized
          id="property-tree-move"
          attrs={{ "aria-label": true, title: true }}
          vars={{ label }}
        >
          <button type="button" className="st-property-tree__handle" {...listeners} {...attributes}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01" />
            </svg>
          </button>
        </Localized>
      )}
      {expanded !== undefined && (
        <ExpandBelowHint>
          <button
            type="button"
            className="st-property-tree__toggle"
            aria-expanded={expanded}
            aria-label={label}
            onClick={(event) => (isExpandBelowClick(event) ? onExpandBelow() : onToggle())}
          />
        </ExpandBelowHint>
      )}
      <NavLink
        to={
          item.kind === "group"
            ? `./${GROUP}/${termToSegment(term, dataModel)}`
            : `./${termToSegment(term, dataModel)}`
        }
        title={termTitle(term, dataModel)}
        className={deactivatedClass(dataModel, term)}
      >
        {item.kind === "group" && (
          <span className="st-tree__icon st-tree__icon--group" aria-hidden="true" />
        )}
        <span className="st-tree__label">{label}</span>
        {from && <span className="st-property-tree__from">{termLabel(from)}</span>}
        <ProblemShield term={term} />
        {pathMark && <PrefixChip mark={pathMark} own={isOwn(dataModel, path as Resource)} />}
      </NavLink>
    </li>
  );
}

// A shape's property shapes, wherever they are declared.
const shapeProperties =
  ({ store }: DataModel) =>
  (shape: Resource): Resource[] =>
    store
      .getQuads(shape, sh("property"))
      .map(({ object }) => object)
      .filter(
        (object): object is Resource =>
          object.termType === "NamedNode" || object.termType === "BlankNode",
      );

function UnusedGroup({ group, label }: { group: Quad_Subject; label: string }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${UNUSED_GROUP}${termKey(group as Resource)}`,
    data: { group },
  });
  return (
    <div
      ref={setNodeRef}
      className="st-property-tree__unused-group"
      data-over={isOver || undefined}
    >
      <span className="st-tree__icon st-tree__icon--group" aria-hidden="true" />
      {label}
    </div>
  );
}
