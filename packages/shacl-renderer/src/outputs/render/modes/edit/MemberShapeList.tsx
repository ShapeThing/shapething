import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { useCallback, useEffect, useId, useMemo, useRef } from "react";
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
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Localized } from "@fluent/react";
import { getRdfListCells, rebuildRdfList } from "@/helpers/rdfList.ts";
import { Plus } from "@/helpers/icons.tsx";
import { rdf, sh, shui } from "@/helpers/namespaces.ts";
import { transact } from "@/helpers/reactiveRdfStore.ts";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useDefaultObject } from "@/outputs/render/hooks/useDefaultObject.tsx";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import { useRegisterContentLanguageSwitcherWidget } from "@/outputs/render/hooks/useRegisterContentLanguageSwitcherWidget.tsx";
import { useWidget } from "@/outputs/render/hooks/useWidget.tsx";
import { memberShapeTableContext } from "@/outputs/render/contexts/memberShapeTableContext.tsx";
import MemberShapeListHeader from "@/outputs/render/modes/edit/MemberShapeListHeader.tsx";
import MemberShapeListItem from "@/outputs/render/modes/edit/MemberShapeListItem.tsx";
import { seedDefaultValues } from "@/structure/defaultValues.ts";
import { seedTargetClassTypes } from "@/structure/targetClassTypes.ts";
import { nestedNodeElement } from "@/outputs/render/hooks/useNestedNode.ts";
import { horizontalTableColumns } from "@/structure/horizontalTableColumns.ts";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import "./style.css";

/**
 * Renders a sh:memberShape property's rdf:List as a reorderable list - the framework layer
 * between PropertyUIComponent and the widgets: it owns the list mechanics (order, add, remove)
 * but has no opinion on how any one item renders. Each item goes through WidgetSlot exactly like
 * an ordinary property value does, so any widget - a plain literal editor, DetailsEditor for an
 * object-shaped member (via sh:node plus an explicit shui:editor preference, same as anywhere
 * else in this codebase), or a future one - works automatically, with no branching here at all.
 */
