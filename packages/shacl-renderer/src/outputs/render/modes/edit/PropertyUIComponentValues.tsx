import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useDefaultObject } from "@/outputs/render/hooks/useDefaultObject.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useSlotResolution } from "@/outputs/render/hooks/useSlotResolution.tsx";
import PropertyUIComponentAdd from "@/outputs/render/modes/edit/PropertyUIComponentAdd.tsx";
import PropertyUIComponentObject from "@/outputs/render/modes/edit/PropertyUIComponentObject.tsx";
import { filterByContentLanguage } from "@/helpers/filterByContentLanguage.ts";
import { sortByLanguage } from "@/helpers/sortByLanguage.ts";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { termKey } from "@/helpers/termKey.ts";
import { shui } from "@/helpers/namespaces.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { Term } from "@rdfjs/types";
import {
  Fragment,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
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
import { LoadingFallback } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import SortableRow from "@/outputs/render/modes/edit/SortableRow.tsx";
import PropertyUIComponentValuesHeader from "@/outputs/render/modes/edit/PropertyUIComponentValuesHeader.tsx";
import { memberShapeTableContext } from "@/outputs/render/contexts/memberShapeTableContext.tsx";
import { useWidget } from "@/outputs/render/hooks/useWidget.tsx";
import { horizontalTableColumns } from "@/structure/horizontalTableColumns.ts";
import {
  positionedByDate,
  orderByPath,
  sortByOrderPath,
  writeOrder,
} from "@/structure/orderByValues.ts";
import { isWritablePath } from "@/structure/paths/isWritablePath.ts";

/**
 * RDF values have no inherent order, and rdf-stores moves a value to the end of its internal
 * index on every edit (replaceObject() is a remove + re-add of the underlying quad, never an
 * in-place update) - left alone, that reshuffles this property's whole value list on every
 * keystroke. This keeps `previousOrder` (term keys, from the last render) stable across reads
 * that reorder internally: values still present keep their slot, and only genuinely new/removed
 * values change the order - removed ones drop out, added ones append at the end sorted among
 * themselves (so first render is a deterministic alphabetical order rather than whatever the
 * store's iteration order happens to be). An edited value looks identical to "old value removed,
 * new value added" from here, so it still lands at the end unless replaceInOrder() below has
 * already patched previousOrder in place for it. `arrange` reorders the added values after that
 * alphabetical sort, e.g. by language in "individual" mode (sortByLanguage, which keeps the
 * alphabetical order within a language).
 */

const NOT_A_MEMBER_SHAPE_TABLE = { hideLabels: false, labelledByForColumn: () => undefined };
function reconcileOrder(
  previousOrder: string[],
  current: Term[],
  arrange: (added: Term[]) => Term[] = (added) => added,
): { order: string[]; objects: Term[] } {
  const byKey = new Map(current.map((term) => [termKey(term), term]));
  const retained = previousOrder.filter((key) => byKey.has(key));
  const retainedKeys = new Set(retained);
  const added = arrange(
    current
      .filter((term) => !retainedKeys.has(termKey(term)))
      .sort((a, b) => a.value.localeCompare(b.value)),
  );
  const order = [...retained, ...added.map(termKey)];
  return { order, objects: order.map((key) => byKey.get(key)!) };
}

/**
 * The ordinary per-value rendering path: one widget instance per existing value (plus a trailing
 * empty one to add another), each resolved and rendered via PropertyUIComponentObject. Split out
 * of PropertyUIComponent so a sh:memberShape property (rendered by MemberShapeList instead - see
 * PropertyUIComponent) never mounts any of this: its widget/default-object resolution and
 * empty-widget bookkeeping don't apply to a property whose single value is an rdf:List head.
 */
export default function PropertyUIComponentValues({
  propertyUIElement,
  labelId,
  autoFocusFirst,
}: {
  propertyUIElement: PropertyUIElement;
  labelId: string;
  // True when this property is the first field of a nested form (DetailsEditor) that was itself
  // just added - see NodeUIElementChildren. A genuinely new nested node has no values of its own
  // yet, so this lines up with the same "index 0" placeholder as showEmptyWidget below.
  autoFocusFirst?: boolean;
}) {
  const { languageMode } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  // Reads this.dataGraph reactively - addObject() below re-renders only this property, not the
  // whole tree, once the write it makes actually lands (see helpers/reactiveRdfStore.ts).
  const existingObjects = useDataGraphObjects(propertyUIElement);
  // Narrows a multi-lingual property (e.g. rdf:langString "Cat"@en / "Kat"@nl) down to the value
  // matching the currently active content language - values with no language tag, and non-literal
  // values, are unaffected. Skipped entirely in "individual" mode, where every translation renders
  // side by side instead of one at a time - ordered by language there (see reconcileOrder below).
  const unorderedLanguageFilteredObjects =
    languageMode === "individual"
      ? existingObjects
      : filterByContentLanguage(existingObjects, activeLanguage);
  // The translations side by side go by language: the active content and interface language
  // first, the rest by language name. reconcileOrder keeps that order while values are edited.
  const arrangeByLanguage = (added: Term[]) =>
    languageMode === "individual"
      ? sortByLanguage(added, [activeLanguage, activeInterfaceLanguage], activeInterfaceLanguage)
      : added;
  // See reconcileOrder() above - keeps this property's values from reshuffling on every edit.
  // Deliberately a ref, not state: a non-reactive cache from the previous render that
  // replaceInOrder() patches in place, without needing a re-render of its own.
  const orderRef = useRef<string[]>([]);
  const { order, objects: reconciledObjects } = reconcileOrder(
    // eslint-disable-next-line react/refs -- see above
    orderRef.current,
    unorderedLanguageFilteredObjects,
    arrangeByLanguage,
  );
  // eslint-disable-next-line react/refs -- see above
  orderRef.current = order;
  // st:orderBy (see structure/orderByValues.ts) overrides that order with each value's own
  // position - read reactively, so editing a value's position (e.g. a nested sh:order field)
  // re-sorts the list straight away. reconcileOrder's order still breaks ties.
  const orderPath = useMemo(() => orderByPath(propertyUIElement), [propertyUIElement]);
  const languageFilteredObjects = useReactiveRead(
    propertyUIElement.dataGraph,
    `order-by@${order.join("\n")}`,
    () =>
      orderPath
        ? sortByOrderPath(reconciledObjects, orderPath, propertyUIElement.dataGraph)
        : reconciledObjects,
  );
  // setTerm (PropertyUIComponentObject) already knows exactly which old value became which new
  // one - patching orderRef here means an edit keeps its slot instead of looking, to
  // reconcileOrder on the next render, like an unrelated value disappearing and a new one
  // appearing at the end.
  const replaceInOrder = useCallback((oldTerm: Term, newTerm: Term) => {
    const index = orderRef.current.indexOf(termKey(oldTerm));
    if (index !== -1) orderRef.current[index] = termKey(newTerm);
  }, []);
  const [showEmptyWidget, setShowEmptyWidget] = useState(languageFilteredObjects.length === 0);

  // Set only by the "+" button's own click (see the wrapped setter passed to
  // PropertyUIComponentAdd below) - never by the activeLanguage/hadFilteredValues effects below,
  // which also reopen the empty widget but shouldn't ever focus it (see AutoCompleteEditor's own
  // near-identical "never on initial mount" reasoning - a screen with several empty properties
  // must not turn into a focus race). Reset after every render once it's been read into this
  // render's `objects`, so it can't leak into an unrelated later render of this same component.
  const justClickedAddRef = useRef(false);
  useEffect(() => {
    justClickedAddRef.current = false;
  });

  // Switching the active language can leave this property with no existing value in the newly
  // active language at all - re-show the empty widget in that case, same as removing the last
  // value does, so there's always something to type a translation into. Deliberately keyed on
  // activeLanguage alone (not languageFilteredObjects) - this should only fire on a language
  // switch, not on every data write that happens to change the filtered set for other reasons.
  // A render-phase state adjustment rather than an effect, so it applies without an extra commit.
  const [previousActiveLanguage, setPreviousActiveLanguage] = useState(activeLanguage);
  if (previousActiveLanguage !== activeLanguage) {
    setPreviousActiveLanguage(activeLanguage);
    setShowEmptyWidget(languageFilteredObjects.length === 0);
  }

  // The existing value count can also change without going through this property's own widget
  // callbacks at all - e.g. ContentLanguageSwitcher bulk-deleting every literal in a language
  // elsewhere in the data graph, or an undo()/redo() (see helpers/reactiveRdfStore.ts's History)
  // replaying a write directly against dataGraph. Those paths have no onRemove/onTermSet callback
  // to call syncShowEmptyWidget through, so catch the same transition here instead, in both
  // directions: values dropping to zero re-shows the empty widget (same as removing the last value
  // does), and values reappearing (e.g. redoing a removal, or undoing one) hides it again - a
  // restored real value shouldn't leave a stray empty placeholder sitting next to it. This can
  // never fight typing into an already-open empty widget: that widget's own local text
  // (useDeferredInput) never touches dataGraph until blur, so languageFilteredObjects - and this
  // transition - only changes once the field's own onTermSet has already set showEmptyWidget
  // itself, making any change this effect makes here redundant rather than conflicting.
  const hasFilteredValues = languageFilteredObjects.length > 0;
  const hadFilteredValues = useRef(hasFilteredValues);
  useEffect(() => {
    if (hadFilteredValues.current !== hasFilteredValues) setShowEmptyWidget(!hasFilteredValues);
    hadFilteredValues.current = hasFilteredValues;
  }, [hasFilteredValues]);

  // getDefaultObject() resolves the widget via score() (async, runs SHACL validation), so it's
  // fetched through a hook rather than called inline here.
  const defaultObject = useDefaultObject(propertyUIElement, true, existingObjects);
  // Warms useSlotResolution()'s cache for this exact (property, defaultObject) pair ahead of time,
  // so that when "Add" is clicked and PropertyUIComponentObject/WidgetSlot mount with this same
  // object, their own useSlotResolution() calls - same query key - hit cache instead of rendering
  // nothing until it resolves. Also the only place this level has to check singleUnifiedWidget -
  // PropertyUIComponentObject's own call resolves the same meta again per object, once one renders.
  const { meta } = useSlotResolution(propertyUIElement, defaultObject, {
    widgetPredicate: shui("editor"),
  });
  const isSingleUnifiedWidget = meta?.singleUnifiedWidget?.(propertyUIElement) === true;
  // existingObjects is a live-cached array (see useDataGraphObjects/useReactiveRead) - mutating it
  // in place here would silently grow that same cached array by one on every re-render this branch
  // is taken, since a plain push() never touches the RDF store writes the cache actually keys its
  // invalidation on.
  // A singleUnifiedWidget renders exactly once for the whole property, regardless of value count -
  // it owns reading/writing its own values via `shape`, so it gets whatever's already there (or a
  // fresh default) rather than one instance per existing value.
  const objects = isSingleUnifiedWidget
    ? [languageFilteredObjects[0] ?? defaultObject].filter((object) => object !== undefined)
    : showEmptyWidget && defaultObject
      ? [...languageFilteredObjects, defaultObject]
      : languageFilteredObjects;

  // Re-derives whether the empty widget should show from the live data, rather than assuming a
  // write always means "a value now exists in the active language" - a write can just as well be
  // the per-value language <select> retagging the only active-language value to a different
  // language, which must bring the empty widget straight back rather than leaving this property
  // rendering nothing at all until the active language happens to change too.
  const syncShowEmptyWidget = () =>
    setShowEmptyWidget(
      (languageMode === "individual"
        ? propertyUIElement.getObjects()
        : filterByContentLanguage(propertyUIElement.getObjects(), activeLanguage)
      ).length === 0,
    );

  // Which rendered index (if any) should receive focus this render - the newly-appended
  // placeholder from an actual "+" click takes priority over autoFocusFirst, though in practice
  // the two never fire on the same render (see the autoFocusFirst prop doc above).
  // eslint-disable-next-line react/refs -- one-shot flag, deliberately non-reactive (reset after every render)
  const targetFocusIndex = justClickedAddRef.current ? objects.length - 1 : autoFocusFirst ? 0 : -1;

  // Only existing values get a drag handle - never the trailing empty widget, which has no
  // position to write yet - and only when the st:orderBy path is one we can write back through,
  // to numbers: values in the order of their dates keep it.
  const isSortable =
    orderPath !== undefined &&
    isWritablePath(orderPath) &&
    !isSingleUnifiedWidget &&
    !positionedByDate(languageFilteredObjects, orderPath, propertyUIElement.dataGraph);
  const sortableIds = isSortable ? languageFilteredObjects.map(termKey) : [];

  // Same table mode as MemberShapeList (see horizontalTableColumns), for an ordinary multi-valued
  // property instead of an rdf:List: one header row above the values, each value row label-less.
  // Only when the values actually render through DetailsEditor - its nested form is what lays the
  // HorizontalPropertyGroup out as a row; any other widget for a sh:node value never would.
  const editorWidget = useWidget(shui("editor"), propertyUIElement);
  const isDetailsEditor = editorWidget?.iri.equals(shui("DetailsEditor")) === true;
  const shapeColumns = useMemo(
    () => horizontalTableColumns(propertyUIElement),
    [propertyUIElement],
  );
  const tableColumns = isDetailsEditor && !isSingleUnifiedWidget ? shapeColumns : undefined;
  const tableIdBase = useId();
  const columnLabelId = useCallback(
    (index: number) => `${tableIdBase}-col-${index}`,
    [tableIdBase],
  );
  const isTable = Boolean(tableColumns);
  // One identity per table/non-table state, so every value below doesn't re-render on each render
  // of this list just because the context value was a fresh object literal.
  const tableContextValue = useMemo(
    () =>
      isTable ? { hideLabels: true, labelledByForColumn: columnLabelId } : NOT_A_MEMBER_SHAPE_TABLE,
    [isTable, columnLabelId],
  );

  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    // Arrow keys step one whole item at a time, however tall it is (e.g. an open DetailsEditor),
    // rather than the default fixed 25px.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!orderPath || !over || active.id === over.id) return;
    const oldIndex = sortableIds.indexOf(String(active.id));
    const newIndex = sortableIds.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    writeOrder(
      arrayMove(languageFilteredObjects, oldIndex, newIndex),
      orderPath,
      propertyUIElement.dataGraph,
    );
  };

  const items = objects.map((object, index) => {
    const sortableId = sortableIds[index];
    const content = (
      <Suspense fallback={<LoadingFallback />}>
        <PropertyUIComponentObject
          propertyUIElement={propertyUIElement}
          object={object}
          labelledBy={labelId}
          onReplace={replaceInOrder}
          onTermSet={syncShowEmptyWidget}
          // Removing a value can leave a single-valued field (its "+" always hidden, and now
          // its "-" no longer hidden either) with none left and no other way back to an
          // editable widget - re-show the empty one whenever that happens, for any field.
          onRemove={syncShowEmptyWidget}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only the value the user just added
          autoFocus={index === targetFocusIndex}
          // In table mode every row shows its "-" (disabled where it can't remove anything, e.g.
          // the trailing empty row) - a row without one would be one button narrower than the
          // header's stand-in, shifting its columns out of line.
          alwaysShowRemove={tableColumns !== undefined}
        />
      </Suspense>
    );
    // Keyed by term once values can move, so a dragged value keeps its own widget state (e.g. an
    // open DetailsEditor) instead of handing it to whichever value lands on its old index.
    return sortableId !== undefined ? (
      <SortableRow key={sortableId} id={sortableId} className="st-property-sortable-item">
        {content}
      </SortableRow>
    ) : (
      <Fragment key={isSortable ? `empty-${index}` : index}>{content}</Fragment>
    );
  });

  return (
    <>
      <div
        className={
          tableColumns ? "st-property-items st-property-items--table" : "st-property-items"
        }
      >
        {tableColumns && (
          <PropertyUIComponentValuesHeader
            columns={tableColumns}
            columnLabelId={columnLabelId}
            sortable={isSortable}
          />
        )}
        <memberShapeTableContext.Provider value={tableContextValue}>
          {isSortable ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
                {items}
              </SortableContext>
            </DndContext>
          ) : (
            items
          )}
        </memberShapeTableContext.Provider>
      </div>
      {!isSingleUnifiedWidget && (
        <PropertyUIComponentAdd
          showEmptyWidget={showEmptyWidget}
          setShowEmptyWidget={(show) => {
            // Only this call site (the actual "+" click) may request focus - see justClickedAddRef
            // above.
            justClickedAddRef.current = show;
            setShowEmptyWidget(show);
          }}
          propertyUIElement={propertyUIElement}
        />
      )}
    </>
  );
}
