import {
  type CollisionDetection,
  DndContext,
  DragOverlay,
  type DragEndEvent,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Localized } from "@fluent/react";
import type { ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { canMove, isFolder, type Place } from "./folders.ts";
import "./folderDrag.css";

// Moving folders, queries and charts in the tree by a handle, as a shape's properties move
// (ShapePropertyTree). Only into another folder: the tree sorts what is in one by name.

type Dragged = Place & { label: string; marks: ReactNode; parent: Place | undefined };

const TOP = "top";
const measuring = { droppable: { strategy: MeasuringStrategy.Always } };

const draggedOf = (context: ReturnType<typeof useDndContext>) =>
  context.active?.data.current as Dragged | undefined;

// The row at the pointer's height, or at that of what the keyboard moves; the top for the strip that
// says so and for the room below the last row.
const collisionDetection: CollisionDetection = ({
  pointerCoordinates,
  collisionRect,
  droppableRects,
  droppableContainers,
}) => {
  const x = pointerCoordinates?.x;
  const y = pointerCoordinates?.y ?? collisionRect.top + collisionRect.height / 2;
  const places = droppableContainers.flatMap((container) => {
    const rect = droppableRects.get(container.id);
    return rect ? [{ container, rect }] : [];
  });
  const top = places.find(({ container }) => container.id === TOP);
  const rows = places.filter((place) => place !== top);
  // Beside the tree is nowhere.
  if (x !== undefined && !rows.some(({ rect }) => x <= rect.right)) return [];
  const isTop = top && (y >= top.rect.top || rows.every(({ rect }) => y >= rect.top + rect.height));
  const found = isTop ? top : rows.find(({ rect }) => y >= rect.top && y < rect.top + rect.height);
  return found
    ? [{ id: found.container.id, data: { droppableContainer: found.container, value: 0 } }]
    : [];
};

export function FolderDrag({
  onMove,
  children,
}: {
  onMove: (term: Resource, folder: Place | undefined) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const { key, term, parent } = active.data.current as Dragged;
    const target = over?.data.current?.target as Place | undefined;
    if (over && canMove({ key, parent }, target)) onMove(term, target);
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={measuring}
      onDragEnd={onDragEnd}
    >
      {children}
      <TopStrip />
      <Overlay />
    </DndContext>
  );
}

// Shown while something in a folder is dragged.
function TopStrip() {
  const context = useDndContext();
  return draggedOf(context)?.parent ? <TopTarget over={context.over?.id === TOP} /> : null;
}

function TopTarget({ over }: { over: boolean }) {
  const { setNodeRef } = useDroppable({ id: TOP, data: { target: undefined } });
  return (
    <div ref={setNodeRef} className="st-folder-top" data-over={over || undefined}>
      <Localized id="folder-move-top" />
    </div>
  );
}

function Overlay() {
  const dragged = draggedOf(useDndContext());
  return (
    <DragOverlay dropAnimation={null}>
      {dragged && (
        <div className="st-hierarchy__item st-folder-dragged">
          {dragged.marks}
          {dragged.label}
        </div>
      )}
    </DragOverlay>
  );
}

// A row's box in the tree, with its handle. A drop on a folder is into it, on anything else into the
// folder that is in.
export function FolderRow({
  row: { key, term },
  parent,
  label,
  marks,
  movable,
  children,
}: {
  row: Place;
  parent: Place | undefined;
  label: string;
  marks: ReactNode;
  movable: boolean;
  children: ReactNode;
}) {
  const { store } = useDataModel();
  const target = isFolder(store, term) ? { key, term } : parent;
  const { setNodeRef: setDropRef } = useDroppable({ id: key, data: { target } });
  const {
    setNodeRef: setDragRef,
    listeners,
    attributes,
    isDragging,
  } = useDraggable({
    id: key,
    disabled: !movable,
    data: { key, term, label, marks, parent } satisfies Dragged,
  });
  const context = useDndContext();
  const dragged = draggedOf(context);
  const over = context.over?.data.current?.target as Place | undefined;
  return (
    <div
      ref={(element) => {
        setDropRef(element);
        setDragRef(element);
      }}
      className="st-hierarchy__item st-folder-row"
      data-dragging={isDragging || undefined}
      data-over={(dragged && over?.key === key && canMove(dragged, over)) || undefined}
    >
      {movable && (
        <Localized id="folder-move" attrs={{ "aria-label": true, title: true }} vars={{ label }}>
          <button type="button" className="st-folder-row__handle" {...listeners} {...attributes}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01" />
            </svg>
          </button>
        </Localized>
      )}
      {children}
    </div>
  );
}