export default function MemberShapeList({
  propertyUIElement,
  memberShapeNodes,
  labelledBy,
  autoFocusFirst,
}: {
  propertyUIElement: PropertyUIElement;
  memberShapeNodes: Term[];
  labelledBy: string;
  // True when this property is the first field of a nested form (DetailsEditor) that was itself
  // just added - see NodeUIElementChildren. A genuinely new nested node has no list items yet
  // (see `head`/`currentHead` below), so this focuses the empty placeholder item instead.
  autoFocusFirst?: boolean;
}) {
  const { activeLanguage } = useContentLanguage();
  // getObjects() for a memberShape property returns at most one term: the list's head. `head` is
  // undefined until the first item is ever added - there's nothing to write until then, so this
  // list starts out empty rather than eagerly materializing an rdf:nil triple.
  const [head] = useDataGraphObjects(propertyUIElement);
  const currentHead = head ?? rdf("nil");

  const cells = useReactiveRead(
    propertyUIElement.dataGraph,
    `member-shape-list@${currentHead.value}`,
    () => getRdfListCells(currentHead, propertyUIElement.dataGraph),
  );

  // One element for the whole list, not one per item - every item is governed by the same
  // memberShape(s), so its widget/default-object resolution only ever needs computing once.
  // focusNode is a placeholder never actually read: getObjects()/addObject()/etc. all no-op
  // without a sh:path, which a memberShape node never has - only .get() (via WidgetSlot) and
  // .getDefaultObject() (via addItem below) are used here, and neither needs a real path.
  const memberElement = useMemo(
    () =>
      new PropertyUIElement({
        shapesGraph: propertyUIElement.shapesGraph,
        dataGraph: propertyUIElement.dataGraph,
        scoresGraph: propertyUIElement.scoresGraph,
        widgetRegistry: propertyUIElement.widgetRegistry,
        focusNode: propertyUIElement.focusNode,
        propertyShapes: memberShapeNodes as NamedNode[],
        // The list itself is a hop (see PropertyUIElement.dataId()/.nestedAncestorPath()) - an
        // item's own nested form (DetailsEditor, when an item is object-shaped) must count the
        // list's own path as an ancestor, or e.g. two lists' items that each have their own
        // "name" property would collide on the exact same dataId.
        ancestorPath: propertyUIElement.nestedAncestorPath(),
      }),
    [propertyUIElement, memberShapeNodes],
  );

  // Resolved on memberElement's shape alone (no valueNode), same reasoning as
  // PropertyUIComponent's own registration - every item shares this one resolution regardless of
  // how many currently exist or are mid-async-default-resolution.
  const memberWidget = useWidget(shui("editor"), memberElement);
  useRegisterContentLanguageSwitcherWidget(Boolean(memberWidget?.meta?.needsLanguageSwitcher));

  // See horizontalTableColumns - when every item's own shape collapses into exactly one
  // st:HorizontalPropertyGroup, this list renders as a compact table: one header row (see
  // MemberShapeListHeader) and every item below it label-less (see the
  // memberShapeTableContext.Provider below).
  const tableColumns = useMemo(() => horizontalTableColumns(memberElement), [memberElement]);

  const tableIdBase = useId();
  const columnLabelId = useCallback(
    (index: number) => `${tableIdBase}-col-${index}`,
    [tableIdBase],
  );
  const tableContextValue = useMemo(
    () => ({ hideLabels: true, labelledByForColumn: columnLabelId }),
    [columnLabelId],
  );

  const minListLength = propertyUIElement.get(sh("minListLength")) ?? 0;
  const maxListLength = propertyUIElement.get(sh("maxListLength")) ?? Infinity;
  const canRemove = cells.length > minListLength;
  const canAdd = cells.length < maxListLength;

  // Set only by the "Add item" button's own click (addItem below) - reset after every render once
  // it's been read into targetFocusIndex, so it can't leak into an unrelated later render (mirrors
  // PropertyUIComponentValues' own justClickedAddRef).
  const justClickedAddRef = useRef(false);
  useEffect(() => {
    justClickedAddRef.current = false;
  });
  // An empty list shows one empty item to fill in straight away, like an ordinary property's empty
  // widget (see PropertyUIComponentValues' showEmptyWidget) - instead of only an "Add item" button.
  // It is a placeholder only: nothing is written until it gets a value (see commitPlaceholder).
  // Passing the items as existing objects makes the hook mint a fresh default once this one has
  // become an item, so emptying the list again never brings back the term just removed.
  const cellValues = useMemo(() => cells.map((entry) => entry.value), [cells]);
  const defaultObject = useDefaultObject(memberElement, true, cellValues);
  const placeholder = cells.length === 0 ? defaultObject : undefined;

  // A widget that edits its value in place (DetailsEditor writing the placeholder node's own
  // triples) never calls setTerm for a member - see DetailsEditor's own comment - so the
  // placeholder becomes the list's first item the moment it gains a triple of its own.
  const placeholderHasTriples = useReactiveRead(
    propertyUIElement.dataGraph,
    `member-shape-list-placeholder@${placeholder?.value ?? ""}`,
    () =>
      placeholder !== undefined &&
      placeholder.termType !== "Literal" &&
      propertyUIElement.dataGraph.getQuads(placeholder as Quad_Subject).length > 0,
  );

  // eslint-disable-next-line react/refs -- one-shot flag, deliberately non-reactive (reset after every render)
  const targetFocusIndex = justClickedAddRef.current ? cells.length - 1 : autoFocusFirst ? 0 : -1;

  // Every mutation rebuilds the list skeleton from scratch and swaps the property's value to the
  // fresh head - see rebuildRdfList - which is also what keeps this reactive for free: the
  // property's own tracked read (focusNode -> path -> head) changes on every commit, so
  // useDataGraphObjects above re-renders this component with the new `head` on its own.
  const commit = (values: Term[]) => {
    transact(propertyUIElement.dataGraph, () => {
      const newHead = rebuildRdfList(currentHead, values, propertyUIElement.dataGraph);
      if (head === undefined) propertyUIElement.addObject(newHead);
      else propertyUIElement.replaceObject(head, newHead);
    });
  };

  // A new item starts out with the class its shape targets and its sh:defaultValue values, as a new
  // resource does (see structure/targetClassTypes.ts and defaultValues.ts), in the same undo step as
  // adding it.
  const commitNew = (values: Term[], item: Term) => {
    transact(propertyUIElement.dataGraph, () => {
      const nodeShapes = memberElement.get(sh("node")) as Quad_Subject[];
      if (item.termType !== "Literal" && nodeShapes.length > 0) {
        const node = nestedNodeElement(memberElement, item, { nodeShapes, nested: true });
        seedTargetClassTypes(node);
        seedDefaultValues(node);
      }
      commit(values);
    });
  };

  useEffect(() => {
    if (placeholder !== undefined && placeholderHasTriples) commitNew([placeholder], placeholder);
    // commitNew is a fresh closure every render; placeholder and its triples are what decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeholder, placeholderHasTriples]);

  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    // Arrow keys step one whole item at a time, however tall it is (e.g. an open DetailsEditor),
    // rather than the default fixed 25px.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = cells.findIndex((entry) => entry.cell.value === active.id);
    const newIndex = cells.findIndex((entry) => entry.cell.value === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    commit(arrayMove(cells, oldIndex, newIndex).map((entry) => entry.value));
  };

  const addItem = async () => {
    const newObject = await memberElement.getDefaultObject(activeLanguage);
    if (newObject === undefined) return;
    justClickedAddRef.current = true;
    commitNew([...cells.map((entry) => entry.value), newObject], newObject);
  };

  const items = cells.map((entry, index) => (
    <MemberShapeListItem
      key={entry.cell.value}
      id={entry.cell.value}
      propertyUIElement={propertyUIElement}
      memberElement={memberElement}
      value={entry.value}
      labelledBy={labelledBy}
      canRemove={canRemove}
      onChange={(newValue) => commit(cells.map((c, i) => (i === index ? newValue : c.value)))}
      onRemove={() => commit(cells.filter((_, i) => i !== index).map((c) => c.value))}
      // eslint-disable-next-line jsx-a11y/no-autofocus -- only the item the user just added
      autoFocus={index === targetFocusIndex}
    />
  ));

  if (placeholder !== undefined) {
    items.push(
      <MemberShapeListItem
        key={`placeholder-${placeholder.value}`}
        id={`placeholder-${placeholder.value}`}
        propertyUIElement={propertyUIElement}
        memberElement={memberElement}
        value={placeholder}
        labelledBy={labelledBy}
        canRemove={false}
        onChange={(newValue) => commit([newValue])}
        onRemove={() => {}}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- only a just-added nested form's first field
        autoFocus={autoFocusFirst}
      />,
    );
  }

  return (
    <div className="st-member-shape-list">
      {tableColumns && (
        <MemberShapeListHeader columns={tableColumns} columnLabelId={columnLabelId} />
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext
          items={[
            ...cells.map((entry) => entry.cell.value),
            ...(placeholder ? [`placeholder-${placeholder.value}`] : []),
          ]}
          strategy={verticalListSortingStrategy}
        >
          <ul className="st-member-shape-list__items">
            {tableColumns ? (
              <memberShapeTableContext.Provider value={tableContextValue}>
                {items}
              </memberShapeTableContext.Provider>
            ) : (
              items
            )}
          </ul>
        </SortableContext>
      </DndContext>
      <Localized id="member-shape-list-add-item" attrs={{ "aria-label": true }}>
        <button
          type="button"
          className="st-button st-member-shape-list__add"
          // Nothing to add after an item that has no value yet.
          disabled={!canAdd || placeholder !== undefined}
          aria-label="Add item"
          onClick={addItem}
        >
          <Plus />
        </button>
      </Localized>
    </div>
  );
}
